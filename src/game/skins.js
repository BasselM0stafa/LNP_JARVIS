/**
 * Selectable LNP formulation skins & PEG/size micro-perks.
 * Values reflect the biotransport study metrics displayed in the live HUD.
 */

import { BASE_PLAYER_SIZE } from './constants.js';

export const FORMULATION_SKINS = {
  mc3: {
    id: 'mc3',
    name: 'MC3',
    subtitle: 'Balanced · Smooth',
    badge: 'EASY',
    chargeSymbol: '',
    kappaTransit: 0.0083,
    // GAG collagen pad interaction
    gagSpeedMultiplier: 0.72,
    gagJumpMultiplier: 0.9,
    depotFillRate: 0.36, // fills slowly; easy to hop free
    depotDrainRate: 1.05,
    spikeMarginBonus: 0, // standard forgiving margin
    // Visual styling
    coreColor: '#22d3ee',
    borderColor: '#f8fafc',
    fillColor: 'rgba(8, 28, 48, 0.86)',
    innerColor: 'rgba(103, 232, 249, 0.5)',
    mrnaColor: '#a5f3fc',
    glowColor: 'rgba(34, 211, 238, 0.38)',
    trailColor: '34, 211, 238',
    trailBrightColor: '103, 232, 249',
    jagged: false,
  },
  dogim4: {
    id: 'dogim4',
    name: 'DOG-IM4',
    subtitle: 'Extra Sticky · Tight Timing',
    badge: 'HARD',
    chargeSymbol: '+',
    kappaTransit: 1.0,
    // Stronger stickiness on GAG pads & tighter spike margin
    gagSpeedMultiplier: 0.44,
    gagJumpMultiplier: 0.8,
    depotFillRate: 0.82,
    depotDrainRate: 0.72,
    spikeMarginBonus: -3, // tighter hitbox margin (harder!)
    // Visual styling
    coreColor: '#fb923c',
    borderColor: '#ffedd5',
    fillColor: 'rgba(52, 16, 8, 0.88)',
    innerColor: 'rgba(255, 87, 34, 0.6)',
    mrnaColor: '#fed7aa',
    glowColor: 'rgba(255, 87, 34, 0.42)',
    trailColor: '251, 146, 60',
    trailBrightColor: '254, 215, 170',
    jagged: true,
  },
};

export const PEG_OPTIONS = {
  peg40: {
    id: 'peg40',
    name: 'Small',
    shortName: 'Small',
    wallTransport: 7.9,
    sizeScale: 0.84,
    playerSize: Math.round(BASE_PLAYER_SIZE * 0.84),
    ringMagnetRadius: 118,
    ringMagnetStrength: 185,
    denseCorona: true,
    note: 'Smaller hitbox & gentle pull into finish rings',
  },
  peg100: {
    id: 'peg100',
    name: 'Standard',
    shortName: 'Standard',
    wallTransport: 4.1,
    sizeScale: 1.0,
    playerSize: BASE_PLAYER_SIZE,
    ringMagnetRadius: 0,
    ringMagnetStrength: 0,
    denseCorona: false,
    note: 'Classic cube size',
  },
};

export function getSkinConfig(skinId) {
  return FORMULATION_SKINS[skinId] || FORMULATION_SKINS.mc3;
}

export function getPegConfig(pegId) {
  return PEG_OPTIONS[pegId] || PEG_OPTIONS.peg100;
}
