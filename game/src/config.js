// Lantern League: Momentum Derby — every balance and layout constant in one place.
// The pitch is drawn in a 1280x720 logical space; world coordinates are the
// same pixels, so input, physics and rendering never convert units.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 112,
  right: 1168,
  top: 96,
  bottom: 624,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get midX() { return (this.left + this.right) / 2; },
  get midY() { return (this.top + this.bottom) / 2; },
  goalHalf: 58, // half the goal mouth, in pixels
  goalDepth: 34,
  boxDepth: 148,
  boxHalf: 150,
  sixDepth: 56,
  sixHalf: 82,
  centreRadius: 78,
};

export const TEAMS = [
  {
    id: 0, name: 'Ember', short: 'EMB',
    kit: '#e63b2e', kitDark: '#a51f16', trim: '#ffd166', shorts: '#2b1a12',
    keeper: '#f7c948', keeperDark: '#c78f12',
  },
  {
    id: 1, name: 'Tide', short: 'TID',
    kit: '#1f7ae0', kitDark: '#12549e', trim: '#bfe9ff', shorts: '#0e2438',
    keeper: '#9b5de5', keeperDark: '#6d34b8',
  },
];

// Six-a-side: keeper, two defenders, two midfielders, one striker.
// homeX/homeY are fractions of the pitch from the team's own goal line.
export const FORMATION = [
  { role: 'GK', homeX: 0.035, homeY: 0.50, speed: 205, number: 1 },
  { role: 'DF', homeX: 0.20, homeY: 0.30, speed: 218, number: 4 },
  { role: 'DF', homeX: 0.20, homeY: 0.70, speed: 218, number: 5 },
  { role: 'MF', homeX: 0.42, homeY: 0.34, speed: 232, number: 8 },
  { role: 'MF', homeX: 0.42, homeY: 0.66, speed: 232, number: 10 },
  { role: 'FW', homeX: 0.62, homeY: 0.50, speed: 246, number: 9 },
];

export const MATCH = {
  durations: [60, 120, 180], // real seconds for a full 90-minute match
  defaultDuration: 120,
  step: 1 / 60,
  goalCelebration: 2.6, // seconds the GOAL banner and confetti run
  restartFreeze: 0.9, // seconds players reset after a goal / half time
};

export const BALL = {
  radius: 8,
  friction: 0.62, // velocity kept per second while rolling free
  dribbleAhead: 20, // how far in front of the carrier the ball sits
  controlRadius: 24, // a free ball this close to a player can be taken
  passSpeed: 470,
  shotSpeedMin: 560,
  shotSpeedMax: 980,
  lanternSpeed: 1180,
  postRadius: 5,
};

export const PLAYER = {
  radius: 13,
  accel: 1500,
  sprintBoost: 1.36,
  carrierDrag: 0.84, // dribbling is slower than running free
  tackleRange: 46,
  tackleCooldown: 1.1,
  staminaDrain: 0.16, // per second of sprinting
  staminaRegen: 0.1,
};

export const MOMENTUM = {
  max: 5, // completed Ember passes to fill the meter
  decayAfter: 4, // seconds without the ball before the chain starts to fade
  decayEvery: 1.6, // seconds per pip lost while Tide holds the ball
};

export const AI = {
  thinkEvery: 0.22, // seconds between decisions, staggered per player
  pressDistance: 250, // how far a defender will chase the carrier
  shootRange: 262,
  keeperReach: 60, // how far a diving keeper can stretch to a shot
  keeperReaction: 0.16, // seconds before the keeper reads a shot
};
