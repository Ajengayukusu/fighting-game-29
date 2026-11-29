// Ember Clash: keyboard and mouse. Two players share one keyboard; the mouse clicks the
// title, pause and winner buttons. Attacks are edge-triggered, movement is held.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

// Player 1: A/D move, W jump, S block, F jab, G kick, H special.
// Player 2: arrows move/jump/block, comma jab, period kick, slash special.
const P1_KEYS = {
  left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], block: ['KeyS'],
  jab: ['KeyF'], kick: ['KeyG'], special: ['KeyH'],
};
const P2_KEYS = {
  left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], block: ['ArrowDown'],
  jab: ['Comma'], kick: ['Period'], special: ['Slash'],
};
const GLOBAL_KEYS = { confirm: ['Enter', 'Space'], pause: ['KeyP', 'Escape'], mute: ['KeyM'] };

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, down: false };

  function codeOf(event) { return event.code; }

  function onKeyDown(event) {
    const code = codeOf(event);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) event.preventDefault();
    if (!held.has(code)) pressed.add(code);
    held.add(code);
  }

  function onKeyUp(event) { held.delete(codeOf(event)); }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
    mouse.clicked = true;
  }

  function onMouseUp() { mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  function snapshot(keys) {
    const has = (list) => list.some((code) => held.has(code));
    const hit = (list) => list.some((code) => pressed.has(code));
    return {
      left: has(keys.left), right: has(keys.right),
      jump: has(keys.jump), block: has(keys.block),
      jumpPressed: hit(keys.jump), jabPressed: hit(keys.jab),
      kickPressed: hit(keys.kick), specialPressed: hit(keys.special),
    };
  }

  return {
    /** One snapshot per player, plus the global actions pressed this frame. */
    poll() {
      const out = {
        players: [snapshot(P1_KEYS), snapshot(P2_KEYS)],
        actions: 0,
        mouse: { x: mouse.x, y: mouse.y, clicked: mouse.clicked, down: mouse.down },
      };
      if (GLOBAL_KEYS.confirm.some((code) => pressed.has(code))) out.actions |= ACTION_CONFIRM;
      if (GLOBAL_KEYS.pause.some((code) => pressed.has(code))) out.actions |= ACTION_PAUSE;
      if (GLOBAL_KEYS.mute.some((code) => pressed.has(code))) out.actions |= ACTION_MUTE;
      pressed.clear();
      mouse.clicked = false;
      return out;
    },
  };
}
