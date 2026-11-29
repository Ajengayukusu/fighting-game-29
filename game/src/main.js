// Ember Clash: boot and the one loop. Input is read every frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves between four
// screens: title, how to play, fight (with pause) and the winner screen.
//
// ?shot=title|fight|ko stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot. window.__game exposes the live match snapshot
// for play-testing.
import { STEP } from './config.js';
import { createSound } from './audio.js';
import { createInput, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE } from './input.js';
import { createMatch, matchSnapshot, PHASE_MATCH_END, startRound, stepMatch } from './match.js';
import {
  BUTTONS, createRenderer, hitButton, SCREEN_FIGHT, SCREEN_HOWTO, SCREEN_OVER,
  SCREEN_PAUSED, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch();
const renderer = createRenderer(canvas);
const sound = createSound();

/** An input snapshot with nothing held and nothing pressed. */
function emptyInput() {
  return {
    left: false, right: false, jump: false, block: false,
    jumpPressed: false, jabPressed: false, kickPressed: false, specialPressed: false,
  };
}

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, { x: -1, y: -1, clicked: false, down: false }, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function startFight() {
    match.round = 1;
    match.fighters[0].wins = 0;
    match.fighters[1].wins = 0;
    match.winner = null;
    startRound(match);
    accumulator = 0;
    screen = SCREEN_FIGHT;
    announce('Round 1. Ember versus Boulder. Fight!');
  }

  function backToTitle() {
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
    match.hitstop = fresh.hitstop;
    match.shake = fresh.shake;
    match.announcement = fresh.announcement;
    match.announcementTime = fresh.announcementTime;
    screen = SCREEN_TITLE;
    announce('Ember Clash. Press Enter or click Fight to start.');
  }

  function handleActions(actions, mouse) {
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (mouse.clicked && hitButton(BUTTONS.title.fight, mouse.x, mouse.y)) { sound.unlock(); startFight(); return; }
      if (mouse.clicked && hitButton(BUTTONS.title.howto, mouse.x, mouse.y)) { screen = SCREEN_HOWTO; return; }
      if (actions & ACTION_CONFIRM) { sound.unlock(); startFight(); }
    } else if (screen === SCREEN_HOWTO) {
      if (mouse.clicked && hitButton(BUTTONS.howto.back, mouse.x, mouse.y)) screen = SCREEN_TITLE;
      else if (actions & ACTION_CONFIRM) screen = SCREEN_TITLE;
    } else if (screen === SCREEN_FIGHT) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_FIGHT;
        announce('Fighting.');
      }
    } else if (screen === SCREEN_OVER) {
      if (mouse.clicked && hitButton(BUTTONS.over.rematch, mouse.x, mouse.y)) { sound.unlock(); startFight(); return; }
      if (mouse.clicked && hitButton(BUTTONS.over.title, mouse.x, mouse.y)) { backToTitle(); return; }
      if (actions & ACTION_CONFIRM) { sound.unlock(); startFight(); }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const polled = input.poll();
    handleActions(polled.actions, polled.mouse);
    if (screen === SCREEN_FIGHT && match.phase !== PHASE_MATCH_END) {
      // Pressed edges fire on the first step of this frame, then are spent.
      let firstStep = true;
      while (accumulator >= STEP) {
        const stepInputs = polled.players.map((p) => ({ ...p }));
        if (!firstStep) {
          for (const p of stepInputs) {
            p.jumpPressed = false;
            p.jabPressed = false;
            p.kickPressed = false;
            p.specialPressed = false;
          }
        }
        stepMatch(match, stepInputs, sound, STEP);
        accumulator -= STEP;
        firstStep = false;
        if (match.phase === PHASE_MATCH_END) break;
      }
      if (match.phase === PHASE_MATCH_END) {
        screen = SCREEN_OVER;
        announce(`${match.winner.def.name} wins the match!`);
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, polled.mouse, STEP);
  }

  window.__game = {
    snapshot: () => matchSnapshot(match),
    screen: () => screen,
  };
  announce('Ember Clash. Press Enter or click Fight to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
