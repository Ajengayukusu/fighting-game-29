// Ember Clash: the match. Rounds, the timer, hit resolution, projectiles, particles,
// hitstop, combos and the KO / winner flow. No drawing and no DOM in this file.
import {
  ARENA_LEFT, ARENA_RIGHT, COMBO_WINDOW, FIGHTERS, GROUND_Y, INTRO_SECONDS, MAX_HP,
  PROJECTILES, ROUNDS_TO_WIN, ROUND_END_SECONDS, ROUND_TIME, STEP,
} from './config.js';
import {
  attackHitbox, createFighter, isBusy, moveData, resetFighter, STATE_KO, STATE_WIN,
  takeHit, updateFighter,
} from './fighter.js';

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

const START_X = [300, 900];

/** A fresh match: round 1, full health, fighters on their marks. */
export function createMatch() {
  const fighters = [
    createFighter(FIGHTERS[0], 0, START_X[0]),
    createFighter(FIGHTERS[1], 1, START_X[1]),
  ];
  return {
    fighters,
    projectiles: [],
    particles: [],
    floaters: [],
    phase: PHASE_INTRO,
    phaseTime: 0,
    round: 1,
    timer: ROUND_TIME,
    winner: null,
    roundWinner: null,
    roundEndReason: '',
    hitstop: 0,
    shake: 0,
    announcement: 'ROUND 1',
    announcementTime: 0,
  };
}

/** Start a new round (or the first): reset the fighters, restart the timer. */
export function startRound(match) {
  resetFighter(match.fighters[0], START_X[0]);
  resetFighter(match.fighters[1], START_X[1]);
  match.projectiles = [];
  match.timer = ROUND_TIME;
  match.phase = PHASE_INTRO;
  match.phaseTime = 0;
  match.roundWinner = null;
  match.roundEndReason = '';
  match.hitstop = 0;
  match.announcement = `ROUND ${match.round}`;
  match.announcementTime = INTRO_SECONDS;
}

function overlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function spawnSparks(match, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    match.particles.push({
      kind: 'spark', x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 60,
      life: 0.35 + Math.random() * 0.25, maxLife: 0.6, size: 2 + Math.random() * 3, color,
    });
  }
}

function spawnDust(match, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    match.particles.push({
      kind: 'dust', x: x + (Math.random() - 0.5) * 40, y: y - Math.random() * 6,
      vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 50,
      life: 0.4 + Math.random() * 0.3, maxLife: 0.7, size: 3 + Math.random() * 4, color: '#c9a37e',
    });
  }
}

function spawnEmber(match, x, y) {
  match.particles.push({
    kind: 'ember', x, y: y - 10, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 60,
    life: 0.8 + Math.random() * 0.8, maxLife: 1.6, size: 2 + Math.random() * 2.5, color: '#ff9a3c',
  });
}

/** Resolve one attacker's swing against the other fighter. Returns 'hit' | 'block' | null.
 * Specials deal their damage through the projectile they spawn, never through the swing. */
function resolveAttack(match, attacker, defender, sound) {
  const box = attackHitbox(attacker);
  if (!box || attacker.attack.hasHit || attacker.attack.kind === 'special') return null;
  const body = { x: defender.x, y: defender.y, width: defender.def.width, height: defender.def.height };
  if (!overlap(box, body)) return null;
  attacker.attack.hasHit = true;
  const move = moveData(attacker, attacker.attack.kind);
  const blocked = defender.state === 'block' && defender.onGround
    && ((defender.facing === 1 && attacker.x > defender.x) || (defender.facing === -1 && attacker.x < defender.x));
  const direction = attacker.facing;
  takeHit(defender, move, blocked, direction);
  if (blocked) {
    defender.meter = Math.min(100, defender.meter + 3);
    match.hitstop = Math.max(match.hitstop, 2);
    match.shake = Math.max(match.shake, 3);
    spawnSparks(match, box.x + (direction === 1 ? box.width : 0), box.y + box.height / 2, '#bfe9ff', 8, 220);
    sound.block();
    return 'block';
  }
  attacker.meter = Math.min(100, attacker.meter + move.meterGain);
  defender.meter = Math.min(100, defender.meter + 5);
  match.hitstop = Math.max(match.hitstop, move.hitstop);
  match.shake = Math.max(match.shake, move.damage >= 9 ? 7 : 4);
  const hitX = box.x + (direction === 1 ? box.width : 0);
  const hitY = box.y + box.height / 2;
  spawnSparks(match, hitX, hitY, attacker.def.colors.accent, 14, 340);
  spawnSparks(match, hitX, hitY, '#ffffff', 6, 200);
  match.floaters.push({ x: hitX, y: hitY - 14, text: `-${move.damage}`, life: 0.8, maxLife: 0.8, color: '#ffffff' });
  // Combo tracking: hits inside the window chain together.
  if (attacker.comboTimer > 0) attacker.combo += 1;
  else attacker.combo = 1;
  attacker.comboTimer = COMBO_WINDOW;
  if (attacker.combo >= 2) {
    match.floaters.push({ x: hitX, y: hitY - 44, text: `${attacker.combo} HITS!`, life: 1, maxLife: 1, color: attacker.def.colors.accent });
  }
  if (attacker.attack.kind === 'jab') sound.jab();
  else if (attacker.attack.kind === 'kick') sound.kick();
  else sound.special();
  return 'hit';
}

/** Spawn the special's projectile when the swing reaches its active frames. */
function maybeSpawnProjectile(match, fighter, sound) {
  if (!fighter.attack || fighter.attack.kind !== 'special' || fighter.attack.projectileSpawned) return;
  const move = moveData(fighter, 'special');
  if (fighter.stateTime * 60 < move.startup) return;
  fighter.attack.projectileSpawned = true;
  sound.special();
  const spec = PROJECTILES[move.kind];
  const y = move.kind === 'quake' ? GROUND_Y - spec.height : fighter.y + fighter.def.height * 0.45;
  const x = fighter.facing === 1 ? fighter.x + fighter.def.width : fighter.x - spec.width;
  match.projectiles.push({ kind: move.kind, x, y, width: spec.width, height: spec.height, vx: spec.speed * fighter.facing, owner: fighter.side, damage: spec.damage });
  spawnSparks(match, x + spec.width / 2, y + spec.height / 2, fighter.def.colors.accent, 10, 260);
}

/** Keep the two fighters from walking through each other. */
function separateFighters(a, b) {
  const aRight = a.x + a.def.width;
  const bRight = b.x + b.def.width;
  if (aRight <= b.x || bRight <= a.x) return;
  const overlapX = Math.min(aRight, bRight) - Math.max(a.x, b.x);
  const push = overlapX / 2 + 0.5;
  const aLeft = a.x + a.def.width / 2 < b.x + b.def.width / 2;
  if (aLeft) { a.x -= push; b.x += push; } else { a.x += push; b.x -= push; }
  if (a.x < ARENA_LEFT) a.x = ARENA_LEFT;
  if (b.x < ARENA_LEFT) b.x = ARENA_LEFT;
  if (a.x + a.def.width > ARENA_RIGHT) a.x = ARENA_RIGHT - a.def.width;
  if (b.x + b.def.width > ARENA_RIGHT) b.x = ARENA_RIGHT - b.def.width;
}

/** End the round: award it, or replay it on a draw. Returns nothing; main reads the phase. */
function endRound(match, winner, reason, sound) {
  match.phase = PHASE_ROUND_END;
  match.phaseTime = 0;
  match.roundWinner = winner;
  match.roundEndReason = reason;
  match.announcement = reason === 'TIME UP' ? 'TIME UP' : 'K.O.!';
  match.announcementTime = ROUND_END_SECONDS;
  if (winner) {
    winner.wins += 1;
    winner.state = STATE_WIN;
    winner.stateTime = 0;
    const loser = match.fighters[1 - winner.side];
    if (loser.hp <= 0) loser.state = STATE_KO;
    sound.ko();
  } else {
    sound.bell();
  }
  match.shake = 10;
}

/** Advance the match one fixed step. `inputs` holds one input snapshot per fighter. */
export function stepMatch(match, inputs, sound, dt = STEP) {
  match.phaseTime += dt;
  if (match.announcementTime > 0) match.announcementTime -= dt;
  if (match.shake > 0) match.shake = Math.max(0, match.shake - dt * 26);

  // Ambient embers drift up through the arena the whole match.
  if (Math.random() < dt * 6) spawnEmber(match, ARENA_LEFT + Math.random() * (ARENA_RIGHT - ARENA_LEFT), GROUND_Y);

  // Particles and floating numbers always animate, even during hitstop.
  for (let i = match.particles.length - 1; i >= 0; i -= 1) {
    const p = match.particles[i];
    p.life -= dt;
    if (p.life <= 0) { match.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.kind === 'spark' ? 500 * dt : -30 * dt;
  }
  for (let i = match.floaters.length - 1; i >= 0; i -= 1) {
    const f = match.floaters[i];
    f.life -= dt;
    f.y -= 42 * dt;
    if (f.life <= 0) match.floaters.splice(i, 1);
  }

  if (match.phase === PHASE_INTRO) {
    if (match.phaseTime >= INTRO_SECONDS) {
      match.phase = PHASE_FIGHT;
      match.phaseTime = 0;
      match.announcement = 'FIGHT!';
      match.announcementTime = 0.7;
      sound.bell();
    }
    return;
  }

  if (match.phase === PHASE_ROUND_END) {
    if (match.phaseTime >= ROUND_END_SECONDS) {
      if (match.roundWinner && match.roundWinner.wins >= ROUNDS_TO_WIN) {
        match.phase = PHASE_MATCH_END;
        match.phaseTime = 0;
        match.winner = match.roundWinner;
        match.announcement = `${match.winner.def.name} WINS!`;
        match.announcementTime = 999;
        sound.win();
      } else {
        match.round += 1;
        startRound(match);
      }
    }
    return;
  }

  if (match.phase !== PHASE_FIGHT) return;

  // The round clock runs while the fighters can act.
  match.timer -= dt;
  if (match.timer <= 0) {
    match.timer = 0;
    const [a, b] = match.fighters;
    if (a.hp === b.hp) endRound(match, null, 'TIME UP', sound);
    else endRound(match, a.hp > b.hp ? a : b, 'TIME UP', sound);
    return;
  }

  // Hitstop freezes the fighters (and their projectiles) for a beat after a clean hit.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    return;
  }

  const [a, b] = match.fighters;
  updateFighter(a, b, inputs[0], dt);
  updateFighter(b, a, inputs[1], dt);
  separateFighters(a, b);
  maybeSpawnProjectile(match, a, sound);
  maybeSpawnProjectile(match, b, sound);

  // Melee swings.
  resolveAttack(match, a, b, sound);
  resolveAttack(match, b, a, sound);

  // Projectiles travel, hit, and die on the arena walls.
  for (let i = match.projectiles.length - 1; i >= 0; i -= 1) {
    const p = match.projectiles[i];
    p.x += p.vx * dt;
    const spec = PROJECTILES[p.kind];
    const owner = match.fighters[p.owner];
    const target = match.fighters[1 - p.owner];
    const body = { x: target.x, y: target.y, width: target.def.width, height: target.def.height };
    if (overlap(p, body) && target.state !== STATE_KO) {
      const blocked = target.state === 'block' && target.onGround
        && ((target.facing === 1 && p.x > target.x) || (target.facing === -1 && p.x < target.x));
      takeHit(target, spec, blocked, p.vx > 0 ? 1 : -1);
      owner.meter = Math.min(100, owner.meter + 4);
      match.hitstop = Math.max(match.hitstop, spec.hitstun > 20 ? 6 : 4);
      match.shake = Math.max(match.shake, 6);
      spawnSparks(match, p.x + p.width / 2, p.y + p.height / 2, owner.def.colors.accent, 12, 300);
      match.floaters.push({ x: p.x + p.width / 2, y: p.y - 10, text: `-${spec.damage}`, life: 0.8, maxLife: 0.8, color: '#ffffff' });
      if (blocked) sound.block(); else sound.kick();
      match.projectiles.splice(i, 1);
      continue;
    }
    if (p.x < ARENA_LEFT - 80 || p.x > ARENA_RIGHT + 80) match.projectiles.splice(i, 1);
  }

  // A fighter at zero health ends the round.
  if (a.hp <= 0 || b.hp <= 0) {
    endRound(match, a.hp > 0 ? a : b, 'K.O.', sound);
  }
}

/** Plain numbers the HUD and the tests read. */
export function matchSnapshot(match) {
  return {
    phase: match.phase,
    round: match.round,
    timer: Math.ceil(match.timer),
    p1hp: match.fighters[0].hp,
    p2hp: match.fighters[1].hp,
    p1meter: Math.round(match.fighters[0].meter),
    p2meter: Math.round(match.fighters[1].meter),
    p1wins: match.fighters[0].wins,
    p2wins: match.fighters[1].wins,
    winner: match.winner ? match.winner.def.name : null,
    roundWinner: match.roundWinner ? match.roundWinner.def.name : null,
    announcement: match.announcement,
  };
}
