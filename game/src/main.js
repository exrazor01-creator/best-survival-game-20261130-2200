// Ember Isle — boot + fixed-step loop. One job: run the game at 60 Hz.
import { CFG } from './config.js';
import { newGame, update } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot, shotReadyFrames } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261201') || 20261201;
const shot = params.get('shot');

const g = newGame(seed);
let frames = 0;
let shotFrames = 0;
let last = performance.now();
let acc = 0;

const input = createInput(canvas, g, (sx, sy) => {
  const p = g.player;
  const camX = Math.max(0, Math.min(CFG.worldW - CFG.viewW, p.x - CFG.viewW / 2));
  const camY = Math.max(0, Math.min(CFG.worldH - CFG.viewH, p.y - CFG.viewH / 2));
  return { x: sx + camX, y: sy + camY };
});

if (shot) {
  stageShot(g, shot, seed);
  shotFrames = shotReadyFrames(shot);
}

window.__game = g;
window.__shotReady = false;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  const step = 1 / 60;
  let n = 0;
  while (acc >= step && n < 5) {
    update(g, step, input.keys);
    acc -= step;
    n++;
  }
  if (n === 5) acc = 0;
  render(ctx, g);
  frames++;
  if (shot && frames >= shotFrames && !window.__shotReady) {
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
