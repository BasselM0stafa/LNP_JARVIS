/**
 * Full 4-Stage Level: "Deltoid Fascicle — Complete Transport Course" (0% → 100%)
 *
 * Stage 0 (  0–25%): MC3 Sprint — Pe = 20,000, wide flat blocks, sparse spikes
 * Stage 1 ( 25–50%): Extracellular Maze — Dy << Dx steps, GAG strips, jump orbs, valve gates
 * Stage 2 ( 50–75%): DOG-IM4 Gauntlet — Pe = 10 slow stretches, dense k_u spikes, Km=50 orbs
 * Stage 3 (75–100%): 2D Oblique Bypass Finale — Ship/Wave mode, θ: 20°→30°→60°, u < 0 zone,
 *                    staggered 3-capillary lymphatic array (2.3x capture boost nod)
 */

import {
  FLOOR_Y,
  CEILING_Y,
  BYPASS_TOP_Y,
  BYPASS_BOTTOM_Y,
  LEVEL_LENGTH,
  SHIP_MODE_START_X,
  SPIKE_WIDTH,
  SPIKE_HEIGHT,
  GAG_PAD_HEIGHT,
} from './constants.js';

function spikes(startX, baseY, count = 1, orientation = 'up') {
  const arr = [];
  for (let i = 0; i < count; i += 1) {
    arr.push({
      x: startX + i * SPIKE_WIDTH,
      y: orientation === 'up' ? baseY - SPIKE_HEIGHT : baseY,
      w: SPIKE_WIDTH,
      h: SPIKE_HEIGHT,
      orientation,
    });
  }
  return arr;
}

function step(x, w, h) {
  return { x, y: FLOOR_Y - h, w, h };
}

function gagPad(x, w, surfaceY = FLOOR_Y) {
  return { x, y: surfaceY - GAG_PAD_HEIGHT, w, h: GAG_PAD_HEIGHT, surfaceY };
}

function portal(x, regime, y = 260) {
  return { x, y, regime, h: 112, triggered: false };
}

function jumpOrb(x, y) {
  return { x, y, radius: 20, used: false, pulsePhase: (x % 7) * 0.9 };
}

function saturationOrb(x, y) {
  return { x, y, radius: 22, used: false, label: 'SHIELD' };
}

function valveGate(x, freq = 1.65, phase = 0, minGap = 92, maxGap = 240, centerY = 260) {
  return {
    x,
    w: 22,
    freq,
    phase,
    minGap,
    maxGap,
    centerY,
  };
}

export function createFullLevel() {
  const stages = [
    { index: 0, name: 'FAST FLOW', range: 'STAGE 1', startX: 0, endX: 2800 },
    { index: 1, name: 'STICKY MAZE', range: 'STAGE 2', startX: 2800, endX: 5600 },
    { index: 2, name: 'SHIELD RUN', range: 'STAGE 3', startX: 5600, endX: 8400 },
    { index: 3, name: 'GLIDE FINALE', range: 'STAGE 4', startX: 8400, endX: LEVEL_LENGTH },
  ];

  // Elevated muscle blocks & ECM fiber steps
  const platforms = [
    // === STAGE 0 (0–25%): MC3 Sprint — wide friendly blocks ===
    step(1060, 260, 42),
    step(1540, 290, 56),
    step(2080, 320, 44),

    // === STAGE 1 (25–50%): Extracellular Maze — taller vertical steps (Dy << Dx feel) ===
    step(3040, 175, 58),
    step(3300, 175, 108),
    step(3565, 195, 148),
    // Drop to floor crossing with Jump Orb over spikes
    step(4180, 250, 52),
    step(4520, 190, 102),
    step(4800, 210, 62),
    // Final sprint block leading into Stage 2
    step(5240, 220, 44),

    // === STAGE 2 (50–75%): DOG-IM4 Gauntlet — wide high-risk platforms ===
    step(6020, 360, 44),
    step(6820, 280, 68),
    step(7440, 290, 48),
  ];

  // Receptor-cup cellular uptake spikes (-k_u * c)
  const allSpikes = [
    // === STAGE 0 (0–25%): Sparse warm-up spikes ===
    ...spikes(660, FLOOR_Y, 1),
    ...spikes(910, FLOOR_Y, 1),
    ...spikes(1410, FLOOR_Y, 1),
    ...spikes(1910, FLOOR_Y, 2),
    ...spikes(2520, FLOOR_Y, 1),
    ...spikes(2680, FLOOR_Y, 1),

    // === STAGE 1 (25–50%): Tighter endocytosis clusters & gap hazards ===
    ...spikes(2930, FLOOR_Y, 2),
    ...spikes(3225, FLOOR_Y, 2),
    ...spikes(3485, FLOOR_Y, 2),
    // Jump-orb cluster gap!
    ...spikes(3830, FLOOR_Y, 5),
    ...spikes(4280, FLOOR_Y - 52, 1),
    ...spikes(4440, FLOOR_Y, 2),
    ...spikes(4720, FLOOR_Y, 2),
    // Second jump-orb spike pit
    ...spikes(5040, FLOOR_Y, 4),
    // Ceiling tension spikes (well above jump apexes)
    ...spikes(3590, CEILING_Y, 3, 'down'),
    ...spikes(4540, CEILING_Y, 2, 'down'),

    // === STAGE 2 (50–75%): Dense k_u spike beds (Saturation Orbs give immunity!) ===
    // First dense cluster covered by Saturation Orb #1 (x=5780)
    ...spikes(6090, FLOOR_Y - 44, 3),
    ...spikes(6230, FLOOR_Y - 44, 2),
    ...spikes(6410, FLOOR_Y, 4),
    ...spikes(6610, FLOOR_Y, 3),
    // Slow diffusion section breather & jump-orb hop
    ...spikes(7140, FLOOR_Y, 4),
    // Second dense cluster covered by Saturation Orb #2 (x=7390)
    ...spikes(7510, FLOOR_Y - 48, 3),
    ...spikes(7760, FLOOR_Y, 5),
    ...spikes(7980, FLOOR_Y, 4),
    // Ceiling uptake receptors for atmosphere
    ...spikes(6120, CEILING_Y, 4, 'down'),
    ...spikes(7540, CEILING_Y, 4, 'down'),
    ...spikes(7960, CEILING_Y, 3, 'down'),

    // === STAGE 3 (75–100%): Open 2D plane hazards (guide steering in Ship mode) ===
    // Gentle floor/ceiling marker teeth keeping player centered in open 2D lane
    ...spikes(8760, BYPASS_BOTTOM_Y, 3),
    ...spikes(9120, BYPASS_TOP_Y, 3, 'down'),
    ...spikes(9640, BYPASS_BOTTOM_Y, 4),
    ...spikes(10180, BYPASS_TOP_Y, 4, 'down'),
  ];

  // Sticky GAG Collagen Pads (pale mesh strips with '-' charges -> M_tissue drag)
  const gagPads = [
    // Stage 1 intro GAG pads (easy to hop across)
    gagPad(4195, 165, FLOOR_Y - 52),
    gagPad(4820, 170, FLOOR_Y - 62),
    // Stage 2 gauntlet sticky strips (noticeable drag on DOG-IM4!)
    gagPad(5640, 210, FLOOR_Y),
    gagPad(6835, 250, FLOOR_Y - 68),
    gagPad(7290, 130, FLOOR_Y),
    gagPad(8160, 190, FLOOR_Y),
  ];

  // Speed Portals (<, >, >>) switching u and Pe
  const portals = [
    // Stage 0 ramps from warm-up intro speed into full physiological advection after opening jumps
    portal(1480, 'normal', FLOOR_Y - 82),
    // Stage 1 brief turbo dash into final climb
    portal(4980, 'turbo', FLOOR_Y - 88),
    // Stage 2 alternating Pe = 10 diffusion-limited stretches & turbo bursts!
    portal(5600, 'slow', FLOOR_Y - 82),
    portal(6400, 'turbo', FLOOR_Y - 86),
    portal(6780, 'slow', FLOOR_Y - 88),
    portal(7380, 'turbo', FLOOR_Y - 86),
    // Stage 3 normalize for clean readable 2D Ship steering
    portal(8400, 'normal', 268),
  ];

  // Jump Orbs (pulsing cyan streamline rings suspended over spike pits)
  const jumpOrbs = [
    jumpOrb(3915, FLOOR_Y - 94),
    jumpOrb(5108, FLOOR_Y - 92),
    jumpOrb(7208, FLOOR_Y - 92),
  ];

  // High-Dose Saturation Shield Orbs (Km = 50 µg/cm^3, 4s spike immunity)
  const saturationOrbs = [
    saturationOrb(5880, FLOOR_Y - 58),
    saturationOrb(7410, FLOOR_Y - 76),
    // Bonus optional orb entering oblique finale for smooth recovery
    saturationOrb(8480, 268),
  ];

  // Collectible golden mRNA Energy Sparks (act as jump-arc guides & combo score boosters!)
  const cargoArc = (startX, peakY, count = 3, spacing = 46, dip = 22) => {
    const items = [];
    const mid = (count - 1) * 0.5;
    for (let i = 0; i < count; i += 1) {
      const norm = mid > 0 ? (i - mid) / mid : 0;
      items.push({
        x: startX + i * spacing,
        y: peakY + norm * norm * dip,
        radius: 11,
        collected: false,
        phase: (startX + i * 31) * 0.03,
      });
    }
    return items;
  };

  const cargoOrbs = [
    // Stage 0: welcoming jump arcs over early spikes and along platforms
    ...cargoArc(280, FLOOR_Y - 46, 3, 52, 0),
    ...cargoArc(630, FLOOR_Y - 96, 3, 46, 26),
    ...cargoArc(880, FLOOR_Y - 96, 3, 46, 26),
    ...cargoArc(1130, FLOOR_Y - 82, 3, 56, 0),
    ...cargoArc(1610, FLOOR_Y - 96, 3, 60, 0),
    ...cargoArc(1895, FLOOR_Y - 104, 3, 46, 24),
    ...cargoArc(2160, FLOOR_Y - 84, 3, 64, 0),
    ...cargoArc(2500, FLOOR_Y - 96, 3, 46, 22),

    // Stage 1: staircase rhythm & bounce-orb arcs
    ...cargoArc(3100, FLOOR_Y - 102, 2, 54, 0),
    ...cargoArc(3360, FLOOR_Y - 152, 2, 54, 0),
    ...cargoArc(3630, FLOOR_Y - 192, 3, 50, 0),
    ...cargoArc(4255, FLOOR_Y - 122, 3, 44, 20),
    ...cargoArc(4580, FLOOR_Y - 146, 2, 58, 0),
    ...cargoArc(4860, FLOOR_Y - 110, 2, 58, 0),
    ...cargoArc(5295, FLOOR_Y - 88, 3, 50, 0),

    // Stage 2: shield run & turbo stretches
    ...cargoArc(6110, FLOOR_Y - 98, 4, 54, 0),
    ...cargoArc(6440, FLOOR_Y - 76, 3, 56, 18),
    ...cargoArc(6900, FLOOR_Y - 114, 3, 54, 0),
    ...cargoArc(7530, FLOOR_Y - 102, 3, 56, 0),
    ...cargoArc(7800, FLOOR_Y - 84, 4, 54, 16),

    // Stage 3: Stage 4 2D Ship glide ribbons guiding through valve gates!
    ...cargoArc(8640, 260, 3, 58, 0),
    ...cargoArc(8930, 258, 3, 52, 0),
    ...cargoArc(9260, 232, 3, 56, 12),
    ...cargoArc(9480, 224, 3, 50, 0),
    ...cargoArc(9900, 262, 4, 56, 14),
    ...cargoArc(10330, 292, 3, 52, 0),
    ...cargoArc(10660, 268, 3, 56, 0),
  ];

  // Pumping Lymphatic Valve Gates (α_L(t))
  const valveGates = [
    // Stage 1 intro valve gates (generous opening rhythm)
    valveGate(4060, 1.45, 0.0, 96, 250, 290),
    valveGate(5490, 1.65, 1.1, 96, 245, 292),
    // Stage 2 gauntlet gate
    valveGate(7680, 1.85, 0.4, 98, 250, 290),
    // Stage 3 pumping gates in open 2D Ship/Wave plane!
    valveGate(8980, 1.55, 0.0, 128, 270, 258),
    valveGate(9520, 1.75, 1.8, 122, 260, 224),
    valveGate(10380, 1.6, 0.7, 122, 260, 294),
  ];

  // Reverse / Opposing-Flow Zones (brief headwind pushback)
  const reverseZones = [
    {
      startX: 9780,
      endX: 10240,
      label: 'HEADWIND',
    },
  ];

  // 2D Ship mode oblique flow angle zones (θ ramps 20° → 30° → 60°)
  const obliqueZones = [
    { startX: SHIP_MODE_START_X, endX: 9320, angleDeg: 20, label: 'θ = 20°' },
    { startX: 9320, endX: 10180, angleDeg: 30, label: 'θ = 30°' },
    { startX: 10180, endX: LEVEL_LENGTH, angleDeg: 60, label: 'θ = 60°' },
  ];

  // Staggered 3-Capillary Exit Array
  const goals = [
    { id: 'center', label: 'GOAL', x: 10940, y: 266 },
    { id: 'upper', label: 'SAVE', x: 11020, y: 152 },
    { id: 'lower', label: 'SAVE', x: 11020, y: 382 },
  ];

  // Clean player-friendly in-world cues
  const annotations = [
    { x: 120, y: CEILING_Y + 42, text: 'TAP OR HOLD TO JUMP' },
    { x: 2840, y: CEILING_Y + 42, text: 'STICKY PADS & BOUNCE ORBS' },
    { x: 3855, y: FLOOR_Y - 128, text: 'TAP IN MID-AIR' },
    { x: 5640, y: CEILING_Y + 42, text: 'GRAB THE BLUE SHIELD!' },
    { x: 8440, y: BYPASS_TOP_Y + 26, text: 'HOLD TO FLY UP · RELEASE TO DROP' },
    { x: 8560, y: BYPASS_BOTTOM_Y - 14, text: 'STAY INSIDE THE LANE' },
  ];

  return {
    name: 'JARVIS: LNP DASH',
    length: LEVEL_LENGTH,
    shipStartX: SHIP_MODE_START_X,
    stages,
    platforms,
    spikes: allSpikes,
    gagPads,
    portals,
    jumpOrbs,
    saturationOrbs,
    cargoOrbs,
    valveGates,
    reverseZones,
    obliqueZones,
    goals,
    annotations,
  };
}
