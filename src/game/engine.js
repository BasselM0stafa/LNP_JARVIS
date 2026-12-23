/**
 * Main game engine coordinating fixed-timestep simulation, 4-stage progression,
 * Cube <-> 2D Ship mode transition, formulation skins, PEG micro-perks,
 * conserved-dose mass balance (M0 = 1.0), Practice Mode checkpoints,
 * particles, audio, and Canvas rendering.
 */

import {
  WORLD_HEIGHT,
  MIN_VIEW_WIDTH,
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

const STORAGE_KEY = 'jarvis_lnp_dash_stats_v1';

function loadSavedStats() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return { bestProgress: 0, bestScore: 0, totalWins: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestProgress: Number(parsed.bestProgress) || 0,
      bestScore: Number(parsed.bestScore) || 0,
      totalWins: Number(parsed.totalWins) || 0,
    };
  } catch {
    return { bestProgress: 0, bestScore: 0, totalWins: 0 };
  }
}

function saveStats(stats) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function triggerHaptic(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported devices
  }
}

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
    this.viewHeight = WORLD_HEIGHT;
    this.verticalOffset = 0;
    this.isPortrait = false;
    this.scale = 1;

    // Selectable setup
    this.skinId = 'mc3';
    this.pegId = 'peg100';
    this.checkpointsEnabled = false;
    this.checkpointStageIdx = 0;

    // Persistent run stats
    const saved = loadSavedStats();
    this.attempt = 1;
    this.bestProgress = saved.bestProgress;
    this.bestScore = saved.bestScore;
    this.totalWins = saved.totalWins;
    this.bestX = (this.bestProgress / 100) * this.level.goals[0].x;

    // Ambient timers
    this.ambientTime = 0;
    this.flowOffset = 0;
    this.pulseTimer = 0;
    this.pulseStep = 0;
    this.beatPulse = 0;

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

  setCheckpointsEnabled(enabled) {
    this.checkpointsEnabled = Boolean(enabled);
    if (!this.checkpointsEnabled) {
      this.checkpointStageIdx = 0;
    }
    this.emitHud(true);
  }

  resetRun(nextMode = 'playing', useCheckpoint = false) {
    const peg = getPegConfig(this.pegId);
    const skin = getSkinConfig(this.skinId);

    const startStageIdx =
      nextMode === 'playing' && useCheckpoint && this.checkpointsEnabled
        ? this.checkpointStageIdx
        : 0;
    const startStage = this.level.stages[startStageIdx] || this.level.stages[0];
    const startX = startStageIdx > 0 ? startStage.startX + 20 : 0;
    const startsInShip = startX >= this.level.shipStartX;

    this.mode = nextMode; // 'ready' | 'playing' | 'dead' | 'won'
    this.outcomeType = null; // 'cleared' | 'bypass' | 'tissue' | 'lymph'
    this.hitGoalId = null;
    this.controlMode = startsInShip ? 'ship' : 'cube';
    this.regimeId = startStageIdx === 0 ? 'intro' : 'normal';
    this.runTime = startStageIdx > 0 ? 3.5 : 0;
    this.stateTimer = 0;
    this.hitstopTimer = 0;
    this.plungerProgress = nextMode === 'ready' ? 0 : startStageIdx > 0 ? 1 : 0.001;
    this.winProgress = 0;
    this.deathFlash = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.pulseTimer = 0;
    this.pulseStep = 0;
    this.beatPulse = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.orbBufferTimer = 0;
    this.shieldRemaining = 0;
    this.shieldDeflectCooldown = 0;
    this.depotRatio = 0;
    this.inGag = false;
    this.reverseActive = false;
    this.wasGrounded = !startsInShip;
    this.squash = { x: 1, y: 1 };
    this.expression = 'focused';
    this.flowAngleDeg = 0;
    this.lastStageIndex = startStageIdx;
    this.mass = createMassBalance();

    // Score, combo & engagement state
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.orbsCollected = 0;
    this.nearMissCount = 0;
    this.nearMissedSpikes = new Set();
    this.passedBestThisRun = this.bestProgress < 5;
    this.runStartBestProgress = this.bestProgress;
    this.bestX = (this.bestProgress / 100) * this.level.goals[0].x;
    this.stageBanner =
      nextMode === 'playing'
        ? {
            range: startStage.range,
            name: startStage.name,
            timer: 0,
            maxTime: 1.85,
          }
        : null;

    // Reset dynamic level triggers
    this.level.portals.forEach((p) => {
      p.triggered = p.x < startX;
    });
    this.level.jumpOrbs.forEach((o) => {
      o.used = false;
    });
    this.level.saturationOrbs.forEach((o) => {
      o.used = false;
    });
    this.level.cargoOrbs.forEach((o) => {
      o.collected = o.x < startX;
    });

    const baseRegime = FLOW_REGIMES[this.regimeId] || FLOW_REGIMES.intro;
    this.currentVelocity =
      startStageIdx === 0
        ? getFlowVelocity(0, baseRegime.gameSpeed)
        : baseRegime.gameSpeed;
    this.currentSurge = nextMode === 'playing' && startStageIdx === 0 ? 0.65 : 0.22;

    this.player = {
      x: startX,
      y: startsInShip ? 260 : FLOOR_Y - peg.playerSize,
      size: peg.playerSize,
      vy: 0,
      grounded: !startsInShip,
      rotation: 0,
    };

    this.cameraX = this.computeCameraX();
    this.particles.reset();

    if (nextMode === 'playing') {
      this.sound.unlock();
      this.sound.playLaunch();
      this.particles.spawnInjectionBurst(
        startX + 2,
        this.player.y + peg.playerSize * 0.5,
        skin.coreColor
      );
      this.shakeTimer = 0.14;
      this.shakeIntensity = 3;
      triggerHaptic(12);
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
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(220, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    const scaleX = (width * dpr) / MIN_VIEW_WIDTH;
    const scaleY = (height * dpr) / WORLD_HEIGHT;
    this.scale = Math.min(scaleX, scaleY);
    this.viewWidth = (width * dpr) / this.scale;
    this.viewHeight = (height * dpr) / this.scale;
    this.isPortrait = height > width * 1.05;
    // Slightly above vertical center on tall portrait phones so thumb taps stay clear of Jarvis
    this.verticalOffset = Math.max(0, (this.viewHeight - WORLD_HEIGHT) * 0.42);
    this.cameraX = this.computeCameraX();
  }

  computeCameraX() {
    const focusRatio = this.isPortrait ? 0.21 : 0.24;
    const focusX = Math.max(122, Math.min(260, this.viewWidth * focusRatio));
    return Math.max(-185, this.player.x - focusX);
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
      this.resetRun('playing', false);
      return;
    }

    if (this.mode === 'dead') {
      // Short 220ms grace period so a frantic mid-air tap right on crash doesn't skip the fail modal
      if (this.stateTimer >= 0.22) {
        this.jumpHeld = true;
        this.retry(false);
      }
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
      this.checkpointStageIdx = 0;
      this.resetRun('playing', false);
      return;
    }
    this.attempt += 1;
    this.resetRun('playing', this.checkpointsEnabled);
  }

  stepSimulation(dt) {
    this.ambientTime += dt;
    const skin = getSkinConfig(this.skinId);
    const peg = getPegConfig(this.pegId);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.deathFlash > 0) this.deathFlash = Math.max(0, this.deathFlash - dt * 2.4);
    if (this.beatPulse > 0) this.beatPulse = Math.max(0, this.beatPulse - dt * 4.5);
    if (this.shieldDeflectCooldown > 0) {
      this.shieldDeflectCooldown = Math.max(0, this.shieldDeflectCooldown - dt);
    }
    if (this.stageBanner) {
      this.stageBanner.timer += dt;
      if (this.stageBanner.timer >= this.stageBanner.maxTime) {
        this.stageBanner = null;
      }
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

    // Track stage transitions & optional checkpoint saves
    const stageIdx = Math.min(3, Math.floor((this.player.x / this.level.length) * 4));
    if (stageIdx > this.lastStageIndex) {
      this.lastStageIndex = stageIdx;
      const nextStage = this.level.stages[stageIdx];
      this.stageBanner = {
        range: nextStage.range,
        name: nextStage.name,
        timer: 0,
        maxTime: 1.9,
      };
      if (this.checkpointsEnabled && stageIdx > this.checkpointStageIdx) {
        this.checkpointStageIdx = stageIdx;
        this.particles.spawnPopup(
          this.player.x + this.player.size * 0.5,
          this.player.y - 26,
          'CHECKPOINT SAVED!',
          '#67e8f9',
          1.1
        );
      }
      this.sound.playCheckpoint();
      triggerHaptic([12, 35, 16]);
    }

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
      }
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
      this.particles.spawnPopup(
        this.player.x + this.player.size * 0.5,
        this.player.y - 22,
        'GLIDE MODE!',
        '#fde047',
        1.15
      );
      triggerHaptic([15, 30, 20]);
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
        const speedTag =
          portal.regime === 'turbo' ? 'TURBO!' : portal.regime === 'slow' ? 'SLOW MO' : 'FULL FLOW!';
        this.particles.spawnPopup(portal.x, this.player.y - 18, speedTag, FLOW_REGIMES[portal.regime].color, 1.05);
      }
    }

    // Check Reverse / Opposing-Flow Zone (u = -1.0 µm/s headwind)
    const revZone = getActiveReverseZone(this.player.x, this.level.reverseZones);
    this.reverseActive = Boolean(revZone);

    // Compute horizontal velocity (syringe decay + portal regime + GAG drag + reverse headwind)
    const regime = FLOW_REGIMES[this.regimeId] || FLOW_REGIMES.normal;
    const surgeBase =
      this.runTime < 3.0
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

    // Rhythmic synth pulse synced to travel
    this.pulseTimer += dt;
    const pulsePeriod = Math.max(0.24, 0.38 - this.currentSurge * 0.11);
    if (this.pulseTimer >= pulsePeriod) {
      this.pulseTimer = 0;
      this.beatPulse = 1;
      this.sound.playPulse(this.currentSurge, this.pulseStep, this.controlMode === 'ship');
      this.pulseStep = (this.pulseStep + 1) % 8;
    }

    // Horizontal step clamped behind x = 0
    this.player.x = clampBehindOrigin(this.player.x + speed * dt);

    // Passive distance score
    if (speed > 0) {
      this.score += speed * dt * 0.12;
    }

    // Check Collectible Golden mRNA Cargo Sparks
    for (let i = 0; i < this.level.cargoOrbs.length; i += 1) {
      const orb = this.level.cargoOrbs[i];
      if (orb.collected) continue;
      if (Math.abs(orb.x - this.player.x) > 70) continue;
      if (checkOrbOverlap(this.player, orb, 8)) {
        orb.collected = true;
        this.orbsCollected += 1;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.comboTimer = 2.8;
        const mult = Math.min(5, 1 + Math.floor((this.combo - 1) / 3));
        const pts = 100 * mult;
        this.score += pts;
        this.sound.playCollect(this.combo);
        this.particles.spawnOrbBurst(orb.x, orb.y, '#fde047', 10);
        const label = mult > 1 ? `+${pts} x${mult}` : `+${pts}`;
        this.particles.spawnPopup(orb.x, orb.y - 12, label, mult > 1 ? '#fde047' : '#a5f3fc', mult > 1 ? 1.08 : 0.95);
        triggerHaptic(8);
      }
    }

    // Check Saturation Shield Orbs (Km = 50 µg/cm³, 4.0s immunity)
    for (let i = 0; i < this.level.saturationOrbs.length; i += 1) {
      const orb = this.level.saturationOrbs[i];
      if (orb.used) continue;
      if (checkOrbOverlap(this.player, orb, 6)) {
        orb.used = true;
        this.shieldRemaining = SHIELD_DURATION;
        this.score += 250;
        this.sound.playShield();
        this.particles.spawnOrbBurst(orb.x, orb.y, '#60a5fa', 22);
        this.particles.spawnPopup(orb.x, orb.y - 18, 'SHIELD! +250', '#93c5fd', 1.12);
        triggerHaptic([14, 24, 14]);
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
        if (checkOrbOverlap(this.player, orb, 14)) {
          orb.used = true;
          this.player.vy = ORB_JUMP_VELOCITY;
          this.player.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.orbBufferTimer = 0;
          this.score += 150;
          this.sound.playOrb();
          this.particles.spawnOrbBurst(orb.x, orb.y, '#67e8f9', 16);
          this.particles.spawnPopup(orb.x, orb.y - 14, 'BOUNCE! +150', '#67e8f9', 1.0);
          triggerHaptic(10);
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
            this.score += 75;
            this.sound.playShieldDeflect();
            this.particles.spawnOrbBurst(
              this.player.x + this.player.size * 0.5,
              this.player.y + this.player.size * 0.5,
              '#93c5fd',
              6
            );
            this.particles.spawnPopup(
              this.player.x + this.player.size * 0.5,
              this.player.y - 16,
              'BLOCK! +75',
              '#93c5fd',
              0.92
            );
          }
        } else {
          this.triggerFail('cleared');
          return;
        }
      } else if (Math.abs(sp.x - pRect.x) < 18 && this.shieldRemaining <= 0) {
        // Subtle linear clearance micro-loss while skimming unshielded receptor cups
        transferDose(this.mass, 'cleared', 0.008 * dt);

        // Close-call bonus when narrowly clearing an upright spike in mid-air!
        if (!this.nearMissedSpikes.has(i) && !this.player.grounded) {
          const verticalGap =
            sp.orientation === 'down'
              ? pRect.y - (sp.y + sp.h)
              : sp.y - (pRect.y + pRect.h);
          if (verticalGap >= 0 && verticalGap <= 20) {
            this.nearMissedSpikes.add(i);
            this.nearMissCount += 1;
            this.score += 50;
            this.sound.playNearMiss();
            this.particles.spawnPopup(
              this.player.x + this.player.size * 0.5,
              this.player.y - 16,
              'CLOSE! +50',
              '#f472b6',
              0.92
            );
          }
        }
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

    // Progress tracking + NEW BEST celebration!
    const progress = this.getProgressPercent();
    if (progress > this.bestProgress) {
      this.bestProgress = progress;
      if (!this.passedBestThisRun && this.runStartBestProgress >= 5) {
        this.passedBestThisRun = true;
        this.score += 300;
        this.sound.playNewBest();
        this.particles.spawnOrbBurst(
          this.player.x + this.player.size * 0.5,
          this.player.y + this.player.size * 0.5,
          '#fde047',
          18
        );
        this.particles.spawnPopup(
          this.player.x + this.player.size * 0.5,
          this.player.y - 26,
          'NEW BEST! +300',
          '#fde047',
          1.2
        );
        triggerHaptic([12, 24, 18]);
      }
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

  persistStats() {
    const finalScore = Math.round(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
    }
    saveStats({
      bestProgress: this.bestProgress,
      bestScore: this.bestScore,
      totalWins: this.totalWins,
    });
  }

  triggerFail(outcomeType) {
    this.mode = 'dead';
    this.outcomeType = outcomeType; // 'cleared' | 'tissue' | 'bypass'
    this.stateTimer = 0;
    this.hitstopTimer = 0.055;
    this.deathFlash = outcomeType === 'bypass' ? 0.5 : 1;
    this.shakeTimer = DEATH_FREEZE_DURATION * 0.45;
    this.shakeIntensity = 9;

    const terminalMap = {
      cleared: 'cleared',
      tissue: 'tissue',
      bypass: 'bypass',
    };
    finalizeMassBalance(this.mass, terminalMap[outcomeType] || 'cleared');
    this.persistStats();

    const burstColor =
      outcomeType === 'tissue' ? '#cbd5e1' : outcomeType === 'bypass' ? '#eab308' : '#ff5722';
    this.particles.spawnDeathBurst(
      this.player.x + this.player.size * 0.5,
      this.player.y + this.player.size * 0.5,
      burstColor
    );
    this.sound.playDeath();
    triggerHaptic([35, 30, 50]);
    this.emitHud(true);
  }

  triggerWin(goal) {
    this.mode = 'won';
    this.outcomeType = 'lymph';
    this.hitGoalId = goal.id;
    this.stateTimer = 0;
    this.bestProgress = 100;
    this.score += goal.id === 'center' ? 1500 : 1000;
    this.totalWins += 1;
    finalizeMassBalance(this.mass, 'lymph');
    this.persistStats();
    this.particles.spawnWinBurst(goal.x, goal.y);
    this.sound.playWin();
    triggerHaptic([20, 40, 20, 40, 40]);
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
    // Reset transform to full scaled canvas, fill backdrop, then center playfield vertically for tall portrait screens
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    if (this.verticalOffset > 0) {
      ctx.fillStyle = '#140818';
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
      ctx.translate(0, this.verticalOffset);
    }

    const shakeOffset =
      this.shakeTimer > 0
        ? {
            x: (Math.random() - 0.5) * 2 * this.shakeIntensity * (this.shakeTimer / 0.3),
            y: (Math.random() - 0.5) * 2 * this.shakeIntensity * (this.shakeTimer / 0.3),
          }
        : { x: 0, y: 0 };

    this.renderer.render(ctx, this.viewWidth, {
      cameraX: this.cameraX,
      viewHeight: this.viewHeight,
      verticalOffset: this.verticalOffset,
      isPortrait: this.isPortrait,
      time: this.ambientTime,
      flowOffset: this.flowOffset,
      surgeFactor: this.currentSurge,
      beatPulse: this.beatPulse,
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
      bestX: this.runStartBestProgress >= 5 && this.runStartBestProgress < 100 ? this.bestX : 0,
      bestPercent: this.runStartBestProgress,
      stageBanner: this.stageBanner,
      regimeId: this.regimeId,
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
      score: Math.round(this.score),
      bestScore: Math.max(this.bestScore, Math.round(this.score)),
      combo: this.combo,
      maxCombo: this.maxCombo,
      orbsCollected: this.orbsCollected,
      totalWins: this.totalWins,
      attempt: this.attempt,
      stageName: stage.name,
      stageRange: stage.range,
      checkpointsEnabled: this.checkpointsEnabled,
      checkpointStageIdx: this.checkpointStageIdx,
      isPortrait: this.isPortrait,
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
