// Tuning constants for Vesper Park: pitch geometry in metres, kits, physics and match timing.
// Everything in the game measures the world in metres; the renderer scales to pixels.

export const PITCH = {
  length: 105,
  width: 68,
  goalWidth: 7.32,      // the mouth, between the posts
  goalHeight: 2.44,     // crossbar, for a shot to count it must be under it
  goalDepth: 2.6,       // how far the net sits behind the line
  boxDepth: 16.5,       // penalty area, from the goal line
  boxWidth: 40.32,
  sixDepth: 5.5,        // goal area
  sixWidth: 18.32,
  circleRadius: 9.15,
  penaltySpot: 11,
  cornerRadius: 1,
  stripeWidth: 5.25,    // mown bands: 10 across the length
};

export const KITS = {
  home: {
    id: 'home',
    club: 'VESPER FC',
    abbr: 'VES',
    shirt: '#2ee6cf',
    shirtDark: '#0c7f7c',
    shorts: '#0e2a46',
    trim: '#f2fffd',
    number: '#052a30',
    glow: 'rgba(46,230,207,0.55)',
  },
  away: {
    id: 'away',
    club: 'EMBER ATH',
    abbr: 'EMB',
    shirt: '#ff5f4a',
    shirtDark: '#8a1f24',
    shorts: '#2a0f18',
    trim: '#ffe7de',
    number: '#2a0806',
    glow: 'rgba(255,95,74,0.5)',
  },
};

export const PHYS = {
  gravity: 14,              // for lofted shots
  ballRadius: 0.34,
  groundDamping: 0.55,      // v *= groundDamping^dt, a rolling ball
  airDamping: 0.93,
  bounce: 0.52,
  controlSpeed: 16,         // a ball faster than this cannot be trapped, only deflected
  controlRadius: 2.5,
  contactRadius: 1.25,
  playerRadius: 0.82,
  tackleRange: 2.1,
  tackleTime: 0.34,
  tackleChance: 0.62,
  stunTime: 0.28,
};

export const MOVE = {
  sprintTop: 8.4,
  jogTop: 5.5,
  accel: 26,                // m/s^2, instant-feeling response
  turnDrag: 6,
  keeperTop: 6.6,
  staminaDrain: 0.30,       // per second at full sprint
  staminaRegen: 0.16,
  sprintFloor: 0.08,        // below this stamina you cannot sprint
};

export const MATCH = {
  realSeconds: 150,        // one 90-minute match takes 2.5 real minutes
  halfMinutes: 45,
  kickoffFreeze: 1.1,
  restartFreeze: 0.9,
  goalCelebration: 4.6,    // long enough that a capture cannot miss the banner
  halftimePause: 3.4,
  squadSize: 8,
};

export const SCENE = {
  // Formation slots in normalised pitch space for the side attacking +x (home).
  // [x along length, y across width]; away mirrors x.
  formation: [
    { role: 'GK', x: 0.035, y: 0.5 },
    { role: 'LB', x: 0.21, y: 0.20 },
    { role: 'CB', x: 0.18, y: 0.50 },
    { role: 'RB', x: 0.21, y: 0.80 },
    { role: 'LM', x: 0.45, y: 0.18 },
    { role: 'CM', x: 0.40, y: 0.50 },
    { role: 'RM', x: 0.45, y: 0.82 },
    { role: 'ST', x: 0.64, y: 0.44 },
  ],
};

// Convert a normalised slot to a world position for a team.
export function slotWorld(slot, teamId) {
  const x = slot.x * PITCH.length;
  const y = slot.y * PITCH.width;
  return teamId === 'home' ? { x, y } : { x: PITCH.length - x, y: PITCH.width - y };
}

// The x a team attacks toward.
export function attackDir(teamId) {
  return teamId === 'home' ? 1 : -1;
}

// The world point of the goal a team defends (its own goal line centre).
export function ownGoal(teamId) {
  return teamId === 'home' ? { x: 0, y: PITCH.width / 2 } : { x: PITCH.length, y: PITCH.width / 2 };
}

export function targetGoal(teamId) {
  return teamId === 'home' ? { x: PITCH.length, y: PITCH.width / 2 } : { x: 0, y: PITCH.width / 2 };
}
