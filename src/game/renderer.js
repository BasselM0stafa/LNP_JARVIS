/**
 * Polished 2D vector cartoon HTML5 Canvas renderer for Jarvis: LNP Dash.
 * Blits pre-rasterized offscreen SVG bitmaps (from AssetLoader) at 60 FPS
 * with zero per-frame shadowBlur or live SVG filters.
 */

import {
  WORLD_HEIGHT,
  CEILING_Y,
  FLOOR_Y,
  BYPASS_TOP_Y,
  BYPASS_BOTTOM_Y,
  GOAL_RADIUS,
  FLOW_REGIMES,
  SHIELD_DURATION,
} from './constants.js';
import { getValveGeometry } from './physics.js';

export class GameRenderer {
  constructor(assets) {
    this.assets = assets || null;

    // Far parallax soft muscle bundle bands & micro-capillary veins
    this.farBundles = Array.from({ length: 6 }, (_, i) => ({
      y: 80 + i * 74,
      height: 28 + (i % 2) * 14,
      phase: i * 1.15,
    }));

    // Mid parallax woven translucent ECM collagen fibers
    this.collagenFibers = Array.from({ length: 14 }, (_, i) => ({
      y: BYPASS_TOP_Y + 26 + i * ((BYPASS_BOTTOM_Y - BYPASS_TOP_Y - 52) / 13),
      length: 130 + ((i * 59) % 160),
      offset: (i * 211) % 1000,
      tilt: (i % 2 === 0 ? 1 : -1) * (10 + (i % 3) * 6),
      parallax: 0.16 + (i % 3) * 0.05,
    }));

    // Microscope bokeh dust motes / ambient vesicles
    this.bokehMotes = Array.from({ length: 24 }, (_, i) => ({
      x: (i * 173) % 1200,
      y: BYPASS_TOP_Y + ((i * 89) % (BYPASS_BOTTOM_Y - BYPASS_TOP_Y)),
      radius: 4 + (i % 4) * 3.2,
      phase: i * 0.7,
      parallax: 0.08 + (i % 3) * 0.06,
    }));

    // Near parallax curved interstitial fluid streamlines
    this.streamlines = Array.from({ length: 18 }, (_, i) => ({
      y: BYPASS_TOP_Y + 18 + i * ((BYPASS_BOTTOM_Y - BYPASS_TOP_Y - 36) / 17),
      length: 70 + ((i * 71) % 124),
      offset: (i * 263) % 1000,
      speedScale: 0.65 + (i % 4) * 0.22,
      thickness: i % 3 === 0 ? 2.4 : 1.5,
    }));
  }

  setAssets(assets) {
    this.assets = assets;
  }

  getSprite(key) {
    return this.assets ? this.assets.get(key) : null;
  }

  render(ctx, viewWidth, state) {
    const {
      cameraX,
      viewHeight = WORLD_HEIGHT,
      verticalOffset = 0,
      isPortrait = false,
      time,
      flowOffset,
      surgeFactor,
      beatPulse = 0,
      plungerProgress,
      player,
      level,
      particles,
      mode,
      winProgress,
      shakeOffset,
      deathFlash,
      skin,
      peg,
      shieldRemaining,
      depotRatio,
      inGag,
      controlMode,
      flowAngleDeg,
      reverseActive,
      hitGoalId,
      expression,
      squash,
      bestX = 0,
      bestPercent = 0,
      stageBanner = null,
      regimeId = 'normal',
    } = state;

    ctx.save();
    if (shakeOffset.x !== 0 || shakeOffset.y !== 0) {
      ctx.translate(shakeOffset.x, shakeOffset.y);
    }

    // 1. Far parallax: rich deep warm plum / burgundy-navy muscle tissue chamber
    this.drawFarBackground(
      ctx,
      viewWidth,
      cameraX,
      time,
      controlMode === 'ship',
      beatPulse,
      verticalOffset,
      viewHeight
    );

    // 2. Mid parallax: woven collagen ECM strands + microscope bokeh dust motes
    this.drawMidCollagenAndBokeh(ctx, viewWidth, cameraX, time);

    // 3. Near parallax: curved animated interstitial fluid streamlines
    this.drawStreamlines(
      ctx,
      viewWidth,
      flowOffset,
      surgeFactor,
      time,
      controlMode === 'ship',
      flowAngleDeg,
      reverseActive
    );

    // 4. Reverse / opposing-flow zone overlays (warm crimson ripples)
    this.drawReverseZones(ctx, viewWidth, cameraX, level.reverseZones, time);

    // 5. Personal Best ghost flag marker in-world
    if (bestX > 80) {
      this.drawBestMarker(ctx, viewWidth, cameraX, bestX, bestPercent, time);
    }

    // 6. Subtle in-world player cues
    this.drawAnnotations(ctx, viewWidth, cameraX, level.annotations);

    // 7. Muscle tissue floor & ceiling (transitions cleanly to open bypass boundaries at 75%)
    this.drawBoundaries(ctx, viewWidth, cameraX, level.shipStartX, verticalOffset, viewHeight);

    // 8. Elevated coral-plum myocyte steps with cut-fiber cross-section ends
    this.drawPlatforms(ctx, viewWidth, cameraX, level.platforms);

    // 9. Sticky purple-pink GAG collagen brush strips (squish/wobble on contact!)
    this.drawGagPads(ctx, viewWidth, cameraX, level.gagPads, time, player, inGag);

    // 10. Menacing orange-red cartoon endocytosis receptor-cup spikes
    this.drawSpikes(
      ctx,
      viewWidth,
      cameraX,
      level.spikes,
      time,
      shieldRemaining > 0,
      player
    );

    // 11. Swirling cartoon Speed Portals (<, >, >>)
    this.drawPortals(ctx, viewWidth, cameraX, level.portals, time);

    // 12. Pressurized bubble-eddy Jump Orbs
    this.drawJumpOrbs(ctx, viewWidth, cameraX, level.jumpOrbs, time);

    // 12b. Collectible Golden mRNA Energy Sparks
    if (level.cargoOrbs) {
      this.drawCargoOrbs(ctx, viewWidth, cameraX, level.cargoOrbs, time);
    }

    // 13. High-Dose Saturation Shield Orbs (Km = 50 cluster of mini blue LNPs)
    this.drawSaturationOrbs(ctx, viewWidth, cameraX, level.saturationOrbs, time);

    // 14. Pumping overlapping endothelial Lymphatic Valve Gates (α_L(t))
    this.drawValveGates(ctx, viewWidth, cameraX, level.valveGates, time, level.shipStartX);

    // 15. Cartoon glass hypodermic syringe launch rig (x = 0)
    this.drawSyringe(ctx, cameraX, plungerProgress, surgeFactor, time);

    // 16. Detailed cartoon initial lymphatic capillary cross-section array
    this.drawCapillaryArray(ctx, viewWidth, cameraX, level.goals, time, winProgress, hitGoalId);

    // 17. Fluid splash rings, bubble trail, lipid-burst droplets & floating popups
    particles.draw(ctx, cameraX);

    // 18. Jarvis (player cube with Jarvis portrait, PEG hairs & squash/stretch!)
    if (mode !== 'dead') {
      const shrink = mode === 'won' ? Math.max(0.14, 1 - winProgress * 0.86) : 1;
      const alpha = mode === 'won' ? Math.max(0, 1 - winProgress) : 1;
      this.drawPlayer(
        ctx,
        cameraX,
        player,
        time,
        surgeFactor,
        skin,
        peg,
        shieldRemaining,
        depotRatio,
        controlMode === 'ship',
        expression,
        squash,
        shrink,
        alpha
      );
    }

    // 18b. Dynamic Turbo / High-Surge speed lines
    if (mode === 'playing' && (regimeId === 'turbo' || surgeFactor > 0.52)) {
      this.drawSpeedLines(ctx, viewWidth, time, regimeId === 'turbo' ? 1 : surgeFactor);
    }

    // 19. Subtle warm crimson screen pulse inside opposing flow (u < 0)
    if (reverseActive) {
      const pulse = 0.72 + 0.28 * Math.sin(time * 9);
      ctx.fillStyle = `rgba(225, 29, 72, ${(0.12 * pulse).toFixed(3)})`;
      ctx.fillRect(-16, -verticalOffset - 16, viewWidth + 32, viewHeight + 32);
    }

    // 20. Transient impact flash
    if (deathFlash > 0) {
      ctx.fillStyle = `rgba(251, 146, 60, ${(deathFlash * 0.26).toFixed(3)})`;
      ctx.fillRect(-16, -verticalOffset - 16, viewWidth + 32, viewHeight + 32);
    }

    // 21. Launch pressure splash wave near x = 0
    if (plungerProgress > 0 && plungerProgress < 1 && cameraX < 200) {
      const originX = 0 - cameraX;
      const originY = FLOOR_Y - 19;
      const radius = 14 + plungerProgress * 96;
      const alpha = (1 - plungerProgress) * 0.65;
      ctx.strokeStyle = `rgba(165, 243, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(originX, originY, radius, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();
    }

    // 22. Animated Stage Transition Banner
    if (stageBanner && mode === 'playing') {
      this.drawStageBanner(ctx, viewWidth, stageBanner);
    }

    // 23. Subtle portrait thumb-zone cue below the muscle floor so mobile players see the tap area
    if (isPortrait && verticalOffset > 40 && mode === 'playing') {
      const lowerCenterY = WORLD_HEIGHT + (viewHeight - verticalOffset - WORLD_HEIGHT) * 0.46;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillStyle = 'rgba(165, 243, 252, 0.34)';
      ctx.fillText(
        controlMode === 'ship' ? 'HOLD ANYWHERE TO FLY UP' : 'TAP OR HOLD ANYWHERE TO JUMP',
        viewWidth * 0.5,
        lowerCenterY
      );
      ctx.restore();
    }

    ctx.restore();
  }

  drawFarBackground(ctx, viewWidth, cameraX, time, isShip, beatPulse = 0, verticalOffset = 0, viewHeight = WORLD_HEIGHT) {
    // Rich dark warm plum / burgundy-navy living muscle backdrop (fills full portrait height seamlessly)
    const topY = -verticalOffset - 16;
    const fullH = Math.max(WORLD_HEIGHT + 32, viewHeight + 32);
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    if (isShip) {
      grad.addColorStop(0, '#160d1f');
      grad.addColorStop(0.5, '#25142b');
      grad.addColorStop(1, '#120a1b');
    } else {
      grad.addColorStop(0, '#18091b');
      grad.addColorStop(0.45, '#2b112c');
      grad.addColorStop(0.8, '#230d27');
      grad.addColorStop(1, '#140818');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-16, topY, viewWidth + 32, fullH);

    // Subtle beat-synced ambient center glow
    if (beatPulse > 0.02) {
      ctx.fillStyle = isShip
        ? `rgba(250, 204, 21, ${(beatPulse * 0.045).toFixed(3)})`
        : `rgba(56, 189, 248, ${(beatPulse * 0.05).toFixed(3)})`;
      ctx.fillRect(-16, CEILING_Y, viewWidth + 32, FLOOR_Y - CEILING_Y);
    }

    // Out-of-focus background muscle bundle bands (slow parallax)
    const offset = ((-cameraX * 0.05) % 240 + 240) % 240;
    for (let i = 0; i < this.farBundles.length; i += 1) {
      const b = this.farBundles[i];
      ctx.fillStyle = i % 2 === 0 ? 'rgba(131, 24, 67, 0.14)' : 'rgba(88, 28, 87, 0.12)';
      ctx.fillRect(0, b.y, viewWidth, b.height);

      // Gentle pulsing distant micro-capillaries
      const pulse = 0.07 + 0.04 * Math.sin(time * 1.8 + b.phase);
      ctx.strokeStyle = isShip
        ? `rgba(250, 204, 21, ${pulse.toFixed(3)})`
        : `rgba(244, 114, 182, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = offset - 240; x < viewWidth + 240; x += 240) {
        const y0 = b.y + b.height * 0.5;
        ctx.moveTo(x, y0);
        ctx.bezierCurveTo(x + 80, y0 - 10, x + 160, y0 + 10, x + 240, y0);
      }
      ctx.stroke();
    }
  }

  drawMidCollagenAndBokeh(ctx, viewWidth, cameraX, time) {
    // Woven translucent ECM collagen strands crisscrossing
    const span = viewWidth + 320;
    ctx.lineCap = 'round';
    for (let i = 0; i < this.collagenFibers.length; i += 1) {
      const f = this.collagenFibers[i];
      const baseX = ((f.offset - cameraX * f.parallax) % span + span) % span - 160;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(253, 186, 116, 0.075)' : 'rgba(249, 168, 212, 0.08)';
      ctx.lineWidth = i % 3 === 0 ? 4.5 : 2.8;
      ctx.beginPath();
      ctx.moveTo(baseX, f.y);
      ctx.quadraticCurveTo(baseX + f.length * 0.5, f.y + f.tilt, baseX + f.length, f.y - f.tilt * 0.3);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';

    // Floating microscope bokeh dust motes / ambient vesicles
    const bSpan = viewWidth + 160;
    for (let i = 0; i < this.bokehMotes.length; i += 1) {
      const m = this.bokehMotes[i];
      const sx = ((m.x - cameraX * m.parallax) % bSpan + bSpan) % bSpan - 80;
      const sy = m.y + Math.sin(time * 0.9 + m.phase) * 8;
      const alpha = 0.07 + 0.04 * Math.sin(time * 1.4 + m.phase);
      ctx.fillStyle = i % 3 === 0
        ? `rgba(165, 243, 252, ${alpha.toFixed(3)})`
        : `rgba(253, 230, 138, ${(alpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStreamlines(ctx, viewWidth, flowOffset, surgeFactor, time, isShip, flowAngleDeg, reverseActive) {
    const span = viewWidth + 280;
    const baseAlpha = isShip ? 0.32 + surgeFactor * 0.2 : 0.2 + surgeFactor * 0.32;
    const stretch = 1 + surgeFactor * 0.65;
    const rad = isShip ? (flowAngleDeg * Math.PI) / 180 : 0;
    const dir = reverseActive ? -1 : 1;

    ctx.lineCap = 'round';
    for (let i = 0; i < this.streamlines.length; i += 1) {
      const s = this.streamlines[i];
      const len = s.length * stretch;
      const travel = flowOffset * s.speedScale * dir;
      const x = ((s.offset - travel) % span + span) % span - 160;
      const y = s.y;
      const wave = isShip ? 0 : Math.sin(time * 3 + i) * 4;
      const dx = Math.cos(rad) * len * (reverseActive ? -1 : 1);
      const dy = Math.sin(rad) * len;
      const alpha = (i % 3 === 0 ? baseAlpha * 1.2 : baseAlpha * 0.72).toFixed(3);

      if (reverseActive) {
        ctx.strokeStyle = `rgba(251, 113, 133, ${alpha})`;
      } else if (isShip) {
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(253, 224, 71, ${alpha})`
          : `rgba(234, 179, 8, ${alpha})`;
      } else {
        ctx.strokeStyle = surgeFactor > 0.3 && i % 2 === 0
          ? `rgba(165, 243, 252, ${alpha})`
          : `rgba(56, 189, 248, ${alpha})`;
      }

      ctx.lineWidth = s.thickness + surgeFactor * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.5, y + dy * 0.5 + wave, x + dx, y + dy);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  drawReverseZones(ctx, viewWidth, cameraX, reverseZones, time) {
    for (let i = 0; i < reverseZones.length; i += 1) {
      const z = reverseZones[i];
      const sx = z.startX - cameraX;
      const ex = z.endX - cameraX;
      if (ex < 0 || sx > viewWidth) continue;

      const x0 = Math.max(0, sx);
      const w = Math.min(viewWidth, ex) - x0;

      ctx.fillStyle = 'rgba(225, 29, 72, 0.16)';
      ctx.fillRect(x0, BYPASS_TOP_Y, w, BYPASS_BOTTOM_Y - BYPASS_TOP_Y);

      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.68)';
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, BYPASS_TOP_Y);
      ctx.lineTo(sx, BYPASS_BOTTOM_Y);
      ctx.moveTo(ex, BYPASS_TOP_Y);
      ctx.lineTo(ex, BYPASS_BOTTOM_Y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Backward ripples & chevrons scrolling left
      const drift = (time * 130) % 72;
      ctx.strokeStyle = 'rgba(253, 164, 175, 0.6)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let x = sx + 72 - drift; x < ex - 10; x += 72) {
        if (x < 0 || x > viewWidth) continue;
        for (let row = 0; row < 3; row += 1) {
          const ay = 140 + row * 124;
          ctx.beginPath();
          ctx.moveTo(x + 11, ay - 10);
          ctx.lineTo(x, ay);
          ctx.lineTo(x + 11, ay + 10);
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#fecdd3';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      if (sx > -180 && sx < viewWidth - 40) {
        ctx.fillText(z.label, Math.max(10, sx + 10), BYPASS_TOP_Y + 46);
      }
      ctx.restore();
    }
  }

  drawCheckpoints() {}

  drawAnnotations(ctx, viewWidth, cameraX, annotations) {
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = 'rgba(253, 230, 138, 0.56)';
    for (let i = 0; i < annotations.length; i += 1) {
      const note = annotations[i];
      const sx = note.x - cameraX;
      if (sx < -260 || sx > viewWidth + 40) continue;
      ctx.fillText(note.text, sx, note.y);
    }
  }

  drawBoundaries(ctx, viewWidth, cameraX, shipStartX, verticalOffset = 0, viewHeight = WORLD_HEIGHT) {
    const splitScreenX = shipStartX - cameraX;
    const muscleTile = this.getSprite('muscleTile');
    const topExtra = verticalOffset + 24;
    const bottomExtra = Math.max(24, viewHeight - verticalOffset - WORLD_HEIGHT + 24);

    // Solid seamless coral-plum striated muscle tissue corridor before 75%
    const solidEnd = Math.min(viewWidth + 16, Math.max(-16, splitScreenX));
    if (solidEnd > -16) {
      // Deep tissue fill behind top/bottom bands for portrait screens
      if (verticalOffset > 0) {
        ctx.fillStyle = '#3b1228';
        ctx.fillRect(-16, -topExtra, solidEnd + 16, topExtra + 4);
        ctx.fillStyle = '#2a0d22';
        ctx.fillRect(-16, WORLD_HEIGHT - 2, solidEnd + 16, bottomExtra + 4);
      }

      if (muscleTile) {
        const tileW = 256;
        const startX = -((cameraX % tileW + tileW) % tileW);

        // Floor strip (normal orientation)
        for (let x = startX; x < solidEnd; x += tileW) {
          const drawW = Math.min(tileW, solidEnd - x);
          if (drawW <= 0) continue;
          const srcW = (drawW / tileW) * muscleTile.width;
          ctx.drawImage(muscleTile, 0, 0, srcW, muscleTile.height, x, FLOOR_Y, drawW, WORLD_HEIGHT - FLOOR_Y + 4);
        }

        // Ceiling strip (vertically mirrored so glossy membrane rim faces inward!)
        ctx.save();
        ctx.translate(0, CEILING_Y);
        ctx.scale(1, -1);
        for (let x = startX; x < solidEnd; x += tileW) {
          const drawW = Math.min(tileW, solidEnd - x);
          if (drawW <= 0) continue;
          const srcW = (drawW / tileW) * muscleTile.width;
          ctx.drawImage(muscleTile, 0, 0, srcW, muscleTile.height, x, 0, drawW, CEILING_Y + 4);
        }
        ctx.restore();
      } else {
        // Fallback cel-shaded muscle bands
        ctx.fillStyle = '#9e3958';
        ctx.fillRect(-16, -topExtra, solidEnd + 16, CEILING_Y + topExtra);
        ctx.fillRect(-16, FLOOR_Y, solidEnd + 16, WORLD_HEIGHT - FLOOR_Y + bottomExtra);
        ctx.strokeStyle = '#1b0a1c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, CEILING_Y);
        ctx.lineTo(solidEnd, CEILING_Y);
        ctx.moveTo(0, FLOOR_Y);
        ctx.lineTo(solidEnd, FLOOR_Y);
        ctx.stroke();
      }
    }

    // Open 2D Vessel-Bypass dashed amber edges after 75% (Ship/Wave plane)
    const openStart = Math.max(-16, splitScreenX);
    if (openStart < viewWidth + 16) {
      ctx.fillStyle = 'rgba(202, 138, 4, 0.14)';
      ctx.fillRect(openStart, -topExtra, viewWidth + 16 - openStart, BYPASS_TOP_Y + topExtra);
      ctx.fillRect(openStart, BYPASS_BOTTOM_Y, viewWidth + 16 - openStart, WORLD_HEIGHT - BYPASS_BOTTOM_Y + bottomExtra);

      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.setLineDash([10, 7]);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(openStart, BYPASS_TOP_Y);
      ctx.lineTo(viewWidth + 16, BYPASS_TOP_Y);
      ctx.moveTo(openStart, BYPASS_BOTTOM_Y);
      ctx.lineTo(viewWidth + 16, BYPASS_BOTTOM_Y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (splitScreenX >= -8 && splitScreenX <= viewWidth + 8) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
        ctx.setLineDash([5, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitScreenX, BYPASS_TOP_Y);
        ctx.lineTo(splitScreenX, BYPASS_BOTTOM_Y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }

  drawPlatforms(ctx, viewWidth, cameraX, platforms) {
    const muscleTile = this.getSprite('muscleTile');

    for (let i = 0; i < platforms.length; i += 1) {
      const p = platforms[i];
      const sx = p.x - cameraX;
      if (sx + p.w < -20 || sx > viewWidth + 20) continue;

      ctx.save();
      // Rounded cartoon step silhouette
      this.roundRectPath(ctx, sx, p.y, p.w, p.h, 8);
      ctx.clip();

      if (muscleTile) {
        const tileW = 256;
        for (let tx = 0; tx < p.w; tx += tileW) {
          const dw = Math.min(tileW, p.w - tx);
          const sw = (dw / tileW) * muscleTile.width;
          ctx.drawImage(muscleTile, 0, 0, sw, muscleTile.height, sx + tx, p.y, dw, Math.max(p.h, 52));
        }
      } else {
        ctx.fillStyle = '#c9566e';
        ctx.fillRect(sx, p.y, p.w, p.h);
      }

      // Rounded cut-fiber cross-section highlight on vertical left/right ends
      ctx.fillStyle = 'rgba(254, 205, 211, 0.24)';
      ctx.beginPath();
      ctx.ellipse(sx + 7, p.y + p.h * 0.5, 6, Math.max(10, p.h * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(76, 5, 25, 0.34)';
      ctx.beginPath();
      ctx.ellipse(sx + p.w - 7, p.y + p.h * 0.5, 6, Math.max(10, p.h * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Thick dark rounded cartoon outline + top glossy membrane rim
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx + 8, p.y + 3);
      ctx.lineTo(sx + p.w - 8, p.y + 3);
      ctx.stroke();

      ctx.strokeStyle = '#19081b';
      ctx.lineWidth = 3.2;
      this.roundRectPath(ctx, sx, p.y, p.w, p.h, 8);
      ctx.stroke();
    }
  }

  drawGagPads(ctx, viewWidth, cameraX, gagPads, time, player, inGag) {
    const gagSprite = this.getSprite('gagStrip');
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    for (let i = 0; i < gagPads.length; i += 1) {
      const pad = gagPads[i];
      const sx = pad.x - cameraX;
      if (sx + pad.w < -20 || sx > viewWidth + 20) continue;

      const playerOnThis =
        inGag &&
        player.x + player.size > pad.x &&
        player.x < pad.x + pad.w &&
        Math.abs(player.y + player.size - pad.surfaceY) <= 6;

      // Squish/wobble when Jarvis touches the sticky GAG brush strip!
      const wobble = playerOnThis ? Math.sin(time * 24) * 2.5 : Math.sin(time * 3.5 + i) * 0.8;
      const drawH = 22 - (playerOnThis ? 4 : 0) + wobble;
      const drawY = pad.surfaceY - drawH + 3;

      if (gagSprite) {
        const tileW = 96;
        for (let tx = 0; tx < pad.w; tx += tileW) {
          const dw = Math.min(tileW, pad.w - tx);
          const sw = (dw / tileW) * gagSprite.width;
          ctx.drawImage(gagSprite, 0, 0, sw, gagSprite.height, sx + tx, drawY, dw, drawH);
        }
      } else {
        ctx.fillStyle = '#d946ef';
        ctx.fillRect(sx, pad.y, pad.w, pad.h);
      }

      // Floating negative charge '−' symbols
      ctx.fillStyle = '#f5d0fe';
      for (let x = sx + 14; x < sx + pad.w - 10; x += 28) {
        const floatY = Math.sin(time * 4 + x * 0.05) * 2.2;
        ctx.fillText('−', x, drawY - 3 + floatY);
      }
    }
  }

  drawSpikes(ctx, viewWidth, cameraX, spikes, time, shielded, player) {
    const spikeSprite = this.getSprite('spikeReceptor');

    for (let i = 0; i < spikes.length; i += 1) {
      const sp = spikes[i];
      const sx = sp.x - cameraX;
      if (sx + sp.w < -24 || sx > viewWidth + 24) continue;

      const isDown = sp.orientation === 'down';
      const bob = Math.sin(time * 6 + i * 0.8) * 1.1;

      ctx.save();
      if (shielded) {
        ctx.globalAlpha = 0.72;
      }

      if (spikeSprite) {
        // Align tight inner spike art to exact 34x34 hitbox (with subtle overhang for prongs)
        const drawW = sp.w + 10;
        const drawH = sp.h + 8;
        const cx = sx + sp.w * 0.5;
        const cy = sp.y + sp.h * 0.5;

        ctx.translate(cx, cy + (isDown ? -bob : bob));
        if (isDown) ctx.scale(1, -1);
        ctx.drawImage(spikeSprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      } else {
        // Fallback cartoon spike
        const baseY = isDown ? sp.y : sp.y + sp.h;
        const tipY = isDown ? sp.y + sp.h : sp.y;
        ctx.fillStyle = '#fb923c';
        ctx.strokeStyle = '#1b0714';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx + 2, baseY);
        ctx.lineTo(sx + sp.w * 0.5, tipY);
        ctx.lineTo(sx + sp.w - 2, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Visually clog nearby receptor spikes with mini blue LNP dots while shielded!
      if (shielded && Math.abs(sp.x - player.x) < 190) {
        const tipX = sx + sp.w * 0.5;
        const tipY = isDown ? sp.y + sp.h - 2 : sp.y + 4;
        const dots = [
          [-7, isDown ? -3 : 5],
          [0, isDown ? -1 : 1],
          [7, isDown ? -3 : 5],
        ];
        for (let d = 0; d < dots.length; d += 1) {
          ctx.fillStyle = d === 1 ? '#93c5fd' : '#3b82f6';
          ctx.strokeStyle = '#160919';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(tipX + dots[d][0], tipY + dots[d][1], 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }

  drawPortals(ctx, viewWidth, cameraX, portals, time) {
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';

    for (let i = 0; i < portals.length; i += 1) {
      const p = portals[i];
      const sx = p.x - cameraX;
      if (sx < -64 || sx > viewWidth + 64) continue;

      const reg = FLOW_REGIMES[p.regime] || FLOW_REGIMES.normal;
      const spriteKey =
        p.regime === 'slow'
          ? 'portalSlow'
          : p.regime === 'turbo'
            ? 'portalTurbo'
            : 'portalNormal';
      const sprite = this.getSprite(spriteKey);
      const pulse = 1 + 0.06 * Math.sin(time * 5 + i);

      ctx.save();
      ctx.translate(sx, p.y);

      if (sprite) {
        const w = (p.regime === 'turbo' ? 76 : 68) * pulse;
        const h = (p.h + 18) * pulse;
        ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.strokeStyle = reg.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, p.h * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Micro trailing bubbles
      for (let b = 0; b < 3; b += 1) {
        const bx = -18 + ((time * 30 + b * 14) % 36);
        const by = Math.sin(time * 4 + b * 2.1 + i) * 32;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const portalLabel =
        p.regime === 'slow' ? 'SLOW' : p.regime === 'turbo' ? 'FAST' : 'FLOW';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(portalLabel, 0, -p.h * 0.5 - 12);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  drawJumpOrbs(ctx, viewWidth, cameraX, jumpOrbs, time) {
    const sprite = this.getSprite('jumpOrb');

    for (let i = 0; i < jumpOrbs.length; i += 1) {
      const orb = jumpOrbs[i];
      const sx = orb.x - cameraX;
      if (sx < -44 || sx > viewWidth + 44) continue;

      const pulse = 1 + 0.12 * Math.sin(time * 6 + orb.pulsePhase);
      const size = orb.radius * 2.55 * pulse;

      ctx.save();
      ctx.translate(sx, orb.y);
      ctx.rotate(time * 0.8);
      if (orb.used) ctx.globalAlpha = 0.42;

      if (sprite) {
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawSaturationOrbs(ctx, viewWidth, cameraX, satOrbs, time) {
    const sprite = this.getSprite('saturationOrb');
    ctx.font = '800 9.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';

    for (let i = 0; i < satOrbs.length; i += 1) {
      const orb = satOrbs[i];
      if (orb.used) continue;
      const sx = orb.x - cameraX;
      if (sx < -56 || sx > viewWidth + 56) continue;

      const bob = Math.sin(time * 4 + i) * 3.5;
      const pulse = 1 + 0.06 * Math.sin(time * 5);
      const size = orb.radius * 3.1 * pulse;

      ctx.save();
      ctx.translate(sx, orb.y + bob);
      if (sprite) {
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#bfdbfe';
      ctx.fillText(orb.label, 0, -orb.radius - 12);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  drawValveGates(ctx, viewWidth, cameraX, gates, time, shipStartX) {
    const leafSprite = this.getSprite('valveLeaf');

    for (let i = 0; i < gates.length; i += 1) {
      const valve = gates[i];
      const sx = valve.x - cameraX;
      if (sx + valve.w < -28 || sx > viewWidth + 28) continue;

      const isShipZone = valve.x >= shipStartX;
      const g = getValveGeometry(valve, time, isShipZone);
      const closingWarn = g.openRatio < 0.28;
      const bow = closingWarn ? 3 : -2;

      const topH = Math.max(8, g.topDoorBottom - g.topBound);
      const botH = Math.max(8, g.bottomBound - g.bottomDoorTop);

      if (leafSprite) {
        // Upper endothelial leaf gate
        ctx.drawImage(leafSprite, sx - 5 + bow, g.topBound - 2, valve.w + 10, topH + 6);

        // Lower endothelial leaf gate (vertically flipped)
        ctx.save();
        ctx.translate(sx + valve.w * 0.5, g.bottomBound + 2);
        ctx.scale(1, -1);
        ctx.drawImage(leafSprite, -(valve.w + 10) * 0.5 - bow, 0, valve.w + 10, botH + 6);
        ctx.restore();
      } else {
        ctx.fillStyle = closingWarn ? '#fb923c' : '#2dd4bf';
        ctx.strokeStyle = '#14091b';
        ctx.lineWidth = 3;
        ctx.fillRect(sx, g.topBound, valve.w, topH);
        ctx.strokeRect(sx, g.topBound, valve.w, topH);
        ctx.fillRect(sx, g.bottomDoorTop, valve.w, botH);
        ctx.strokeRect(sx, g.bottomDoorTop, valve.w, botH);
      }

      if (closingWarn) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(sx - 2, g.topDoorBottom - 4, valve.w + 4, 4);
        ctx.strokeRect(sx - 2, g.bottomDoorTop, valve.w + 4, 4);
      }
    }
  }

  drawSyringe(ctx, cameraX, plungerProgress, surgeFactor, time) {
    const tipX = 0 - cameraX;
    if (tipX < -80) return;

    const tipY = FLOOR_Y - 19;
    const barrelSprite = this.getSprite('syringeBarrel');

    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(-0.34);

    // Align syringe local coordinates so needle tip (237, 50) sits cleanly at (0, 0)
    const drawW = 240;
    const drawH = 100;
    const ox = -237;
    const oy = -50;

    // 1. Dynamic rubber stopper + plunger rod (slides smoothly right as plungerProgress: 0 → 1)
    const plungerFaceLocal = 46 + plungerProgress * 102;
    const rodEndLocal = plungerFaceLocal - 68;

    // Plunger rod
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#160919';
    ctx.lineWidth = 3.2;
    ctx.fillRect(ox + rodEndLocal, oy + 44, plungerFaceLocal - 10 - rodEndLocal, 12);
    ctx.strokeRect(ox + rodEndLocal, oy + 44, plungerFaceLocal - 10 - rodEndLocal, 12);

    // Thumb plate
    ctx.fillStyle = '#cbd5e1';
    this.roundRectPath(ctx, ox + rodEndLocal - 6, oy + 26, 12, 48, 5);
    ctx.fill();
    ctx.stroke();

    // 2. Sloshing cyan vaccine fluid draining behind the glass barrel!
    const fluidRight = 160;
    const fluidW = Math.max(0, fluidRight - plungerFaceLocal);
    if (fluidW > 1) {
      const slosh = Math.sin(time * 5.2) * (2.5 + surgeFactor * 2.5);
      const grad = ctx.createLinearGradient(0, oy + 24, 0, oy + 76);
      grad.addColorStop(0, '#a5f3fc');
      grad.addColorStop(0.45, '#22d3ee');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ox + plungerFaceLocal, oy + 24 + slosh);
      ctx.lineTo(ox + fluidRight, oy + 24 - slosh * 0.4);
      ctx.lineTo(ox + fluidRight, oy + 76);
      ctx.lineTo(ox + plungerFaceLocal, oy + 76);
      ctx.closePath();
      ctx.fill();

      // Tiny bubbles inside vaccine fluid
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (let b = 0; b < 3; b += 1) {
        const bx = ox + plungerFaceLocal + 8 + ((b * 27) % Math.max(12, fluidW - 10));
        const by = oy + 36 + b * 12 + Math.sin(time * 4 + b) * 3;
        if (bx < ox + fluidRight - 5) {
          ctx.beginPath();
          ctx.arc(bx, by, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Rubber stopper
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#160919';
    ctx.lineWidth = 3.2;
    this.roundRectPath(ctx, ox + plungerFaceLocal - 12, oy + 24, 14, 52, 4);
    ctx.fill();
    ctx.stroke();

    // 3. Translucent cartoon glass barrel overlay (ticks, glare, needle & flange)
    if (barrelSprite) {
      ctx.drawImage(barrelSprite, ox, oy, drawW, drawH);
    } else {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3;
      ctx.strokeRect(ox + 30, oy + 20, 134, 60);
    }

    ctx.restore();
  }

  drawCapillaryArray(ctx, viewWidth, cameraX, goals, time, winProgress, hitGoalId) {
    const capSprite = this.getSprite('lymphCapillary');
    ctx.font = '800 9.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';

    for (let i = 0; i < goals.length; i += 1) {
      const g = goals[i];
      const sx = g.x - cameraX;
      if (sx < -130 || sx > viewWidth + 130) continue;

      const isPrimary = g.id === 'center';
      const isHit = g.id === hitGoalId;
      const baseR = isPrimary ? GOAL_RADIUS : GOAL_RADIUS * 0.85;
      const pulse = 1 + Math.sin(time * 3.4 + i * 1.1) * 0.05;
      const size = baseR * 2.55 * (pulse + (isHit ? winProgress * 0.25 : 0));

      ctx.save();
      ctx.translate(sx, g.y);

      // Intake current swirl arcs pulling Jarvis inward
      ctx.save();
      ctx.rotate(-time * 2.1);
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR + 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(time * (isPrimary ? 0.5 : -0.4));
      if (capSprite) {
        ctx.drawImage(capSprite, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#0b1e4a';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = isPrimary ? '#bae6fd' : 'rgba(186, 230, 253, 0.8)';
      ctx.fillText(g.label, 0, baseR + 24);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  drawPlayer(
    ctx,
    cameraX,
    player,
    time,
    surgeFactor,
    skin,
    peg,
    shieldRemaining,
    depotRatio,
    isShip,
    expression,
    squash,
    scale = 1,
    alpha = 1
  ) {
    const cx = player.x - cameraX + player.size * 0.5;
    const cy = player.y + player.size * 0.5;
    const half = player.size * 0.5 * scale;
    const sprite = this.getSprite(skin.id === 'dogim4' ? 'jarvisDogim4' : 'jarvisMc3');

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);

    // Depot retention progress arc when dragging on a GAG pad
    if (depotRatio > 0.02) {
      ctx.strokeStyle = depotRatio > 0.65 ? '#fb7185' : '#f5d0fe';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        half + 11,
        -Math.PI * 0.5,
        -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, depotRatio)
      );
      ctx.stroke();
    }

    // Active Saturation Shield (bubbly cartoon protective barrier + orbiting blue LNPs)
    if (shieldRemaining > 0) {
      const ratio = Math.min(1, shieldRemaining / SHIELD_DURATION);
      const rShield = half + 16;
      ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, rShield, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rShield, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
      ctx.stroke();

      for (let d = 0; d < 6; d += 1) {
        const a = time * 4.5 + (d * Math.PI * 2) / 6;
        ctx.fillStyle = d % 2 === 0 ? '#bae6fd' : '#3b82f6';
        ctx.strokeStyle = '#160919';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rShield, Math.sin(a) * rShield, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.rotate(player.rotation);
    ctx.scale(squash.x, squash.y);

    // 2D Ship / submarine glider tail & nose cone during Stage 4 finale
    if (isShip) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#180a1c';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(half - 2, -6);
      ctx.lineTo(half + 12, 0);
      ctx.lineTo(half - 2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.moveTo(-half + 2, -half * 0.45);
      ctx.lineTo(-half - 10, -half * 0.9);
      ctx.lineTo(-half - 4, 0);
      ctx.lineTo(-half - 10, half * 0.9);
      ctx.lineTo(-half + 2, half * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Radiating PEG brush hairs (fluffier/denser for 40 nm Dense PEG!)
    const hairCount = peg.denseCorona ? 16 : 8;
    const hairLen = peg.denseCorona ? 6.5 : 4.2;
    ctx.strokeStyle = peg.denseCorona ? 'rgba(207, 250, 254, 0.85)' : 'rgba(207, 250, 254, 0.48)';
    ctx.lineWidth = peg.denseCorona ? 2 : 1.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < hairCount; i += 1) {
      const a = (i * Math.PI * 2) / hairCount + Math.sin(time * 7 + i) * 0.08;
      const r0 = half + 0.5;
      const r1 = half + hairLen + surgeFactor * 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Pre-rasterized Jarvis face portrait inside a crisp glowing neon HUD cube frame!
    const faceSprite = this.getSprite('jarvisFace');
    if (faceSprite) {
      const r = Math.max(5, half * 0.28);
      ctx.save();
      this.roundRectPath(ctx, -half, -half, half * 2, half * 2, r);
      ctx.clip();
      ctx.drawImage(faceSprite, -half, -half, half * 2, half * 2);

      // Subtle HUD visor glare & skin tint on edges so MC3 vs DOG-IM4 remain distinct
      const glare = ctx.createLinearGradient(-half, -half, half, half);
      glare.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      glare.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
      glare.addColorStop(1, skin.id === 'dogim4' ? 'rgba(251, 146, 60, 0.26)' : 'rgba(34, 211, 238, 0.18)');
      ctx.fillStyle = glare;
      ctx.fillRect(-half, -half, half * 2, half * 2);

      // Subtle panic red-amber HUD rim flash when skimming spikes
      if (expression === 'panic' && shieldRemaining <= 0) {
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
        ctx.lineWidth = 4;
        ctx.strokeRect(-half + 1, -half + 1, half * 2 - 2, half * 2 - 2);
      }
      ctx.restore();

      // Bold comic dark outer border + glowing inner neon HUD rim
      ctx.strokeStyle = '#140a1d';
      ctx.lineWidth = 3.4;
      this.roundRectPath(ctx, -half, -half, half * 2, half * 2, r);
      ctx.stroke();

      ctx.strokeStyle =
        shieldRemaining > 0
          ? '#93c5fd'
          : expression === 'panic'
            ? '#fb7185'
            : skin.coreColor;
      ctx.lineWidth = 2;
      this.roundRectPath(ctx, -half + 1.2, -half + 1.2, half * 2 - 2.4, half * 2 - 2.4, Math.max(3, r - 1));
      ctx.stroke();
    } else if (sprite) {
      const drawS = half * 2.24;
      ctx.drawImage(sprite, -drawS * 0.5, -drawS * 0.5, drawS, drawS);
      this.drawExpressiveEyes(ctx, half, expression);
    } else {
      ctx.fillStyle = skin.coreColor;
      ctx.strokeStyle = '#140a1d';
      ctx.lineWidth = 3;
      this.roundRectPath(ctx, -half, -half, half * 2, half * 2, 8);
      ctx.fill();
      ctx.stroke();
      this.drawExpressiveEyes(ctx, half, expression);
    }

    ctx.restore();
  }

  drawCargoOrbs(ctx, viewWidth, cameraX, cargoOrbs, time) {
    for (let i = 0; i < cargoOrbs.length; i += 1) {
      const orb = cargoOrbs[i];
      if (orb.collected) continue;
      const sx = orb.x - cameraX;
      if (sx < -28 || sx > viewWidth + 28) continue;

      const bob = Math.sin(time * 5.2 + orb.phase) * 3.5;
      const pulse = 1 + 0.14 * Math.sin(time * 7 + orb.phase);
      const r = orb.radius * pulse;

      ctx.save();
      ctx.translate(sx, orb.y + bob);

      // Soft outer halo
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Rotating glossy golden diamond core
      ctx.rotate(time * 2.2 + orb.phase);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#180a1c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.86, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.86, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular white sparkle center
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.16, -r * 0.2, r * 0.26, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  drawBestMarker(ctx, viewWidth, cameraX, bestX, bestPercent, time) {
    const sx = bestX - cameraX;
    if (sx < -60 || sx > viewWidth + 60) return;

    const pulse = 0.55 + 0.25 * Math.sin(time * 4.5);
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, CEILING_Y + 6);
    ctx.lineTo(sx, FLOOR_Y - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small glowing BEST badge
    const label = `BEST ${bestPercent}%`;
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    const tw = ctx.measureText(label).width + 14;
    const bx = sx - tw * 0.5;
    const by = CEILING_Y + 12;
    ctx.fillStyle = 'rgba(24, 10, 29, 0.86)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    this.roundRectPath(ctx, bx, by, tw, 20, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, by + 10.5);
    ctx.restore();
  }

  drawSpeedLines(ctx, viewWidth, time, intensity) {
    ctx.save();
    ctx.strokeStyle = `rgba(165, 243, 252, ${(0.18 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i += 1) {
      const y = CEILING_Y + 24 + ((i * 53) % (FLOOR_Y - CEILING_Y - 48));
      const len = 60 + (i % 3) * 45;
      const x = viewWidth - (((time * 1350 + i * 197) % (viewWidth + len + 120)) - 60);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStageBanner(ctx, viewWidth, banner) {
    const t = banner.timer / banner.maxTime;
    let alpha = 1;
    if (t < 0.14) alpha = t / 0.14;
    else if (t > 0.72) alpha = Math.max(0, (1 - t) / 0.28);

    const slideY = t < 0.14 ? (1 - t / 0.14) * -14 : 0;
    const cx = viewWidth * 0.5;
    const cy = CEILING_Y + 42 + slideY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const title = `${banner.range} · ${banner.name}`;
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    const w = Math.max(190, ctx.measureText(title).width + 36);
    const h = 32;

    ctx.fillStyle = 'rgba(20, 8, 26, 0.86)';
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
    ctx.lineWidth = 2;
    this.roundRectPath(ctx, cx - w * 0.5, cy - h * 0.5, w, h, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(title, cx, cy + 0.5);
    ctx.restore();
  }

  drawExpressiveEyes(ctx, half, expression) {
    const eyeY = -half * 0.12;
    const lx = -half * 0.24;
    const rx = half * 0.34;

    if (expression === 'happy') {
      // Sparkling happy arcs entering lymphatic capillary!
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(lx, eyeY + 2, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, eyeY + 2, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      return;
    }

    if (expression === 'squint') {
      // Determined jump squint
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx - 4, eyeY - 2);
      ctx.lineTo(lx + 3, eyeY + 1);
      ctx.lineTo(lx - 4, eyeY + 3);
      ctx.moveTo(rx + 4, eyeY - 2);
      ctx.lineTo(rx - 3, eyeY + 1);
      ctx.lineTo(rx + 4, eyeY + 3);
      ctx.stroke();
      return;
    }

    // Crisp cartoon white eyes with expressive pupils
    const isPanic = expression === 'panic';
    const er = isPanic ? 5 : 4.2;
    const pr = isPanic ? 1.8 : 2.3;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#140a1d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(lx, eyeY, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, eyeY, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils look slightly right into the flow
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(lx + (isPanic ? 0.5 : 1.3), eyeY, pr, 0, Math.PI * 2);
    ctx.arc(rx + (isPanic ? 0.5 : 1.3), eyeY, pr, 0, Math.PI * 2);
    ctx.fill();

    // Tiny specular eye sparkles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx - 0.8, eyeY - 1.5, 1.1, 0, Math.PI * 2);
    ctx.arc(rx - 0.8, eyeY - 1.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
}
