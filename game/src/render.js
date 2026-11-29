// Ember Clash: everything the eye sees. The sunset arena, two hand-drawn fighters in every
// pose, the HUD (health, meter, timer, round pips, combos) and the title, help, pause and
// winner screens. All art is drawn with canvas paths; the game ships no image files.
import { GROUND_Y, MAX_HP, MAX_METER, ROUND_TIME, VIEW } from './config.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END } from './match.js';
import { STATE_BLOCK, STATE_HIT, STATE_JAB, STATE_JUMP, STATE_KICK, STATE_KO, STATE_SPECIAL, STATE_WALK, STATE_WIN } from './fighter.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

// Clickable buttons, in canvas coordinates, shared with main.js for hit-testing.
export const BUTTONS = {
  title: {
    fight: { x: 490, y: 470, w: 300, h: 64 },
    howto: { x: 490, y: 548, w: 300, h: 52 },
  },
  howto: { back: { x: 490, y: 600, w: 300, h: 52 } },
  over: {
    rematch: { x: 440, y: 500, w: 400, h: 60 },
    title: { x: 490, y: 576, w: 300, h: 48 },
  },
};

export function hitButton(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function limb(ctx, x, y, angle, length, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  roundRect(ctx, -width / 2, 0, width, length, width / 2);
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let time = 0;

  function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#2b1a4e');
    sky.addColorStop(0.45, '#7a2d5e');
    sky.addColorStop(0.75, '#c65a3a');
    sky.addColorStop(1, '#f08a3c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, GROUND_Y + 4);
    // Low sun.
    const sun = ctx.createRadialGradient(640, 470, 10, 640, 470, 150);
    sun.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
    sun.addColorStop(0.5, 'rgba(255, 150, 70, 0.55)');
    sun.addColorStop(1, 'rgba(255, 150, 70, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(440, 300, 400, 340);
    ctx.fillStyle = '#ffd682';
    ctx.beginPath();
    ctx.arc(640, 470, 58, 0, Math.PI * 2);
    ctx.fill();
    // Mountain ridges.
    ctx.fillStyle = '#3a2350';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 470); ctx.lineTo(180, 380); ctx.lineTo(340, 460); ctx.lineTo(520, 400);
    ctx.lineTo(700, 470); ctx.lineTo(900, 390); ctx.lineTo(1080, 460); ctx.lineTo(1280, 400);
    ctx.lineTo(1280, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a183c';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 520); ctx.lineTo(240, 450); ctx.lineTo(480, 520); ctx.lineTo(760, 460);
    ctx.lineTo(1020, 530); ctx.lineTo(1280, 470); ctx.lineTo(1280, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Arena floor.
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW.height);
    floor.addColorStop(0, '#5d4632');
    floor.addColorStop(0.12, '#4a3627');
    floor.addColorStop(1, '#2c1f16');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
    ctx.strokeStyle = 'rgba(255, 190, 110, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 2);
    ctx.lineTo(VIEW.width, GROUND_Y + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 30 + i * 22);
      ctx.lineTo(VIEW.width, GROUND_Y + 26 + i * 22);
      ctx.stroke();
    }
    // Torches at both ends.
    drawTorch(110, GROUND_Y);
    drawTorch(1170, GROUND_Y);
  }

  function drawTorch(x, y) {
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(x - 4, y - 64, 8, 64);
    ctx.fillStyle = '#6b4a26';
    ctx.fillRect(x - 9, y - 72, 18, 10);
    const flicker = Math.sin(time * 9 + x) * 4;
    const flame = ctx.createRadialGradient(x, y - 88, 2, x, y - 88, 26);
    flame.addColorStop(0, '#fff3b0');
    flame.addColorStop(0.5, '#ff9a3c');
    flame.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(x + flicker * 0.4, y - 88, 14, 24 + flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(match) {
    for (const p of match.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawProjectiles(match) {
    for (const p of match.projectiles) {
      if (p.kind === 'bolt') {
        const g = ctx.createLinearGradient(p.x, 0, p.x + p.width, 0);
        g.addColorStop(0, 'rgba(255, 120, 30, 0.15)');
        g.addColorStop(1, '#ffd23e');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(p.x + p.width / 2, p.y + p.height / 2, p.width / 2, p.height / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.ellipse(p.x + p.width / 2, p.y + p.height / 2, p.width / 4, p.height / 3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#7fe0c3';
        ctx.beginPath();
        ctx.ellipse(p.x + p.width / 2, p.y + p.height / 2, p.width / 2, p.height / 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d8fff2';
        ctx.beginPath();
        ctx.ellipse(p.x + p.width / 2, p.y + p.height / 2, p.width / 3, p.height / 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(127, 224, 195, 0.5)';
        ctx.fillRect(p.x, GROUND_Y - 4, p.width, 4);
      }
    }
  }

  // How far an attack limb is extended, 0 at rest, 1 at full reach.
  function attackExtension(fighter) {
    if (!fighter.attack) return 0;
    const move = fighter.attack.kind === 'special'
      ? { startup: 12, active: 4, recovery: 20 }
      : fighter.attack.kind === 'kick'
        ? { startup: 8, active: 4, recovery: 15 }
        : { startup: 4, active: 3, recovery: 9 };
    const t = fighter.stateTime * 60;
    if (t < move.startup) return (t / move.startup) * 0.35;
    if (t < move.startup + move.active) return 1;
    const r = (t - move.startup - move.active) / move.recovery;
    return Math.max(0, 1 - r);
  }

  function drawFighter(fighter) {
    const def = fighter.def;
    const c = def.colors;
    const h = def.height;
    const w = def.width;
    const cx = fighter.x + w / 2;
    const feetY = fighter.y + h;
    const ext = attackExtension(fighter);
    const bob = fighter.state === STATE_WALK ? Math.sin(fighter.walkCycle) * 3 : Math.sin(time * 2.2 + fighter.side * 2) * 2;
    const isKO = fighter.state === STATE_KO;
    const isWin = fighter.state === STATE_WIN;

    ctx.save();
    ctx.translate(cx, feetY);
    if (isKO) {
      // Lying flat, knocked out.
      ctx.rotate(fighter.facing * Math.PI / 2 * 0.94);
      ctx.translate(0, -h * 0.18);
    } else {
      ctx.scale(fighter.facing, 1);
    }
    const crouch = fighter.state === STATE_BLOCK ? 14 : 0;
    const lean = fighter.state === STATE_HIT ? -0.28 : fighter.state === STATE_BLOCK ? 0.12 : fighter.state === STATE_WIN ? -0.12 : 0.05;
    ctx.rotate(lean);
    ctx.translate(0, -bob * 0.4 - crouch * 0.4);

    if (def.id === 'ember') drawEmber(c, h, w, fighter, ext, crouch, isWin);
    else drawBoulder(c, h, w, fighter, ext, crouch, isWin);
    ctx.restore();

    // Block shield shimmer.
    if (fighter.state === STATE_BLOCK) {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(time * 6) * 0.08;
      ctx.strokeStyle = '#bfe9ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx + fighter.facing * (w / 2 + 6), feetY - h * 0.55, h * 0.42, -Math.PI / 2.4, Math.PI / 2.4);
      ctx.stroke();
      ctx.restore();
    }
  }

  // A limb from (x, y) along the rotated +y axis: angle 0 points down, -PI/2 forward,
  // PI straight up. A fist (or foot) dot caps the far end.
  function arm(ctx, x, y, angle, length, width, color, cap) {
    limb(ctx, x, y, angle, length, width, color);
    if (cap) {
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.arc(x - Math.sin(angle) * length, y + Math.cos(angle) * length, width * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEmber(c, h, w, fighter, ext, crouch, isWin) {
    const legSwing = fighter.state === STATE_WALK ? Math.sin(fighter.walkCycle) * 0.5 : 0;
    const air = fighter.state === STATE_JUMP;
    // Tail: a flame plume behind.
    ctx.save();
    ctx.translate(-w * 0.42, -h * 0.52);
    ctx.rotate(0.7 + Math.sin(time * 3 + fighter.side) * 0.12);
    const tail = ctx.createLinearGradient(0, 0, -52, 0);
    tail.addColorStop(0, c.main);
    tail.addColorStop(1, c.accent);
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(-34, -26, -56, -6);
    ctx.quadraticCurveTo(-30, 10, 0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Legs reach the floor: angle 0 is straight down, swinging as the fighter walks.
    arm(ctx, -8, -h * 0.42, air ? 0.5 : legSwing, h * 0.42, 13, c.dark, c.dark);
    arm(ctx, 8, -h * 0.42, air ? -0.35 : -legSwing, h * 0.42, 13, c.main, c.dark);
    // Kick leg shoots forward when kicking.
    if (fighter.state === STATE_KICK) {
      arm(ctx, 6, -h * 0.42, -Math.PI / 2 + 0.12, h * 0.44 * ext + 6, 14, c.light, c.dark);
    }
    // Torso.
    const torso = ctx.createLinearGradient(0, -h, 0, -h * 0.4);
    torso.addColorStop(0, c.main);
    torso.addColorStop(1, c.dark);
    ctx.fillStyle = torso;
    roundRect(ctx, -w * 0.32, -h * 0.78, w * 0.64, h * 0.42, 14);
    ctx.fill();
    ctx.fillStyle = '#ffe9c9';
    roundRect(ctx, -w * 0.18, -h * 0.72, w * 0.36, h * 0.3, 10);
    ctx.fill();
    // Head with fox ears.
    const headY = -h * 0.86;
    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.moveTo(-14, headY - 8); ctx.lineTo(-20, headY - 34); ctx.lineTo(-4, headY - 18);
    ctx.moveTo(14, headY - 8); ctx.lineTo(20, headY - 34); ctx.lineTo(4, headY - 18);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, headY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.moveTo(10, headY + 2);
    ctx.lineTo(30, headY + 8);
    ctx.lineTo(10, headY + 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d0f08';
    ctx.beginPath();
    ctx.arc(7, headY - 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(28, headY + 7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Arms: jab arm shoots forward, special arm rises with flame.
    const shoulderY = -h * 0.68;
    if (fighter.state === STATE_JAB || fighter.state === STATE_SPECIAL) {
      const reach = fighter.state === STATE_JAB ? 44 * ext + 8 : 30 * ext + 8;
      arm(ctx, 8, shoulderY, -Math.PI / 2 + 0.08, reach, 12, c.light, c.skin);
      if (fighter.state === STATE_SPECIAL && ext > 0.6) {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.arc(8 + reach, shoulderY + 4, 10 + Math.sin(time * 14) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fighter.state === STATE_BLOCK) {
      arm(ctx, 8, shoulderY, -Math.PI / 2 - 0.5, 26, 12, c.light, c.skin);
      arm(ctx, -6, shoulderY, -Math.PI / 2 - 0.9, 24, 12, c.dark, c.skin);
    } else {
      arm(ctx, 8, shoulderY, isWin ? 2.9 : 0.25, isWin ? 34 : 26, 12, c.light, c.skin);
      arm(ctx, -6, shoulderY, 0.5, 24, 12, c.dark, c.skin);
    }
  }

  function drawBoulder(c, h, w, fighter, ext, crouch, isWin) {
    const legSwing = fighter.state === STATE_WALK ? Math.sin(fighter.walkCycle) * 0.4 : 0;
    const air = fighter.state === STATE_JUMP;
    // Legs: thick stone columns reaching the floor.
    arm(ctx, -14, -h * 0.4, air ? 0.4 : legSwing, h * 0.4, 20, c.dark, c.dark);
    arm(ctx, 14, -h * 0.4, air ? -0.3 : -legSwing, h * 0.4, 20, c.main, c.dark);
    // Kick leg shoots forward when kicking.
    if (fighter.state === STATE_KICK) {
      arm(ctx, 10, -h * 0.4, -Math.PI / 2 + 0.1, h * 0.46 * ext + 8, 22, c.light, c.dark);
    }
    // Torso: wide rock slab with cracks.
    const torso = ctx.createLinearGradient(0, -h, 0, -h * 0.38);
    torso.addColorStop(0, c.main);
    torso.addColorStop(1, c.dark);
    ctx.fillStyle = torso;
    roundRect(ctx, -w * 0.44, -h * 0.8, w * 0.88, h * 0.44, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 40, 55, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, -h * 0.76); ctx.lineTo(-w * 0.05, -h * 0.62); ctx.lineTo(-w * 0.18, -h * 0.5);
    ctx.moveTo(w * 0.25, -h * 0.72); ctx.lineTo(w * 0.12, -h * 0.58);
    ctx.stroke();
    // Shoulder plates sit on the torso's top corners.
    ctx.fillStyle = c.light;
    ctx.beginPath();
    ctx.arc(-w * 0.4, -h * 0.74, 11, 0, Math.PI * 2);
    ctx.arc(w * 0.4, -h * 0.74, 11, 0, Math.PI * 2);
    ctx.fill();
    // Head: set deep into the torso so it never floats above it, glowing eyes.
    ctx.fillStyle = c.dark;
    roundRect(ctx, -13, -h * 0.98, 26, 34, 7);
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(4, -h * 0.94, 3, 0, Math.PI * 2);
    ctx.arc(11, -h * 0.94, 3, 0, Math.PI * 2);
    ctx.fill();
    // Arms: jab fist shoots forward, special slams down.
    const shoulderY = -h * 0.7;
    if (fighter.state === STATE_JAB) {
      arm(ctx, 14, shoulderY, -Math.PI / 2 + 0.06, 46 * ext + 10, 18, c.light, c.light);
    } else if (fighter.state === STATE_SPECIAL) {
      const raised = ext < 0.5;
      arm(ctx, 14, shoulderY, raised ? 2.8 : 0.5, 34, 18, c.light, c.light);
      arm(ctx, -12, shoulderY, raised ? 2.6 : 0.7, 32, 18, c.dark, c.light);
    } else if (fighter.state === STATE_BLOCK) {
      arm(ctx, 14, shoulderY, -Math.PI / 2 - 0.6, 30, 18, c.light, c.light);
      arm(ctx, -12, shoulderY, -Math.PI / 2 - 1.0, 28, 18, c.dark, c.light);
    } else {
      arm(ctx, 14, shoulderY, isWin ? 2.9 : 0.3, isWin ? 38 : 30, 18, c.light, c.light);
      arm(ctx, -12, shoulderY, 0.55, 28, 18, c.dark, c.light);
    }
  }

  function drawFloaters(match) {
    ctx.textAlign = 'center';
    for (const f of match.floaters) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${f.text.includes('HITS') ? 26 : 30}px Arial, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(20, 8, 4, 0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHealthBar(x, y, w, hp, flip, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 6, 12, 0.75)';
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 14, y + 26); ctx.lineTo(x + 14, y + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 150, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const innerX = x + 8;
    const innerW = w - 16;
    const frac = Math.max(0, hp / MAX_HP);
    const grad = ctx.createLinearGradient(innerX, 0, innerX + innerW, 0);
    grad.addColorStop(0, frac > 0.3 ? '#ffd23e' : '#ff5a3c');
    grad.addColorStop(1, frac > 0.3 ? '#ff7a1a' : '#c81e1e');
    ctx.fillStyle = grad;
    const barW = innerW * frac;
    ctx.beginPath();
    if (flip) {
      ctx.rect(innerX + innerW - barW, y + 5, barW, 16);
    } else {
      ctx.rect(innerX, y + 5, barW, 16);
    }
    ctx.fill();
    // Damage ghost: the pale bar shows where health just was.
    ctx.restore();
  }

  function drawPips(x, y, wins, color) {
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.arc(x + i * 26, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < wins ? color : 'rgba(255, 255, 255, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawMeter(x, y, w, meter, flip, color) {
    ctx.fillStyle = 'rgba(10, 6, 12, 0.75)';
    roundRect(ctx, x, y, w, 12, 6);
    ctx.fill();
    const frac = meter / MAX_METER;
    ctx.fillStyle = meter >= 50 ? color : 'rgba(160, 200, 255, 0.75)';
    roundRect(ctx, flip ? x + w - w * frac : x, y + 2, w * frac, 8, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = flip ? 'right' : 'left';
    ctx.fillText(meter >= 50 ? 'SPECIAL READY' : 'METER', flip ? x + w : x, y + 26);
  }

  function drawHUD(match) {
    const [a, b] = match.fighters;
    ctx.textAlign = 'left';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(a.def.name, 60, 46);
    ctx.textAlign = 'right';
    ctx.fillText(b.def.name, 1220, 46);
    ctx.font = '600 13px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.textAlign = 'left';
    ctx.fillText(a.def.title, 60, 66);
    ctx.textAlign = 'right';
    ctx.fillText(b.def.title, 1220, 66);
    drawHealthBar(60, 76, 460, a.hp, false, a.def.colors.main);
    drawHealthBar(760, 76, 460, b.hp, true, b.def.colors.main);
    drawPips(60, 122, a.wins, '#ffd23e');
    drawPips(1170, 122, b.wins, '#ffd23e');
    // Timer.
    ctx.fillStyle = '#1d0f08';
    ctx.beginPath();
    ctx.arc(640, 92, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(0, Math.ceil(match.timer))), 640, 102);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText(`ROUND ${match.round}`, 640, 142);
    // Meters.
    drawMeter(60, 660, 220, a.meter, false, a.def.colors.accent);
    drawMeter(1000, 660, 220, b.meter, true, b.def.colors.accent);
    // Combo callout.
    const hot = a.combo >= 2 ? a : b.combo >= 2 ? b : null;
    if (hot) {
      ctx.font = '800 28px Arial, sans-serif';
      ctx.textAlign = hot.side === 0 ? 'left' : 'right';
      ctx.fillStyle = hot.def.colors.accent;
      ctx.fillText(`${hot.combo} HITS`, hot.side === 0 ? 60 : 1220, 180);
    }
  }

  function drawAnnouncement(match) {
    if (match.announcementTime <= 0) return;
    const scale = match.phase === PHASE_INTRO
      ? 1 + Math.max(0, match.announcementTime - 0.9) * 0.4
      : 1;
    ctx.save();
    ctx.translate(640, 300);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 84px Arial, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.9)';
    ctx.strokeText(match.announcement, 0, 0);
    const grad = ctx.createLinearGradient(0, -60, 0, 10);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(0.5, '#ffb347');
    grad.addColorStop(1, '#e8491d');
    ctx.fillStyle = grad;
    ctx.fillText(match.announcement, 0, 0);
    ctx.restore();
  }

  function drawButton(rect, label, hover, primary) {
    ctx.save();
    ctx.fillStyle = primary ? (hover ? '#ffb347' : '#e8491d') : (hover ? '#3a2a4e' : '#241a33');
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffd23e' : 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8);
    ctx.restore();
  }

  function drawTitle(match, mouse) {
    ctx.fillStyle = 'rgba(16, 8, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.font = '900 92px Arial, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.9)';
    ctx.strokeText('EMBER CLASH', 640, 190);
    const grad = ctx.createLinearGradient(0, 110, 0, 200);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(0.5, '#ffb347');
    grad.addColorStop(1, '#e8491d');
    ctx.fillStyle = grad;
    ctx.fillText('EMBER CLASH', 640, 190);
    ctx.font = '600 24px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('A two-player fighting game  ·  First to 2 rounds wins', 640, 232);
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('EMBER  —  Fox Spirit of the Flame      VS      BOULDER  —  Stone Guardian of the Deep', 640, 300);
    ctx.font = '600 17px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('Player 1:  A / D move   ·   W jump   ·   S block   ·   F jab   ·   G kick   ·   H special', 640, 348);
    ctx.fillText('Player 2:  Arrow keys move / jump / block   ·   , jab   ·   . kick   ·   / special', 640, 376);
    ctx.fillText('Mouse: click the buttons below  ·  P pause  ·  M mute  ·  Enter starts the fight', 640, 404);
    drawButton(BUTTONS.title.fight, 'FIGHT!', hitButton(BUTTONS.title.fight, mouse.x, mouse.y), true);
    drawButton(BUTTONS.title.howto, 'HOW TO PLAY', hitButton(BUTTONS.title.howto, mouse.x, mouse.y), false);
    ctx.font = '600 14px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillText('An original game: no borrowed characters, art or music. 60-second rounds, best of three.', 640, 660);
  }

  function drawHowTo(mouse) {
    ctx.fillStyle = 'rgba(16, 8, 24, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 52px Arial, sans-serif';
    ctx.fillText('HOW TO PLAY', 640, 110);
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    const rows = [
      ['Move', 'A / D', 'Arrow Left / Right'],
      ['Jump', 'W', 'Arrow Up'],
      ['Block (hold)', 'S', 'Arrow Down'],
      ['Jab — fast, short reach', 'F', ',  (comma)'],
      ['Kick — slower, longer reach', 'G', '.  (period)'],
      ['Special — costs 50 meter', 'H', '/  (slash)'],
    ];
    rows.forEach((row, i) => {
      const y = 180 + i * 52;
      ctx.textAlign = 'left';
      ctx.fillText(row[0], 300, y);
      ctx.fillText(row[1], 640, y);
      ctx.fillText(row[2], 860, y);
    });
    ctx.textAlign = 'center';
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('Blocking stops all but 1 chip damage. Hits build meter; a full half-bar fires a special.', 640, 520);
    ctx.fillText('Ember throws a Flame Bolt. Boulder stomps a Quake Wave that you must jump over.', 640, 548);
    drawButton(BUTTONS.howto.back, 'BACK', hitButton(BUTTONS.howto.back, mouse.x, mouse.y), true);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 6, 16, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.fillText('PAUSED', 640, 330);
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('Press P or Enter to keep fighting  ·  Esc pauses too', 640, 380);
  }

  function drawOver(match, mouse) {
    ctx.fillStyle = 'rgba(16, 8, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    const winner = match.winner;
    ctx.font = '900 72px Arial, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.9)';
    ctx.strokeText(`${winner.def.name} WINS!`, 640, 280);
    const grad = ctx.createLinearGradient(0, 220, 0, 290);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(1, winner.def.colors.main);
    ctx.fillStyle = grad;
    ctx.fillText(`${winner.def.name} WINS!`, 640, 280);
    ctx.font = '600 24px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${winner.def.title} takes the arena, ${winner.wins} rounds to ${match.fighters[1 - winner.side].wins}.`, 640, 330);
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillText('Press Enter or click Rematch to fight again.', 640, 370);
    drawButton(BUTTONS.over.rematch, 'REMATCH', hitButton(BUTTONS.over.rematch, mouse.x, mouse.y), true);
    drawButton(BUTTONS.over.title, 'TITLE SCREEN', hitButton(BUTTONS.over.title, mouse.x, mouse.y), false);
  }

  return {
    /** Paint one frame. `screen` is the UI screen; the match draws the arena under it. */
    draw(match, screen, mouse, dt) {
      time += dt;
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      const shakeX = match.shake > 0 ? (Math.random() - 0.5) * match.shake : 0;
      const shakeY = match.shake > 0 ? (Math.random() - 0.5) * match.shake : 0;
      ctx.save();
      ctx.translate(shakeX, shakeY);
      drawSky();
      drawProjectiles(match);
      for (const fighter of match.fighters) drawFighter(fighter);
      drawParticles(match);
      drawFloaters(match);
      ctx.restore();
      if (screen === SCREEN_FIGHT || screen === SCREEN_PAUSED || screen === SCREEN_OVER || match.phase === PHASE_MATCH_END) {
        drawHUD(match);
      }
      if (match.phase === PHASE_INTRO || match.phase === PHASE_FIGHT || match.phase === PHASE_ROUND_END) {
        drawAnnouncement(match);
      }
      if (screen === SCREEN_TITLE) drawTitle(match, mouse);
      else if (screen === SCREEN_HOWTO) drawHowTo(mouse);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER || match.phase === PHASE_MATCH_END) drawOver(match, mouse);
      // Mute hint, always visible.
      ctx.textAlign = 'right';
      ctx.font = '600 12px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillText('M mute', 1270, 706);
    },
  };
}
