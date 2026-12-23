/**
 * Physics, collision, oblique drift, and conserved-dose mass-balance helpers
 * for Jarvis: LNP Dash.
 */

import {
  U_BASE,
  U_INJ,
  TAU,
  CEILING_Y,
  FLOOR_Y,
  BYPASS_TOP_Y,
  BYPASS_BOTTOM_Y,
  PLAYER_START_X,
  SPIKE_HITBOX_INSET_X,
  SPIKE_HITBOX_INSET_TOP,
  STEP_LAND_TOLERANCE,
  GOAL_CAPTURE_RADIUS,
} from './constants.js';

/**
 * Decaying syringe injection pressure spike:
 *   u(t) = u_base + u_inj * exp(-t / tau)
 */
export function getFlowVelocity(elapsedSeconds, baseSpeed = U_BASE) {
  const t = Math.max(0, elapsedSeconds);
  return baseSpeed + U_INJ * Math.exp(-t / TAU);
}

/**
 * Normalized injection surge factor in [0, 1].
 */
export function getSurgeFactor(elapsedSeconds) {
  const t = Math.max(0, elapsedSeconds);
  return Math.exp(-t / TAU);
}

/**
 * Prevent movement behind x = 0 (syringe orifice).
 */
export function clampBehindOrigin(x) {
  return x < PLAYER_START_X ? PLAYER_START_X : x;
}

/**
 * Axis-aligned rectangle overlap test.
 */
export function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Forgiving triangle spike collision check.
 * Dogs-IM4 applies a slightly tighter hitbox margin (spikeMarginBonus < 0).
 */
export function checkSpikeCollision(playerRect, spike, marginBonus = 0) {
  const insetX = Math.max(4, SPIKE_HITBOX_INSET_X + marginBonus);
  const insetTop = Math.max(3, SPIKE_HITBOX_INSET_TOP + marginBonus);
  const left = spike.x + insetX;
  const right = spike.x + spike.w - insetX;
  const hitW = right - left;

  if (hitW <= 0) return false;

  if (spike.orientation === 'down') {
    return rectsOverlap(playerRect, {
      x: left,
      y: spike.y,
      w: hitW,
      h: spike.h - insetTop,
    });
  }

  return rectsOverlap(playerRect, {
    x: left,
    y: spike.y + insetTop,
    w: hitW,
    h: spike.h - insetTop,
  });
}

/**
 * Resolve floor, ceiling, and elevated myocyte/ECM step collisions in cube mode.
 */
export function resolveTerrainCollisions(player, prevY, platforms) {
  let grounded = false;
  let hitSideWall = false;

  const pLeft = player.x;
  const pRight = player.x + player.size;
  const prevBottom = prevY + player.size;

  if (player.y + player.size >= FLOOR_Y) {
    player.y = FLOOR_Y - player.size;
    if (player.vy > 0) player.vy = 0;
    grounded = true;
  }

  if (player.y <= CEILING_Y) {
    player.y = CEILING_Y;
    if (player.vy < 0) player.vy = 0;
  }

  for (let i = 0; i < platforms.length; i += 1) {
    const plat = platforms[i];
    if (pRight <= plat.x || pLeft >= plat.x + plat.w) continue;

    const pTop = player.y;
    const pBottom = player.y + player.size;
    if (pBottom <= plat.y || pTop >= plat.y + plat.h) continue;

    if (player.vy >= 0 && prevBottom <= plat.y + STEP_LAND_TOLERANCE) {
      player.y = plat.y - player.size;
      player.vy = 0;
      grounded = true;
    } else if (prevY >= plat.y + plat.h - 4) {
      player.y = plat.y + plat.h;
      if (player.vy < 0) player.vy = 0;
    } else {
      hitSideWall = true;
      break;
    }
  }

  return { grounded, hitSideWall };
}

/**
 * Check if player cube rests directly on a sticky GAG collagen mesh pad.
 */
export function isOnGagPad(player, gagPads) {
  const footY = player.y + player.size;
  const pLeft = player.x + 2;
  const pRight = player.x + player.size - 2;

  for (let i = 0; i < gagPads.length; i += 1) {
    const pad = gagPads[i];
    if (pRight <= pad.x || pLeft >= pad.x + pad.w) continue;
    if (Math.abs(footY - pad.surfaceY) <= 5) {
      return true;
    }
  }
  return false;
}

/**
 * Compute pumping lymphatic valve gate geometry at time t: α_L(t).
 */
export function getValveGeometry(valve, time, isShipMode) {
  const openRatio = 0.5 + 0.5 * Math.sin(time * valve.freq + valve.phase);
  const gap = valve.minGap + (valve.maxGap - valve.minGap) * openRatio;
  const topBound = isShipMode ? BYPASS_TOP_Y : CEILING_Y;
  const bottomBound = isShipMode ? BYPASS_BOTTOM_Y : FLOOR_Y;

  const topDoorBottom = Math.max(topBound + 12, valve.centerY - gap * 0.5);
  const bottomDoorTop = Math.min(bottomBound - 12, valve.centerY + gap * 0.5);

  return {
    openRatio,
    gap,
    topBound,
    bottomBound,
    topDoorBottom,
    bottomDoorTop,
  };
}

/**
 * Test collision against upper or lower leaf of a pumping lymphatic valve gate.
 */
export function checkValveCollision(playerRect, valve, time, isShipMode) {
  if (
    playerRect.x + playerRect.w <= valve.x + 3 ||
    playerRect.x >= valve.x + valve.w - 3
  ) {
    return false;
  }

  const g = getValveGeometry(valve, time, isShipMode);
  const topLeaf = {
    x: valve.x + 3,
    y: g.topBound,
    w: valve.w - 6,
    h: Math.max(0, g.topDoorBottom - g.topBound),
  };
  const bottomLeaf = {
    x: valve.x + 3,
    y: g.bottomDoorTop,
    w: valve.w - 6,
    h: Math.max(0, g.bottomBound - g.bottomDoorTop),
  };

  // Slight vertical forgiveness inside the moving door edge
  const forgivingPlayer = {
    x: playerRect.x + 2,
    y: playerRect.y + 3,
    w: Math.max(2, playerRect.w - 4),
    h: Math.max(2, playerRect.h - 6),
  };

  return rectsOverlap(forgivingPlayer, topLeaf) || rectsOverlap(forgivingPlayer, bottomLeaf);
}

/**
 * Distance test for pulsing jump orbs and saturation shield orbs.
 */
export function checkOrbOverlap(player, orb, extraRadius = 0) {
  const cx = player.x + player.size * 0.5;
  const cy = player.y + player.size * 0.5;
  const r = orb.radius + player.size * 0.45 + extraRadius;
  const dx = cx - orb.x;
  const dy = cy - orb.y;
  return dx * dx + dy * dy <= r * r;
}

/**
 * Check if player X lies inside any reverse / opposing-flow zone (u = -1.0 µm/s).
 */
export function getActiveReverseZone(x, reverseZones) {
  for (let i = 0; i < reverseZones.length; i += 1) {
    const z = reverseZones[i];
    if (x >= z.startX && x <= z.endX) return z;
  }
  return null;
}

/**
 * Current oblique flow angle θ (degrees) in the 2D Ship/Wave plane.
 */
export function getFlowAngleDeg(x, obliqueZones) {
  for (let i = 0; i < obliqueZones.length; i += 1) {
    const z = obliqueZones[i];
    if (x >= z.startX && x <= z.endX) return z.angleDeg;
  }
  return 0;
}

/**
 * Check capture against the staggered 3-capillary lymphatic array.
 * Returns matched goal object ({ id, label, x, y }) or null.
 */
export function checkCapillaryArray(player, goals, captureRadius = GOAL_CAPTURE_RADIUS) {
  const cx = player.x + player.size * 0.5;
  const cy = player.y + player.size * 0.5;
  const r2 = captureRadius * captureRadius;

  for (let i = 0; i < goals.length; i += 1) {
    const g = goals[i];
    const dx = cx - g.x;
    const dy = cy - g.y;
    if (dx * dx + dy * dy <= r2) {
      return g;
    }
  }
  return null;
}

/**
 * Snap cube rotation smoothly to nearest 90° increment on landing.
 */
export function snapAngleToRightAngle(angle) {
  const quarterTurn = Math.PI * 0.5;
  return Math.round(angle / quarterTurn) * quarterTurn;
}

/**
 * Create an exact float64 conserved-dose state (M0 = 1.0).
 */
export function createMassBalance() {
  return {
    tissue: 0, // M_tissue (GAG depot retention)
    cleared: 0, // M_cleared (receptor uptake / local soreness)
    lymph: 0, // M_lymph (capillary entry -> dLN)
    bypass: 0, // M_bypass (missed vessel / edge exit)
    active: 1, // remaining circulating dose in corridor
    error: 0, // |sum(M_i) - 1.0| (always < 1e-13)
  };
}

/**
 * Step conserved dose fractions cleanly while keeping sum(M_i) === 1.0 within float64 precision.
 */
export function transferDose(mass, compartment, delta) {
  if (delta <= 0 || mass.active <= 0) return;
  const actual = Math.min(delta, mass.active);
  mass[compartment] += actual;
  mass.active = Math.max(0, 1 - (mass.tissue + mass.cleared + mass.lymph + mass.bypass));
  mass.error = Math.abs(mass.active + mass.tissue + mass.cleared + mass.lymph + mass.bypass - 1);
}

/**
 * Flush remaining active dose into the terminal outcome compartment.
 */
export function finalizeMassBalance(mass, compartment) {
  if (mass.active > 0) {
    mass[compartment] += mass.active;
    mass.active = 0;
  }
  mass.error = Math.abs(mass.active + mass.tissue + mass.cleared + mass.lymph + mass.bypass - 1);
}
