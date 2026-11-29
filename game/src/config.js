// Ember Clash: shared constants, fighter definitions and move data.
// One file, one job: every number the fighters, the match and the renderer agree on.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const GROUND_Y = 600;
export const GRAVITY = 2400;
export const ARENA_LEFT = 60;
export const ARENA_RIGHT = 1220;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_HP = 100;
export const MAX_METER = 100;
export const START_METER = 50;
export const SPECIAL_COST = 50;
export const INTRO_SECONDS = 1.4;
export const ROUND_END_SECONDS = 2.4;
export const COMBO_WINDOW = 1.2;

// A move: damage, reach from the fighter's front edge, frame timings in 1/60 s steps,
// how long the victim is stuck, and how far they are shoved.
export const MOVES = {
  jab: { damage: 5, range: 58, startup: 4, active: 3, recovery: 9, hitstun: 14, blockstun: 8, knockback: 90, hitstop: 3, meterGain: 7 },
  kick: { damage: 9, range: 84, startup: 8, active: 4, recovery: 15, hitstun: 20, blockstun: 12, knockback: 190, hitstop: 5, meterGain: 9 },
};

// Each fighter's special is its own move: Ember throws a Flame Bolt, Boulder stomps a Quake Wave.
export const SPECIALS = {
  ember: { damage: 10, range: 70, startup: 12, active: 4, recovery: 20, hitstun: 22, blockstun: 14, knockback: 220, hitstop: 6, meterGain: 4, kind: 'bolt' },
  boulder: { damage: 15, range: 78, startup: 16, active: 5, recovery: 26, hitstun: 26, blockstun: 16, knockback: 320, hitstop: 7, meterGain: 4, kind: 'quake' },
};

export const PROJECTILES = {
  bolt: { speed: 620, width: 46, height: 26, damage: 10, hitstun: 22, blockstun: 14, knockback: 200 },
  quake: { speed: 420, width: 70, height: 34, damage: 15, hitstun: 26, blockstun: 16, knockback: 300 },
};

// Two original fighters. Ember is quick and light; Boulder is slow and heavy.
export const FIGHTERS = [
  {
    id: 'ember',
    name: 'EMBER',
    title: 'Fox Spirit of the Flame',
    width: 58,
    height: 148,
    speed: 350,
    jumpSpeed: 820,
    jabDamage: 5,
    kickDamage: 9,
    colors: { main: '#e8491d', dark: '#8f1d0b', light: '#ffb347', accent: '#ffd23e', skin: '#f2a65a' },
  },
  {
    id: 'boulder',
    name: 'BOULDER',
    title: 'Stone Guardian of the Deep',
    width: 82,
    height: 168,
    speed: 235,
    jumpSpeed: 720,
    jabDamage: 7,
    kickDamage: 12,
    colors: { main: '#4f7fa8', dark: '#2c4a63', light: '#9cc3de', accent: '#7fe0c3', skin: '#8fa3b0' },
  },
];
