// Ember Isle — keyboard + mouse. One job: turn device events into game calls.
import { CFG, CRAFT_NAMES } from './config.js';
import { startGame, restart, swingAt, craft, eatBerry } from './world.js';
import { toggleMute } from './audio.js';

export function createInput(canvas, g, toWorld) {
  const keys = new Set();
  let mouse = { x: CFG.viewW / 2, y: CFG.viewH / 2 };

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter') {
      if (g.phase === 'title') startGame(g);
      return;
    }
    if (e.code === 'KeyR') {
      if (g.phase === 'over' || g.phase === 'won' || g.phase === 'paused') restart(g);
      return;
    }
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (g.phase === 'play') { g.prevPhase = 'play'; g.phase = 'paused'; }
      else if (g.phase === 'paused') g.phase = 'play';
      return;
    }
    if (g.phase !== 'play') return;
    if (e.code === 'KeyE') eatBerry(g);
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
      craft(g, CRAFT_NAMES[e.code.slice(-1)]);
    }
    if (e.code === 'Space') {
      // Space uses the axe on whatever is nearest in front of the player.
      const p = g.player;
      swingAt(g, p.x + p.face * 70, p.y);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => { mouse = canvasPos(e); });
  canvas.addEventListener('mousedown', (e) => {
    if (g.phase === 'title') { startGame(g); return; }
    if (g.phase !== 'play') return;
    const m = canvasPos(e);
    swingAt(g, toWorld(m.x, m.y).x, toWorld(m.x, m.y).y);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return { keys, mouse };
}
