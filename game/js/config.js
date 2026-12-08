// Pitch geometry, team rosters, kits, and simulation tuning for SOLARIS FIVE.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const PITCH = {
  left: 142,
  right: 1138,
  top: 82,
  bottom: 564,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get centerX() { return (this.left + this.right) * 0.5; },
  get centerY() { return (this.top + this.bottom) * 0.5; },
  stripeCount: 12,
  centerCircleRadius: 66,
  penaltyAreaWidth: 138,
  penaltyAreaHeight: 254,
  goalAreaWidth: 52,
  goalAreaHeight: 148,
  penaltySpotOffset: 96,
  cornerRadius: 16,
};

export const GOAL = {
  width: 122,        // Opening height on the pitch (y-axis)
  depth: 42,         // Net depth behind goal line (x-axis)
  crossbarHeight: 46, // 3D crossbar height (z-axis)
  postRadius: 4.5,
  get top() { return PITCH.centerY - this.width * 0.5; },
  get bottom() { return PITCH.centerY + this.width * 0.5; },
};

export const MATCH_CONFIG = {
  halfDurationSec: 60,        // 60 real seconds per half = 45 match minutes
  halftimePauseSec: 2.8,
  goalCelebrationSec: 2.9,
  kickoffFreezeSec: 0.9,
  fixedDt: 1 / 60,
};

export const PHYSICS = {
  ballRadius: 8.5,
  gravity: 660,
  groundFriction: 0.985,
  airDrag: 0.996,
  bounceRestitution: 0.58,
  postRestitution: 0.74,
  netDamping: 0.34,
  magnusFactor: 0.56,
  maxBallSpeed: 860,
  dribbleDistance: 17.5,
  passSpeedMin: 380,
  passSpeedMax: 540,
  throughBallSpeed: 505,
  shotSpeedMin: 485,
  shotSpeedMax: 800,
  shotLoftMin: 85,
  shotLoftMax: 198,
};

export const PLAYER_TUNING = {
  radius: 13.5,
  baseSpeed: 192,
  sprintSpeed: 270,
  gkSpeed: 200,
  gkDiveSpeed: 330,
  accel: 12.5,
  staminaDrainPerSec: 32,
  staminaRecoverIdle: 25,
  staminaRecoverWalk: 15,
  minSprintStamina: 8,
  tackleRange: 25,
  tackleCooldown: 0.62,
  stealCooldown: 0.44,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'SOLARIS FC',
    code: 'SOL',
    attackDir: 1, // Attacks left -> right
    kit: {
      jersey: '#f59e0b',
      jerseyAccent: '#fde68a',
      shorts: '#0f172a',
      socks: '#f59e0b',
      number: '#0f172a',
      gkJersey: '#e11d48',
      gkAccent: '#fda4af',
      gkShorts: '#0f172a',
      gkNumber: '#ffffff',
    },
    roster: [
      { num: 1, name: 'M. ORLOV', role: 'GK', anchorX: 0.055, anchorY: 0.50 },
      { num: 4, name: 'D. REYES', role: 'SWEEPER', anchorX: 0.25, anchorY: 0.50 },
      { num: 7, name: 'L. SATO', role: 'L-WING', anchorX: 0.44, anchorY: 0.22 },
      { num: 10, name: 'A. MENDI', role: 'R-WING', anchorX: 0.44, anchorY: 0.78 },
      { num: 9, name: 'V. KOVA', role: 'STRIKER', anchorX: 0.60, anchorY: 0.50 },
    ],
  },
  away: {
    id: 'away',
    name: 'COBALT ATHLETIC',
    code: 'COB',
    attackDir: -1, // Attacks right -> left
    kit: {
      jersey: '#0284c7',
      jerseyAccent: '#fb7185',
      shorts: '#f8fafc',
      socks: '#0284c7',
      number: '#ffffff',
      gkJersey: '#c026d3',
      gkAccent: '#f5d0fe',
      gkShorts: '#0f172a',
      gkNumber: '#ffffff',
    },
    roster: [
      { num: 1, name: 'T. LIND', role: 'GK', anchorX: 0.945, anchorY: 0.50 },
      { num: 5, name: 'K. OSEI', role: 'SWEEPER', anchorX: 0.75, anchorY: 0.50 },
      { num: 11, name: 'N. VALE', role: 'L-WING', anchorX: 0.56, anchorY: 0.22 },
      { num: 8, name: 'R. COSTA', role: 'R-WING', anchorX: 0.56, anchorY: 0.78 },
      { num: 19, name: 'J. DAHL', role: 'STRIKER', anchorX: 0.40, anchorY: 0.50 },
    ],
  },
};

export function createTeamPlayers(teamKey) {
  const team = TEAMS[teamKey];
  return team.roster.map((spec, idx) => {
    const x = PITCH.left + spec.anchorX * PITCH.width;
    const y = PITCH.top + spec.anchorY * PITCH.height;
    return {
      id: `${teamKey}-${idx}`,
      team: teamKey,
      index: idx,
      num: spec.num,
      name: spec.name,
      role: spec.role,
      isGK: spec.role === 'GK',
      anchorX: spec.anchorX,
      anchorY: spec.anchorY,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: team.attackDir > 0 ? 0 : Math.PI,
      stamina: 100,
      stridePhase: idx * 1.1,
      kickAnim: 0,
      tackleCooldown: 0,
      stealImmunity: 0,
      diveTimer: 0,
      diveDirY: 0,
      aiDecisionTimer: 0.2 + idx * 0.08,
    };
  });
}
