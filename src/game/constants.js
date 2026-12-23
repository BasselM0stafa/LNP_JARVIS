/**
 * Core constants, physics tuning, mass-balance parameters, and palette
 * for Jarvis: LNP Dash.
 */

export const WORLD_HEIGHT = 540;
export const CEILING_Y = 72;
export const FLOOR_Y = 448;

// Open 2D Ship/Wave plane edges (exiting triggers Vessel Bypass M_bypass)
export const BYPASS_TOP_Y = 58;
export const BYPASS_BOTTOM_Y = 482;

// Base player dimensions ("Jarvis" — mRNA-LNP cube)
export const BASE_PLAYER_SIZE = 34;
export const PLAYER_START_X = 0;

// Full 4-stage course length (px)
export const LEVEL_LENGTH = 11200;
export const STAGE_BOUNDARIES = [0, 2800, 5600, 8400, LEVEL_LENGTH];
export const SHIP_MODE_START_X = 8400; // 75%

// Fixed-timestep simulation settings
export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.05;

// Minimum visible world width so portrait mobile screens still get full reaction lookahead
export const MIN_VIEW_WIDTH = 660;

// Syringe initial pressure spike: u(t) = u_base + u_inj * exp(-t / tau)
export const U_BASE = 265; // px/s gentle warm-up opening speed
export const U_INJ = 85; // px/s smooth syringe launch surge (was 230)
export const TAU = 0.72; // s decay constant

// Interstitial speed portal regimes (maps game speed -> real biotransport metrics)
export const FLOW_REGIMES = {
  intro: {
    id: 'intro',
    chevron: '>',
    label: 'WARM-UP',
    physU: 0.9,
    pe: 15000,
    gameSpeed: 265,
    color: '#67e8f9',
    glow: 'rgba(103, 232, 249, 0.35)',
  },
  slow: {
    id: 'slow',
    chevron: '<',
    label: 'DIFFUSION',
    physU: 0.002, // µm/s
    pe: 10,
    gameSpeed: 225, // px/s playable slow stretch
    color: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.35)',
  },
  normal: {
    id: 'normal',
    chevron: '>',
    label: 'PHYSIOLOGIC',
    physU: 1.2, // µm/s
    pe: 20000,
    gameSpeed: 325,
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.38)',
  },
  turbo: {
    id: 'turbo',
    chevron: '>>',
    label: 'TURBO SURGE',
    physU: 2.0, // µm/s
    pe: 33333,
    gameSpeed: 435,
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.45)',
  },
};

// Cube vertical jump physics (apex ~106px, air time ~0.628s)
export const GRAVITY = 2150;
export const JUMP_VELOCITY = -675;
export const ORB_JUMP_VELOCITY = -690;
export const ROTATION_SPEED = (Math.PI * 2) / 0.628;

// 2D Ship/Wave steering physics (75-100%)
export const SHIP_UP_ACCEL = -1520;
export const SHIP_DOWN_ACCEL = 1180;
export const SHIP_MAX_VY = 360;
export const SHIP_DAMPING = 0.985;
export const OBLIQUE_DRIFT_GAIN = 2.0; // px/s per degree of oblique angle sin(θ)

// Forgiving input feel
export const COYOTE_TIME = 0.095;
export const JUMP_BUFFER_TIME = 0.13;
export const ORB_TRIGGER_BUFFER = 0.14;

// Hazard & orb dimensions
export const SPIKE_WIDTH = 34;
export const SPIKE_HEIGHT = 34;
export const SPIKE_HITBOX_INSET_X = 9;
export const SPIKE_HITBOX_INSET_TOP = 8;
export const STEP_LAND_TOLERANCE = 12;

export const JUMP_ORB_RADIUS = 20;
export const SHIELD_ORB_RADIUS = 22;
export const SHIELD_DURATION = 4.0; // s Michaelis-Menten saturation immunity (Km = 50 µg/cm^3)
export const KM_SATURATION = 50; // µg/cm^3

// GAG retention depot mechanic
export const GAG_PAD_HEIGHT = 8;

// End goal staggered 3-capillary lymphatic array
export const GOAL_RADIUS = 42;
export const GOAL_CAPTURE_RADIUS = 56;

// Timing transitions
export const DEATH_FREEZE_DURATION = 0.65;
export const WIN_TRANSITION_DURATION = 0.85;

// Color palette (scientific dark high-contrast; no red-cross symbols)
export const COLORS = {
  bgTop: '#040811',
  bgBottom: '#0a1426',
  gridMinor: 'rgba(56, 189, 248, 0.042)',
  gridMajor: 'rgba(56, 189, 248, 0.088)',
  collagenFiber: 'rgba(148, 163, 184, 0.11)',
  streamlineBase: '#38bdf8',
  streamlineBright: '#67e8f9',
  goldStreamline: '#eab308',
  goldMuted: '#ca8a04',
  tissueFill: '#0b1526',
  tissueFillDeep: '#070e1b',
  tissueStriation: 'rgba(148, 163, 184, 0.14)',
  wireframe: 'rgba(226, 232, 240, 0.72)',
  wireframeBright: 'rgba(248, 250, 252, 0.95)',
  wireframeSubtle: 'rgba(203, 213, 225, 0.28)',
  spikeFill: 'rgba(239, 68, 68, 0.28)',
  spikeEdge: '#ff5722',
  spikeTip: '#ffedd5',
  gagFill: 'rgba(203, 213, 225, 0.2)',
  gagEdge: 'rgba(226, 232, 240, 0.58)',
  lymphOuter: '#1d4ed8',
  lymphInner: '#3b82f6',
  lymphCore: '#0b1e4a',
  reverseTint: 'rgba(220, 38, 38, 0.13)',
  massTissue: '#94a3b8',
  massCleared: '#f97316',
  massLymph: '#3b82f6',
  massBypass: '#ca8a04',
};
