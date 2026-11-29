// Ember Clash: one fighter. Movement, jumping, blocking, the attack state machine,
// hitstun and knockback live here; the match decides when a hit actually lands.
import { ARENA_LEFT, ARENA_RIGHT, GRAVITY, GROUND_Y, MAX_HP, MOVES, SPECIALS, START_METER } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_BLOCK = 'block';
export const STATE_JAB = 'jab';
export const STATE_KICK = 'kick';
export const STATE_SPECIAL = 'special';
export const STATE_HIT = 'hit';
export const STATE_BLOCKSTUN = 'blockstun';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

const ATTACK_STATE = { jab: STATE_JAB, kick: STATE_KICK, special: STATE_SPECIAL };

/** A fresh fighter standing on its start mark, facing the middle. */
export function createFighter(def, side, startX) {
  return {
    def,
    side,
    x: startX,
    y: GROUND_Y - def.height,
    vx: 0,
    vy: 0,
    facing: side === 0 ? 1 : -1,
    hp: MAX_HP,
    meter: START_METER,
    wins: 0,
    state: STATE_IDLE,
    stateTime: 0,
    attack: null,
    attackHasHit: false,
    onGround: true,
    walkCycle: 0,
    combo: 0,
    comboTimer: 0,
  };
}

/** Put a fighter back on its start mark for a new round, keeping its round wins. */
export function resetFighter(fighter, startX) {
  fighter.x = startX;
  fighter.y = GROUND_Y - fighter.def.height;
  fighter.vx = 0;
  fighter.vy = 0;
  fighter.facing = fighter.side === 0 ? 1 : -1;
  fighter.hp = MAX_HP;
  fighter.meter = START_METER;
  fighter.state = STATE_IDLE;
  fighter.stateTime = 0;
  fighter.attack = null;
  fighter.attackHasHit = false;
  fighter.onGround = true;
  fighter.combo = 0;
  fighter.comboTimer = 0;
}

/** The move table for an attack kind on this fighter (specials differ per fighter). */
export function moveData(fighter, kind) {
  if (kind === 'special') return SPECIALS[fighter.def.id];
  return MOVES[kind];
}

/** True while the fighter is locked in an attack, a stun or a KO and cannot act. */
export function isBusy(fighter) {
  return fighter.state === STATE_JAB || fighter.state === STATE_KICK || fighter.state === STATE_SPECIAL
    || fighter.state === STATE_HIT || fighter.state === STATE_BLOCKSTUN || fighter.state === STATE_KO;
}

/** The fighter's front edge in world space (where a hitbox starts). */
export function frontEdge(fighter) {
  return fighter.facing === 1 ? fighter.x + fighter.def.width : fighter.x;
}

/** The attack hitbox while the swing is in its active frames, else null. */
export function attackHitbox(fighter) {
  if (!fighter.attack) return null;
  const move = moveData(fighter, fighter.attack.kind);
  const t = fighter.stateTime * 60;
  if (t < move.startup || t >= move.startup + move.active) return null;
  const reach = move.range;
  const width = reach;
  const x = fighter.facing === 1 ? fighter.x + fighter.def.width : fighter.x - width;
  const y = fighter.y + fighter.def.height * 0.28;
  const height = fighter.def.height * 0.5;
  return { x, y, width, height };
}

/** Start an attack if the fighter can act and, for specials, can afford it. */
export function tryAttack(fighter, kind) {
  if (isBusy(fighter) || !fighter.onGround) return false;
  if (kind === 'special' && fighter.meter < 50) return false;
  if (kind === 'special') fighter.meter -= 50;
  fighter.state = ATTACK_STATE[kind];
  fighter.stateTime = 0;
  fighter.attack = { kind, hasHit: false };
  fighter.vx = 0;
  return true;
}

/** Push the fighter into hitstun (or blockstun when blocking) with knockback. */
export function takeHit(fighter, move, blocked, direction) {
  fighter.lastMove = move;
  if (blocked) {
    fighter.hp = Math.max(1, fighter.hp - 1);
    fighter.state = STATE_BLOCKSTUN;
    fighter.stateTime = 0;
    fighter.vx = direction * move.knockback * 0.25;
  } else {
    fighter.hp = Math.max(0, fighter.hp - move.damage);
    fighter.state = fighter.hp <= 0 ? STATE_KO : STATE_HIT;
    fighter.stateTime = 0;
    fighter.vx = direction * move.knockback;
  }
  fighter.attack = null;
  fighter.combo = 0;
  fighter.comboTimer = 0;
}

/** Advance one fighter one fixed step from its held and just-pressed inputs. */
export function updateFighter(fighter, foe, input, dt) {
  fighter.stateTime += dt;
  const frames = fighter.stateTime * 60;

  // Face the foe whenever free to turn.
  if (!isBusy(fighter) && fighter.state !== STATE_KO && fighter.state !== STATE_WIN) {
    fighter.facing = foe.x + foe.def.width / 2 > fighter.x + fighter.def.width / 2 ? 1 : -1;
  }

  // Attacks and stuns run their timers, then release the fighter.
  if (fighter.state === STATE_JAB || fighter.state === STATE_KICK || fighter.state === STATE_SPECIAL) {
    const move = moveData(fighter, fighter.attack.kind);
    const total = move.startup + move.active + move.recovery;
    if (frames >= total) {
      fighter.state = STATE_IDLE;
      fighter.stateTime = 0;
      fighter.attack = null;
    }
    fighter.vx = 0;
  } else if (fighter.state === STATE_HIT) {
    const move = fighter.lastMove;
    if (!move || frames >= move.hitstun) {
      fighter.state = STATE_IDLE;
      fighter.stateTime = 0;
    }
  } else if (fighter.state === STATE_BLOCKSTUN) {
    const move = fighter.lastMove;
    if (!move || frames >= move.blockstun) {
      fighter.state = STATE_IDLE;
      fighter.stateTime = 0;
    }
  }

  // Free fighters walk, jump, block or start attacks.
  if (!isBusy(fighter) && fighter.state !== STATE_KO && fighter.state !== STATE_WIN) {
    if (input.block && fighter.onGround) {
      fighter.state = STATE_BLOCK;
      fighter.vx = 0;
    } else if (input.jumpPressed && fighter.onGround) {
      fighter.vy = -fighter.def.jumpSpeed;
      fighter.onGround = false;
      fighter.state = STATE_JUMP;
      fighter.stateTime = 0;
    } else if (input.jabPressed) {
      tryAttack(fighter, 'jab');
    } else if (input.kickPressed) {
      tryAttack(fighter, 'kick');
    } else if (input.specialPressed) {
      tryAttack(fighter, 'special');
    } else if (fighter.onGround) {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        fighter.state = STATE_WALK;
        fighter.vx = dir * fighter.def.speed;
        fighter.walkCycle += dt * 11;
      } else {
        fighter.state = STATE_IDLE;
        fighter.vx = 0;
      }
    } else {
      fighter.state = STATE_JUMP;
    }
  }

  // Air control: a jumping fighter still drifts with the stick.
  if (!fighter.onGround && !isBusy(fighter)) {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    fighter.vx = dir * fighter.def.speed * 0.85;
  }

  // Gravity, ground and arena walls.
  fighter.vy += GRAVITY * dt;
  fighter.x += fighter.vx * dt;
  fighter.y += fighter.vy * dt;
  if (fighter.y + fighter.def.height >= GROUND_Y) {
    fighter.y = GROUND_Y - fighter.def.height;
    fighter.vy = 0;
    if (!fighter.onGround) {
      fighter.onGround = true;
      if (fighter.state === STATE_JUMP) {
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
      }
    }
  }
  if (fighter.x < ARENA_LEFT) fighter.x = ARENA_LEFT;
  if (fighter.x + fighter.def.width > ARENA_RIGHT) fighter.x = ARENA_RIGHT - fighter.def.width;

  // Friction bleeds knockback away on the ground.
  if (fighter.onGround && (fighter.state === STATE_HIT || fighter.state === STATE_BLOCKSTUN)) {
    fighter.vx *= 0.86;
    if (Math.abs(fighter.vx) < 8) fighter.vx = 0;
  }

  // Combo counters fade when the window lapses.
  if (fighter.comboTimer > 0) {
    fighter.comboTimer -= dt;
    if (fighter.comboTimer <= 0) fighter.combo = 0;
  }
}
