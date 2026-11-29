// Ember Clash: the screenshot scenes behind ?shot=title|fight|ko. Each one plays the real
// match forward from a fresh state for a fixed number of steps, steered by a scripted
// input timeline, so the frame is what a real game really looks like. The title scene
// poses the fighters on the arena; the fight scene lands hits mid-round; the KO scene
// plays until a round ends with a winner on screen.
import { STEP } from './config.js';
import { createMatch, PHASE_MATCH_END, PHASE_ROUND_END, startRound, stepMatch } from './match.js';
import { SCREEN_FIGHT, SCREEN_OVER, SCREEN_TITLE } from './render.js';

const SILENT = { jab() {}, kick() {}, block() {}, whiff() {}, special() {}, jump() {}, bell() {}, ko() {}, win() {} };

function emptyInput() {
  return { left: false, right: false, jump: false, block: false, jumpPressed: false, jabPressed: false, kickPressed: false, specialPressed: false };
}

function withKeys(input, keys) {
  for (const key of keys) input[key] = true;
  return input;
}

// A timeline of held keys: [firstFrame, lastFrame, player1 keys, player2 keys].
const FIGHT_TIMELINE = [
  [0, 55, ['right'], ['left']],
  [56, 95, ['jabPressed'], ['block']],
  [96, 140, ['left'], ['kickPressed']],
  [141, 190, ['kickPressed'], ['right']],
  [191, 240, ['specialPressed'], ['block']],
  [241, 280, ['jump', 'jumpPressed'], ['specialPressed']],
  [281, 330, ['right', 'jabPressed'], ['left']],
  [331, 380, ['kickPressed'], ['jabPressed']],
  [381, 430, ['right'], ['left', 'kickPressed']],
  [431, 470, ['jabPressed'], ['block']],
  [471, 500, ['kickPressed'], []],
];

const KO_TIMELINE = [
  [0, 40, ['right'], ['left']],
  [41, 99999, ['kickPressed'], []],
];

function timelineInput(timeline, frame, match) {
  const p1 = emptyInput();
  const p2 = emptyInput();
  for (const [from, to, p1Keys, p2Keys] of timeline) {
    if (frame < from || frame > to) continue;
    withKeys(p1, p1Keys);
    withKeys(p2, p2Keys);
  }
  // Chase: a fighter out of reach walks toward the foe instead of swinging at air,
  // so the scripted fight stays a fight and the KO scene actually lands the KO.
  chaseIfFar(match, match.fighters[0], p1);
  chaseIfFar(match, match.fighters[1], p2);
  return [p1, p2];
}

/** Walk toward the foe when the gap is wider than a jab can reach, and hold the swing. */
function chaseIfFar(match, fighter, input) {
  const foe = match.fighters[1 - fighter.side];
  const gapRight = foe.x - (fighter.x + fighter.def.width);
  const gapLeft = fighter.x - (foe.x + foe.def.width);
  const gap = Math.max(gapRight, gapLeft);
  if (gap > 40) {
    if (gapRight > gapLeft) { input.right = true; input.left = false; }
    else { input.left = true; input.right = false; }
    input.jabPressed = false;
    input.kickPressed = false;
    input.specialPressed = false;
  }
}

/** Advance the match `seconds` of fight time with scripted inputs (intro included). */
function playScripted(match, timeline, seconds) {
  const frames = Math.round(seconds / STEP);
  for (let frame = 0; frame < frames; frame += 1) {
    const [p1, p2] = timelineInput(timeline, frame, match);
    stepMatch(match, [p1, p2], SILENT, STEP);
    if (match.phase === PHASE_ROUND_END || match.phase === PHASE_MATCH_END) break;
  }
}

/**
 * Set `match` to the named scene and return the screen to draw over it.
 * title: fighters idle on the arena under the title card.
 * fight: eight seconds of traded blows, both health bars dented, sparks in the air.
 * ko: played until a round ends, then held so the K.O. banner and winner show.
 */
export function stageShot(name, match) {
  const fresh = createMatch();
  match.fighters = fresh.fighters;
  match.projectiles = fresh.projectiles;
  match.particles = fresh.particles;
  match.floaters = fresh.floaters;
  match.phase = fresh.phase;
  match.phaseTime = fresh.phaseTime;
  match.round = fresh.round;
  match.timer = fresh.timer;
  match.winner = fresh.winner;
  match.roundWinner = fresh.roundWinner;
  match.roundEndReason = fresh.roundEndReason;
  match.hitstop = fresh.hitstop;
  match.shake = fresh.shake;
  match.announcement = fresh.announcement;
  match.announcementTime = fresh.announcementTime;

  if (name === 'fight') {
    playScripted(match, FIGHT_TIMELINE, 8.4);
    match.announcement = '';
    match.announcementTime = 0;
    return { screen: SCREEN_FIGHT };
  }
  if (name === 'ko') {
    // Played until the match ends (two rounds won), then held so the winner screen shows.
    let frame = 0;
    const maxFrames = Math.round(90 / STEP);
    while (frame < maxFrames && match.phase !== PHASE_MATCH_END) {
      const [p1, p2] = timelineInput(KO_TIMELINE, frame, match);
      stepMatch(match, [p1, p2], SILENT, STEP);
      frame += 1;
    }
    for (let i = 0; i < 30; i += 1) stepMatch(match, [emptyInput(), emptyInput()], SILENT, STEP);
    return { screen: match.phase === PHASE_MATCH_END ? SCREEN_OVER : SCREEN_FIGHT };
  }
  // Title: let the arena breathe for a few seconds under the title card.
  for (let i = 0; i < Math.round(3 / STEP); i += 1) {
    stepMatch(match, [emptyInput(), emptyInput()], SILENT, STEP);
  }
  match.phase = 'intro';
  match.phaseTime = 0;
  match.announcement = '';
  match.announcementTime = 0;
  return { screen: SCREEN_TITLE };
}

export { startRound };
