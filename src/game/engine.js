/**
 * Main game engine coordinating fixed-timestep simulation, 4-stage progression,
 * Cube <-> 2D Ship mode transition, formulation skins, PEG micro-perks,
 * conserved-dose mass balance (M0 = 1.0), Practice Mode checkpoints,
 * particles, audio, and Canvas rendering.
 */

import {
  WORLD_HEIGHT,
  FLOOR_Y,
  BYPASS_TOP_Y,
  BYPASS_BOTTOM_Y,
  FIXED_DT,
  MAX_FRAME_DT,
  FLOW_REGIMES,
  GRAVITY,
  JUMP_VELOCITY,
  ORB_JUMP_VELOCITY,
  ROTATION_SPEED,
  SHIP_UP_ACCEL,
  SHIP_DOWN_ACCEL,
  SHIP_MAX_VY,
  SHIP_DAMPING,
  OBLIQUE_DRIFT_GAIN,
  COYOTE_TIME,
  JUMP_BUFFER_TIME,
  ORB_TRIGGER_BUFFER,
  SHIELD_DURATION,
  GOAL_CAPTURE_RADIUS,
  DEATH_FREEZE_DURATION,
  WIN_TRANSITION_DURATION,
} from './constants.js';
import { createFullLevel } from './levelData.js';
import { getSkinConfig, getPegConfig } from './skins.js';
import {
  getFlowVelocity,
  getSurgeFactor,
  clampBehindOrigin,
  checkSpikeCollision,
  resolveTerrainCollisions,
  isOnGagPad,
  checkValveCollision,
  checkOrbOverlap,
  getActiveReverseZone,
  getFlowAngleDeg,
  checkCapillaryArray,
  snapAngleToRightAngle,
  createMassBalance,
  transferDose,
  finalizeMassBalance,
} from './physics.js';
import { ParticleSystem } from './particles.js';
import { SoundEngine } from './audio.js';
import { GameRenderer } from './renderer.js';
import { AssetLoader } from './assetLoader.js';

export class GameEngine {
  constructor(canvas, onHudUpdate) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.onHudUpdate = onHudUpdate;

    this.level = createFullLevel();
    this.particles = new ParticleSystem();
    this.sound = new SoundEngine();
    this.assets = new AssetLoader();
    this.renderer = new GameRenderer(this.assets);
    this.assetsReady = false;
    this.assetProgress = 0;

    this.assets.onProgress((info) => {
      this.assetsReady = info.ready;
      this.assetProgress = info.progress;
      this.emitHud(true);
    });
    this.assets.loadAll();

    this.rafId = null;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.hudEmitTimer = 0;

    this.viewWidth = 960;
    this.scale = 1;

    // Selectable setup
    this.skinId = 'mc3';
    this.pegId = 'peg100';

    // Persistent run stats
    this.attempt = 1;
    this.bestProgress = 0;

    // Ambient timers
    this.ambientTime = 0;
    this.flowOffset = 0;
    this.pulseTimer = 0;

    // Input
    this.jumpHeld = false;
    this.jumpBufferTimer = 0;
    this.orbBufferTimer = 0;

    this.resetRun('ready');
    this.handleResize();
  }

  setSkin(skinId) {
    this.skinId = skinId;
    if (this.mode === 'ready') {
      const peg = getPegConfig(this.pegId);
      this.player.size = peg.playerSize;
      this.player.y = FLOOR_Y - peg.playerSize;
    }
    this.emitHud(true);
  }

  setPeg(pegId) {
    this.pegId = pegId;
    const peg = getPegConfig(this.pegId);
    if (this.mode === 'ready') {
      this.player.size = peg.playerSize;
      this.player.y = FLOOR_Y - peg.playerSize;
    }
    this.emitHud(true);
  }

  resetRun(nextMode = 'playing') {
    const peg = getPegConfig(this.pegId);
    const skin = getSkinConfig(this.skinId);

    this.mode = nextMode; // 'ready' | 'playing' | 'dead' | 'won'
    this.outcomeType = null; // 'cleared' | 'bypass' | 'tissue' | 'lymph'
    this.hitGoalId = null;
    this.controlMode = 'cube'; // 'cube' | 'ship'
    this.regimeId = 'normal';
    this.runTime = 0;
    this.stateTimer = 0;
    this.plungerProgress = nextMode === 'ready' ? 0 : 0.001;
    this.winProgress = 0;
    this.deathFlash = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.pulseTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.orbBufferTimer = 0;
    this.shieldRemaining = 0;
    this.shieldDeflectCooldown = 0;
    this.depotRatio = 0;
    this.inGag = false;
    this.reverseActive = false;
    this.wasGrounded = true;
    this.squash = { x: 1, y: 1 };
    this.expression = 'focused';
    this.flowAngleDeg = 0;
    this.lastStageIndex = 0;
    this.mass = createMassBalance();

    // Reset dynamic level triggers
    this.level.portals.forEach((p) => {
      p.triggered = false;
    });
    this.level.jumpOrbs.forEach((o) => {
      o.used = false;
    });
    this.level.saturationOrbs.forEach((o) => {
      o.used = false;
    });

    const baseRegime = FLOW_REGIMES.normal;
    this.currentVelocity = getFlowVelocity(0, baseRegime.gameSpeed);
    this.currentSurge = nextMode === 'playing' ? 1 : 0.22;

    this.player = {
      x: 0,
      y: FLOOR_Y - peg.playerSize,
      size: peg.playerSize,
      vy: 0,
      grounded: true,
      rotation: 0,
    };

    this.cameraX = this.computeCameraX();
    this.particles.reset();

    if (nextMode === 'playing') {
      this.sound.unlock();
      this.sound.playLaunch();
      this.particles.spawnInjectionBurst(2, FLOOR_Y - peg.playerSize * 0.5, skin.coreColor);
      this.shakeTimer = 0.18;
      this.shakeIntensity = 4;
    }

    this.emitHud(true);
  }

  start() {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

      this.accumulator += frameDt;
      while (this.accumulator >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.renderFrame();

      this.hudEmitTimer += frameDt;
      if (this.hudEmitTimer >= 0.06) {
        this.hudEmitTimer = 0;
        this.emitHud(false);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    this.scale = (height * dpr) / WORLD_HEIGHT;
    this.viewWidth = (width * dpr) / this.scale;
    this.cameraX = this.computeCameraX();
  }

  computeCameraX() {
    const focusX = Math.max(150, Math.min(270, this.viewWidth * 0.25));
    return Math.max(-205, this.player.x - focusX);
  }

  setMuted(muted) {
    this.sound.setMuted(muted);
  }

  toggleMute() {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.emitHud(true);
    return muted;
  }

  pressJump() {
    this.sound.unlock();

    if (this.mode === 'ready') {
      this.jumpHeld = true;
      this.resetRun('playing');
      return;
    }

    if (this.mode === 'dead') {
      this.jumpHeld = true;
      this.retry();
      return;
    }

    if (this.mode === 'won') {
      if (this.stateTimer >= 0.45) {
        this.jumpHeld = true;
        this.retry(true);
      }
      return;
    }

    this.jumpHeld = true;
    this.jumpBufferTimer = JUMP_BUFFER_TIME;
    this.orbBufferTimer = ORB_TRIGGER_BUFFER;
  }

  releaseJump() {
    this.jumpHeld = false;
  }

  retry(resetAll = false) {
    this.sound.unlock();
    if (resetAll) {
      this.attempt = 1;
      this.resetRun('playing');
      return;
    }
    this.attempt += 1;
    this.resetRun('playing');
  }

  stepSimulation(dt) {
    this.ambientTime += dt;
    const skin = getSkinConfig(this.skinId);
    const peg = getPegConfig(this.pegId);

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.deathFlash > 0) this.deathFlash = Math.max(0, this.deathFlash - dt * 2.4);
    if (this.shieldDeflectCooldown > 0) {
      this.shieldDeflectCooldown = Math.max(0, this.shieldDeflectCooldown - dt);
    }

    if (this.mode === 'ready') {
      this.currentVelocity = 120;
      this.currentSurge = 0.22;
      this.flowOffset += this.currentVelocity * dt;
      this.expression = 'focused';
      this.squash.x += (1 - this.squash.x) * Math.min(1, dt * 12);
      this.squash.y += (1 - this.squash.y) * Math.min(1, dt * 12);
      this.particles.update(dt);
      this.cameraX = this.computeCameraX();
      return;
    }

    if (this.mode === 'dead') {
      this.stateTimer += dt;
      this.flowOffset += 50 * dt;
      this.particles.update(dt);
      return;
    }

    if (this.mode === 'won') {
      this.stateTimer += dt;
      this.winProgress = Math.min(1, this.stateTimer / WIN_TRANSITION_DURATION);
      this.flowOffset += 90 * dt;
      this.expression = 'happy';
      const targetGoal =
        this.level.goals.find((g) => g.id === this.hitGoalId) || this.level.goals[0];
      const tx = targetGoal.x - this.player.size * 0.5;
      const ty = targetGoal.y - this.player.size * 0.5;
      this.player.x += (tx - this.player.x) * Math.min(1, dt * 8);
      this.player.y += (ty - this.player.y) * Math.min(1, dt * 8);
      this.player.rotation += dt * 4.5;
      this.particles.update(dt);
      this.cameraX += (this.computeCameraX() - this.cameraX) * Math.min(1, dt * 4);
      return;
    }

    // === Active Gameplay ===
    this.runTime += dt;
    this.plungerProgress = Math.min(1, this.runTime / 0.34);
    if (this.shieldRemaining > 0) {
      this.shieldRemaining = Math.max(0, this.shieldRemaining - dt);
    }

    // Smoothly relax squash & stretch back to (1, 1)
    this.squash.x += (1 - this.squash.x) * Math.min(1, dt * 15);
    this.squash.y += (1 - this.squash.y) * Math.min(1, dt * 15);

    // Check if Jarvis is dangerously close to an unshielded spike (for panicked eyes!)
    let nearHazard = this.reverseActive;
    if (!nearHazard && this.shieldRemaining <= 0) {
      for (let i = 0; i < this.level.spikes.length; i += 1) {
        const sp = this.level.spikes[i];
        if (sp.x > this.player.x && sp.x - this.player.x < 115) {
          if (Math.abs(sp.y - this.player.y) < 88) {
            nearHazard = true;
            break;
          }
        }
      }
    }
    this.expression = nearHazard
      ? 'panic'
      : !this.player.grounded && this.player.vy < 40
        ? 'squint'
        : 'focused';

    // Track stage transitions
    const stageIdx = Math.min(3, Math.floor((this.player.x / this.level.length) * 4));
    if (stageIdx > this.lastStageIndex) {
      this.lastStageIndex = stageIdx;
      this.sound.playCheckpoint();
    }

    // Transition Cube -> 2D Ship/Wave mode cleanly at 75%
    if (this.controlMode === 'cube' && this.player.x >= this.level.shipStartX) {
      this.controlMode = 'ship';
      this.player.grounded = false;
      this.player.vy = Math.max(-180, Math.min(180, this.player.vy * 0.35));
      this.sound.playShipTransition();
      this.particles.spawnOrbBurst(
        this.player.x + this.player.size * 0.5,
        this.player.y + this.player.size * 0.5,
        '#facc15',
        20
      );
    }

    // Check Speed Portals (<, >, >>)
    for (let i = 0; i < this.level.portals.length; i += 1) {
      const portal = this.level.portals[i];
      if (portal.triggered) continue;
      if (Math.abs(this.player.x + this.player.size * 0.5 - portal.x) <= 22) {
        portal.triggered = true;
        this.regimeId = portal.regime;
        this.sound.playPortal(portal.regime);
        this.particles.spawnOrbBurst(
          portal.x,
          this.player.y + this.player.size * 0.5,
          FLOW_REGIMES[portal.regime].color,
          14
        );
      }
    }

    // Check Reverse / Opposing-Flow Zone (u = -1.0 µm/s headwind)
    const revZone = getActiveReverseZone(this.player.x, this.level.reverseZones);
    this.reverseActive = Boolean(revZone);

    // Compute horizontal velocity (syringe decay + portal regime + GAG drag + reverse headwind)
    const regime = FLOW_REGIMES[this.regimeId] || FLOW_REGIMES.normal;
    const surgeBase =
      this.runTime < 3.2
        ? getFlowVelocity(this.runTime, regime.gameSpeed)
        : regime.gameSpeed;
    const surgeFactor = getSurgeFactor(this.runTime);
    this.currentSurge = regime.id === 'turbo' ? Math.max(surgeFactor, 0.72) : surgeFactor;

    let speed = surgeBase;
    if (this.controlMode === 'cube' && this.inGag) {
      speed *= skin.gagSpeedMultiplier;
    }

    // Opposing flow headwind: brief rhythmic pushback pulses while keeping net passage fair
    if (this.reverseActive) {
      const pulseWave = Math.sin(this.ambientTime * 5.2);
      if (pulseWave > 0.55) {
        speed = -85; // brief crisp opposing pushback
      } else {
        speed *= 0.62;
      }
    }

    this.currentVelocity = speed;
    this.flowOffset += (speed > 0 ? speed : -180) * 1.18 * dt;

    // Subtle rhythmic pulse synced to travel
    this.pulseTimer += dt;
    const pulsePeriod = Math.max(0.28, 0.44 - this.currentSurge * 0.14);
    if (this.pulseTimer >= pulsePeriod) {
      this.pulseTimer = 0;
      this.sound.playPulse(this.currentSurge);
    }

    // Horizontal step clamped behind x = 0
    this.player.x = clampBehindOrigin(this.player.x + speed * dt);

    // Check Saturation Shield Orbs (Km = 50 µg/cm³, 4.0s immunity)
    for (let i = 0; i < this.level.saturationOrbs.length; i += 1) {
      const orb = this.level.saturationOrbs[i];
      if (orb.used) continue;
      if (checkOrbOverlap(this.player, orb, 6)) {
        orb.used = true;
        this.shieldRemaining = SHIELD_DURATION;
        this.sound.playShield();
        this.particles.spawnOrbBurst(orb.x, orb.y, '#60a5fa', 22);
      }
    }

    // Timers
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.orbBufferTimer > 0) this.orbBufferTimer = Math.max(0, this.orbBufferTimer - dt);

    // Check convective Jump Orbs (tap mid-air while touching ring)
    if (this.controlMode === 'cube' && (this.orbBufferTimer > 0 || this.jumpHeld)) {
      for (let i = 0; i < this.level.jumpOrbs.length; i += 1) {
        const orb = this.level.jumpOrbs[i];
        if (orb.used) continue;
        if (checkOrbOverlap(this.player, orb, 12)) {
          orb.used = true;
          this.player.vy = ORB_JUMP_VELOCITY;
          this.player.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.orbBufferTimer = 0;
          this.sound.playOrb();
          this.particles.spawnOrbBurst(orb.x, orb.y, '#67e8f9', 16);
          break;
        }
      }
    }

    // Mode-specific vertical physics
    const prevY = this.player.y;
    if (this.controlMode === 'cube') {
      this.flowAngleDeg = 0;

      if (this.player.grounded) {
        this.coyoteTimer = COYOTE_TIME;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      const wantsJump = this.jumpBufferTimer > 0 || (this.jumpHeld && this.player.grounded);
      if (wantsJump && this.coyoteTimer > 0) {
        const jumpMult = this.inGag ? skin.gagJumpMultiplier : 1;
        this.player.vy = JUMP_VELOCITY * jumpMult;
        this.player.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.squash.x = 0.82;
        this.squash.y = 1.2;
        this.sound.playJump();
        this.particles.spawnJumpSparks(
          this.player.x,
          this.player.y,
          this.player.size,
          skin.coreColor
        );
      }

      this.player.vy += GRAVITY * dt;
      this.player.y += this.player.vy * dt;

      const { grounded, hitSideWall } = resolveTerrainCollisions(
        this.player,
        prevY,
        this.level.platforms
      );
      if (grounded && !this.wasGrounded) {
        this.squash.x = 1.24;
        this.squash.y = 0.78;
        this.particles.spawnLandingSplash(
          this.player.x,
          this.player.y,
          this.player.size,
          skin.coreColor
        );
      }
      this.wasGrounded = grounded;
      this.player.grounded = grounded;

      if (hitSideWall) {
        this.triggerFail('cleared');
        return;
      }

      // GAG sticky collagen pad depot meter (M_tissue retention)
      this.inGag = this.player.grounded && isOnGagPad(this.player, this.level.gagPads);
      if (this.inGag) {
        this.depotRatio += skin.depotFillRate * dt;
        transferDose(this.mass, 'tissue', 0.045 * skin.depotFillRate * dt);
        if (this.depotRatio >= 1) {
          this.triggerFail('tissue');
          return;
        }
      } else if (this.depotRatio > 0) {
        this.depotRatio = Math.max(0, this.depotRatio - skin.depotDrainRate * dt);
      }

      // Crisp cube rotation
      if (this.player.grounded) {
        const targetAngle = snapAngleToRightAngle(this.player.rotation);
        this.player.rotation += (targetAngle - this.player.rotation) * Math.min(1, dt * 22);
      } else {
        this.player.rotation += ROTATION_SPEED * dt;
      }
    } else {
      // === 2D Ship / Wave Mode (75-100%) ===
      this.inGag = false;
      this.depotRatio = Math.max(0, this.depotRatio - dt * 2);
      this.flowAngleDeg = getFlowAngleDeg(this.player.x, this.level.obliqueZones);

      // Slanted gold flow gently pulls Jarvis off-center toward open bottom/top bypass edges
      const driftAccel = Math.sin((this.flowAngleDeg * Math.PI) / 180) * OBLIQUE_DRIFT_GAIN * 55;
      const steerAccel = this.jumpHeld ? SHIP_UP_ACCEL : SHIP_DOWN_ACCEL;

      this.player.vy += (steerAccel + driftAccel) * dt;
      this.player.vy *= SHIP_DAMPING;
      this.player.vy = Math.max(-SHIP_MAX_VY, Math.min(SHIP_MAX_VY, this.player.vy));
      this.player.y += this.player.vy * dt;

      // Subtle tilt matching vertical trajectory
      const targetRot = Math.max(-0.55, Math.min(0.55, this.player.vy / 580));
      this.player.rotation += (targetRot - this.player.rotation) * Math.min(1, dt * 16);

      // Subtle 40 nm Dense PEG magnetic pull into the nearest capillary ring!
      if (peg.ringMagnetRadius > 0 && this.player.x > 10620) {
        const cy = this.player.y + this.player.size * 0.5;
        let closest = null;
        let bestDist = Infinity;
        for (let i = 0; i < this.level.goals.length; i += 1) {
          const g = this.level.goals[i];
          const d = Math.hypot(this.player.x + this.player.size * 0.5 - g.x, cy - g.y);
          if (d < bestDist) {
            bestDist = d;
            closest = g;
          }
        }
        if (closest && bestDist <= peg.ringMagnetRadius) {
          const dy = closest.y - cy;
          this.player.y += Math.sign(dy) * Math.min(Math.abs(dy), peg.ringMagnetStrength * dt);
        }
      }

      // Micro-leakage toward M_bypass when flying close to open edges
      const nearEdge =
        this.player.y < BYPASS_TOP_Y + 34 ||
        this.player.y + this.player.size > BYPASS_BOTTOM_Y - 34;
      if (nearEdge) {
        transferDose(this.mass, 'bypass', 0.03 * dt);
      }

      // Exiting open top/bottom edge -> Vessel Bypass (M_bypass)!
      if (this.player.y <= BYPASS_TOP_Y - 6 || this.player.y + this.player.size >= BYPASS_BOTTOM_Y + 6) {
        this.triggerFail('bypass');
        return;
      }
    }

    // Check cellular uptake spikes (-k_u * c)
    const pRect = {
      x: this.player.x,
      y: this.player.y,
      w: this.player.size,
      h: this.player.size,
    };
    for (let i = 0; i < this.level.spikes.length; i += 1) {
      const sp = this.level.spikes[i];
      if (sp.x + sp.w < pRect.x - 10 || sp.x > pRect.x + pRect.w + 10) continue;

      if (checkSpikeCollision(pRect, sp, skin.spikeMarginBonus)) {
        if (this.shieldRemaining > 0) {
          // Michaelis-Menten saturation immunity safely skims receptor cups!
          if (this.shieldDeflectCooldown <= 0) {
            this.shieldDeflectCooldown = 0.16;
            this.sound.playShieldDeflect();
            this.particles.spawnOrbBurst(
              this.player.x + this.player.size * 0.5,
              this.player.y + this.player.size * 0.5,
              '#93c5fd',
              6
            );
          }
        } else {
          this.triggerFail('cleared');
          return;
        }
      } else if (Math.abs(sp.x - pRect.x) < 18 && this.shieldRemaining <= 0) {
        // Subtle linear clearance micro-loss while skimming unshielded receptor cups
        transferDose(this.mass, 'cleared', 0.008 * dt);
      }
    }

    // Check Pumping Lymphatic Valve Gates (α_L(t))
    for (let i = 0; i < this.level.valveGates.length; i += 1) {
      const valve = this.level.valveGates[i];
      if (valve.x + valve.w < pRect.x - 6 || valve.x > pRect.x + pRect.w + 6) continue;
      if (checkValveCollision(pRect, valve, this.ambientTime, this.controlMode === 'ship')) {
        this.triggerFail('cleared');
        return;
      }
    }

    // Progress tracking
    const progress = this.getProgressPercent();
    if (progress > this.bestProgress) {
      this.bestProgress = progress;
    }

    // Check staggered 3-capillary lymphatic array win!
    const matchedGoal = checkCapillaryArray(this.player, this.level.goals, GOAL_CAPTURE_RADIUS);
    if (matchedGoal) {
      this.triggerWin(matchedGoal);
      return;
    }

    // Subtle trail & particle updates
    this.particles.spawnTrailPoint(
      this.player.x,
      this.player.y,
      this.player.size,
      this.currentSurge,
      dt,
      skin,
      this.shieldRemaining > 0
    );
    this.particles.update(dt);
    this.cameraX = this.computeCameraX();
  }

  triggerFail(outcomeType) {
    this.mode = 'dead';
    this.outcomeType = outcomeType; // 'cleared' | 'tissue' | 'bypass'
    this.stateTimer = 0;
    this.deathFlash = outcomeType === 'bypass' ? 0.5 : 1;
    this.shakeTimer = DEATH_FREEZE_DURATION * 0.45;
    this.shakeIntensity = 9;

    const terminalMap = {
      cleared: 'cleared',
      tissue: 'tissue',
      bypass: 'bypass',
    };
    finalizeMassBalance(this.mass, terminalMap[outcomeType] || 'cleared');

    const burstColor =
      outcomeType === 'tissue' ? '#cbd5e1' : outcomeType === 'bypass' ? '#eab308' : '#ff5722';
    this.particles.spawnDeathBurst(
      this.player.x + this.player.size * 0.5,
      this.player.y + this.player.size * 0.5,
      burstColor
    );
    this.sound.playDeath();
    this.emitHud(true);
  }

  triggerWin(goal) {
    this.mode = 'won';
    this.outcomeType = 'lymph';
    this.hitGoalId = goal.id;
    this.stateTimer = 0;
    this.bestProgress = 100;
    finalizeMassBalance(this.mass, 'lymph');
    this.particles.spawnWinBurst(goal.x, goal.y);
    this.sound.playWin();
    this.emitHud(true);
  }

  getProgressPercent() {
    const pct = (this.player.x / this.level.goals[0].x) * 100;
    return Math.max(0, Math.min(100, Math.round(pct)));
  }

  getCurrentStage() {
    const idx = Math.min(3, Math.floor((this.player.x / this.level.length) * 4));
    return this.level.stages[idx] || this.level.stages[0];
  }

  renderFrame() {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    const shakeOffset =
      this.shakeTimer > 0
        ? {
            x: (Math.random() - 0.5) * 2 * this.shakeIntensity * (this.shakeTimer / 0.3),
            y: (Math.random() - 0.5) * 2 * this.shakeIntensity * (this.shakeTimer / 0.3),
          }
        : { x: 0, y: 0 };

    this.renderer.render(ctx, this.viewWidth, {
      cameraX: this.cameraX,
      time: this.ambientTime,
      flowOffset: this.flowOffset,
      surgeFactor: this.currentSurge,
      plungerProgress: this.plungerProgress,
      player: this.player,
      level: this.level,
      particles: this.particles,
      mode: this.mode,
      winProgress: this.winProgress,
      shakeOffset,
      deathFlash: this.deathFlash,
      skin: getSkinConfig(this.skinId),
      peg: getPegConfig(this.pegId),
      shieldRemaining: this.shieldRemaining,
      depotRatio: this.depotRatio,
      inGag: this.inGag,
      controlMode: this.controlMode,
      flowAngleDeg: this.flowAngleDeg,
      reverseActive: this.reverseActive,
      hitGoalId: this.hitGoalId,
      expression: this.expression,
      squash: this.squash,
    });
  }

  emitHud(force) {
    if (!this.onHudUpdate) return;
    if (!force && this.mode === 'ready') return;

    const skin = getSkinConfig(this.skinId);
    const peg = getPegConfig(this.pegId);
    const regime = FLOW_REGIMES[this.regimeId] || FLOW_REGIMES.normal;
    const stage = this.getCurrentStage();

    this.onHudUpdate({
      mode: this.mode,
      outcomeType: this.outcomeType,
      hitGoalId: this.hitGoalId,
      controlMode: this.controlMode,
      progress: this.mode === 'won' ? 100 : this.getProgressPercent(),
      bestProgress: this.bestProgress,
      attempt: this.attempt,
      stageName: stage.name,
      stageRange: stage.range,
      velocityPx: Math.round(this.currentVelocity),
      physU: this.reverseActive ? -1.0 : regime.physU,
      pe: regime.pe,
      kappaTransit: skin.kappaTransit,
      flowAngleDeg: this.flowAngleDeg,
      reverseActive: this.reverseActive,
      shieldRemaining: this.shieldRemaining,
      depotRatio: this.depotRatio,
      runTime: this.runTime,
      distance: Math.round(Math.min(this.level.goals[0].x, this.player.x)),
      skinId: this.skinId,
      skinName: skin.name,
      pegId: this.pegId,
      pegName: peg.name,
      mass: {
        tissue: this.mass.tissue,
        cleared: this.mass.cleared,
        lymph: this.mass.lymph,
        bypass: this.mass.bypass,
        active: this.mass.active,
        error: this.mass.error,
      },
      muted: this.sound.muted,
      assetsReady: this.assetsReady,
      assetProgress: this.assetProgress,
    });
  }
}
