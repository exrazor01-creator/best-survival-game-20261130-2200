// Ember Isle — world state: generation, gathering, crafting, wolves, day/night.
// Pure game rules; rendering lives in render.js, input in input.js.
import { CFG, NODES, CRAFT_LABELS } from './config.js';
import { mulberry32, range, clamp, dist } from './random.js';
import { sfx } from './audio.js';

export function newGame(seed) {
  const rng = mulberry32(seed);
  const g = {
    seed,
    rng,
    phase: 'title',        // title | play | paused | over | won
    prevPhase: 'play',
    day: 1,
    dayT: 0,               // seconds into the current day
    time: 0,               // total seconds played
    score: 0,
    gathered: 0,
    wolvesSlain: 0,
    message: '',
    messageT: 0,
    player: {
      x: 1200, y: 900, vx: 0, vy: 0, face: 1, hp: 100, hunger: 100,
      swing: 0, swingTarget: null, invuln: 0, walkPhase: 0, moving: false,
    },
    inv: { wood: 0, stone: 0, berry: 0, fibre: 0 },
    nodes: [],
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    decor: [],
    spawnQueue: 0,         // wolves waiting to enter tonight
    nightSpawned: 0,
    wasNight: false,
    stats: { chopped: 0, mined: 0, picked: 0 },
  };
  // Decorative ground detail: flower tufts and pebbles, seeded and fixed.
  for (let i = 0; i < 260; i++) {
    g.decor.push({
      x: range(rng, 60, CFG.worldW - 60), y: range(rng, 60, CFG.worldH - 60),
      kind: rng() < 0.55 ? 'flower' : 'pebble',
      hue: rng(), s: range(rng, 2, 4.5),
    });
  }
  // A pond in the south-west and a clearing in the middle keep the map readable.
  g.pond = { x: 420, y: 1450, rx: 190, ry: 120 };
  scatterNodes(g, rng);
  return g;
}

function scatterNodes(g, rng) {
  const kinds = [];
  for (let i = 0; i < 46; i++) kinds.push('tree');
  for (let i = 0; i < 22; i++) kinds.push('rock');
  for (let i = 0; i < 20; i++) kinds.push('bush');
  for (let i = 0; i < 34; i++) kinds.push('grass');
  for (const kind of kinds) {
    let x = 0, y = 0, ok = false;
    for (let tries = 0; tries < 24 && !ok; tries++) {
      x = range(rng, 90, CFG.worldW - 90);
      y = range(rng, 90, CFG.worldH - 90);
      ok = dist(x, y, 1200, 900) > 130 && dist(x, y, g.pond.x, g.pond.y) > 230;
      if (ok) for (const n of g.nodes) if (dist(x, y, n.x, n.y) < 74) { ok = false; break; }
    }
    if (!ok) continue;
    const def = NODES[kind];
    g.nodes.push({ kind, x, y, hp: def.hp, maxHp: def.hp, respawn: 0, wobble: rng() * Math.PI * 2, s: range(rng, 0.85, 1.2) });
  }
}

export function dayFrac(g) { return g.dayT / CFG.dayLength; }
export function isNight(g) { return dayFrac(g) >= CFG.daylightEnd; }
export function daylight(g) {
  // 1 at noon, 0 deep at night; smooth at dawn/dusk so the light feels alive.
  const f = dayFrac(g);
  if (f < 0.5) return 1;
  if (f < 0.58) return 1 - (f - 0.5) / 0.08;
  if (f < 0.94) return 0;
  return (f - 0.94) / 0.06;
}

export function toast(g, text) { g.message = text; g.messageT = 3.2; }

export function addFloater(g, x, y, text, color) {
  g.floaters.push({ x, y, text, color: color || '#fff', t: 0 });
}
export function burst(g, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = g.rng() * Math.PI * 2;
    const v = range(g.rng, speed * 0.3, speed);
    g.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: range(g.rng, 0.4, 0.9), color, s: range(g.rng, 2, 5) });
  }
}

export function nearestNode(g, x, y, maxD) {
  let best = null, bd = maxD;
  for (const n of g.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(x, y, n.x, n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
export function nearestWolf(g, x, y, maxD) {
  let best = null, bd = maxD;
  for (const w of g.wolves) {
    const d = dist(x, y, w.x, w.y);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
}
export function nearestCampfire(g, x, y, maxD) {
  let best = null, bd = maxD;
  for (const s of g.structures) {
    if (s.kind !== 'campfire') continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export function startGame(g) {
  g.phase = 'play';
  sfx.click();
}

export function restart(g) {
  const fresh = newGame(g.seed);
  Object.assign(g, fresh);
  g.phase = 'play';
  sfx.click();
}

// --- gathering: one axe swing at a node or a wolf ---------------------------
export function swingAt(g, wx, wy) {
  const p = g.player;
  if (g.phase !== 'play' || p.swing > 0) return;
  const wolf = nearestWolf(g, wx, wy, 90);
  const node = wolf ? null : nearestNode(g, wx, wy, 80);
  if (!wolf && !node) return;
  if (wolf && dist(p.x, p.y, wolf.x, wolf.y) > CFG.gatherRange + 40) return;
  if (node && dist(p.x, p.y, node.x, node.y) > CFG.gatherRange + 40) return;
  p.swing = CFG.swingTime;
  p.swingTarget = wolf || node;
  p.face = (wolf || node).x >= p.x ? 1 : -1;
  sfx.swing();
}

function resolveSwing(g) {
  const p = g.player;
  const t = p.swingTarget;
  p.swingTarget = null;
  if (!t) return;
  if (t.hp !== undefined && t.kind && NODES[t.kind]) {
    // A resource node.
    t.hp -= 1;
    t.wobble = 0;
    if (t.kind === 'tree') { sfx.chop(); burst(g, t.x, t.y - 30, '#8a5a2b', 8, 90); }
    else if (t.kind === 'rock') { sfx.mine(); burst(g, t.x, t.y - 10, '#9aa0a6', 8, 90); }
    else if (t.kind === 'bush') { sfx.pick(); burst(g, t.x, t.y - 12, '#d94f5c', 8, 70); }
    else { sfx.pick(); burst(g, t.x, t.y - 8, '#7fae4e', 6, 70); }
    if (t.hp <= 0) {
      const def = NODES[t.kind];
      for (const [k, v] of Object.entries(def.yield)) g.inv[k] += v;
      g.gathered += 1;
      g.score += CFG.scorePerGather * vSum(def.yield);
      if (t.kind === 'tree') g.stats.chopped++;
      if (t.kind === 'rock') g.stats.mined++;
      if (t.kind === 'bush' || t.kind === 'grass') g.stats.picked++;
      t.respawn = 25;
      addFloater(g, t.x, t.y - 46, `+${fmtYield(def.yield)}`, '#ffe9a8');
      sfx.gather();
    }
  } else if (t.hp !== undefined) {
    // A wolf.
    t.hp -= CFG.axeDamage;
    t.flash = 0.15;
    t.x += (t.x - p.x) / Math.max(1, dist(t.x, t.y, p.x, p.y)) * 26;
    t.y += (t.y - p.y) / Math.max(1, dist(t.x, t.y, p.x, p.y)) * 26;
    sfx.hitWolf();
    burst(g, t.x, t.y, '#c94f4f', 10, 110);
    addFloater(g, t.x, t.y - 30, `-${CFG.axeDamage}`, '#ff8a7a');
    if (t.hp <= 0) killWolf(g, t);
  }
}
function vSum(y) { let s = 0; for (const v of Object.values(y)) s += v; return s; }
function fmtYield(y) {
  return Object.entries(y).map(([k, v]) => `${v} ${k}`).join(' ');
}

function killWolf(g, w) {
  g.wolves.splice(g.wolves.indexOf(w), 1);
  g.wolvesSlain += 1;
  g.score += CFG.scorePerWolf;
  g.inv.fibre += 2;
  burst(g, w.x, w.y, '#8b8f96', 16, 130);
  addFloater(g, w.x, w.y - 34, `Wolf down! +${CFG.scorePerWolf}  +2 fibre`, '#ffd27a');
  sfx.wolfDie();
}

// --- crafting: spend one resource to save another ---------------------------
export function craft(g, kind) {
  const p = g.player;
  if (g.phase !== 'play') return;
  const cost = CFG.costs[kind];
  for (const [k, v] of Object.entries(cost)) {
    if (g.inv[k] < v) { toast(g, `Need ${v} ${k} for ${kind} — you have ${g.inv[k]}`); sfx.denied(); return; }
  }
  for (const [k, v] of Object.entries(cost)) g.inv[k] -= v;
  const a = p.face >= 0 ? 0 : Math.PI;
  const bx = clamp(p.x + Math.cos(a) * 64, 70, CFG.worldW - 70);
  const by = clamp(p.y + Math.sin(a) * 64 + 26, 70, CFG.worldH - 70);
  const s = { kind, x: bx, y: by, hp: kind === 'wall' ? 60 : 100, lit: kind === 'campfire', born: g.time };
  g.structures.push(s);
  burst(g, bx, by, '#ffb347', 14, 100);
  addFloater(g, bx, by - 40, kind === 'campfire' ? 'Campfire lit!' : kind === 'wall' ? 'Wall raised!' : 'Shelter built!', '#ffe9a8');
  toast(g, CRAFT_LABELS[kind]);
  sfx.craft();
  if (kind === 'campfire') sfx.fire();
}

export function eatBerry(g) {
  const p = g.player;
  if (g.phase !== 'play') return;
  if (g.inv.berry <= 0) { toast(g, 'No berries — pick a berry bush (red dots)'); sfx.denied(); return; }
  if (p.hunger >= 99 && p.hp >= 99) { toast(g, 'Already full and healthy'); return; }
  g.inv.berry -= 1;
  p.hunger = clamp(p.hunger + CFG.berryHunger, 0, 100);
  p.hp = clamp(p.hp + CFG.berryHeal, 0, 100);
  addFloater(g, p.x, p.y - 40, `+${CFG.berryHunger} hunger  +${CFG.berryHeal} hp`, '#ff9fb0');
  sfx.eat();
}

// --- wolves -----------------------------------------------------------------
function spawnWolf(g) {
  const p = g.player;
  const edge = Math.floor(g.rng() * 4);
  let x, y;
  if (edge === 0) { x = range(g.rng, 100, CFG.worldW - 100); y = 80; }
  else if (edge === 1) { x = range(g.rng, 100, CFG.worldW - 100); y = CFG.worldH - 80; }
  else if (edge === 2) { x = 80; y = range(g.rng, 100, CFG.worldH - 100); }
  else { x = CFG.worldW - 80; y = range(g.rng, 100, CFG.worldH - 100); }
  // Never spawn on top of the player.
  if (dist(x, y, p.x, p.y) < 420) { x = clamp(p.x + (x < p.x ? -520 : 520), 70, CFG.worldW - 70); }
  g.wolves.push({ x, y, hp: CFG.wolfHp, speed: CFG.wolfSpeed * range(g.rng, 0.9, 1.15), atk: 0, flash: 0, phase: g.rng() * 6 });
  g.nightSpawned += 1;
}

function updateWolves(g, dt) {
  const p = g.player;
  const fire = nearestCampfire(g, p.x, p.y, CFG.wolfFearRadius + 60);
  for (const w of [...g.wolves]) {
    if (w.flash > 0) w.flash -= dt;
    if (w.atk > 0) w.atk -= dt;
    const d = dist(w.x, w.y, p.x, p.y);
    const fireD = fire ? dist(w.x, w.y, fire.x, fire.y) : Infinity;
    let tx = p.x, ty = p.y, speed = w.speed;
    if (fire && fireD < CFG.wolfFearRadius) {
      // Circle the campfire glow instead of charging through it.
      const a = Math.atan2(w.y - fire.y, w.x - fire.x) + dt * 0.9;
      tx = fire.x + Math.cos(a) * (CFG.wolfFearRadius + 12);
      ty = fire.y + Math.sin(a) * (CFG.wolfFearRadius + 12);
      speed = w.speed * 0.7;
    }
    const dx = tx - w.x, dy = ty - w.y, dd = Math.hypot(dx, dy) || 1;
    if (dd > 6) { w.x += (dx / dd) * speed * dt; w.y += (dy / dd) * speed * dt; }
    w.phase += dt * 9;
    // Walls block wolves: a wolf touching a wall chews it instead of passing.
    for (const s of g.structures) {
      if (s.kind !== 'wall') continue;
      if (dist(w.x, w.y, s.x, s.y) < 46) {
        s.hp -= 12 * dt;
        w.x -= (dx / dd) * speed * dt * 1.4;
        w.y -= (dy / dd) * speed * dt * 1.4;
        if (Math.floor(g.time * 2) !== Math.floor((g.time - dt) * 2)) burst(g, s.x, s.y - 10, '#a9803e', 3, 60);
      }
    }
    if (d < 44 && w.atk <= 0 && p.invuln <= 0) {
      w.atk = CFG.wolfAttackCd;
      p.hp -= CFG.wolfDamage;
      p.invuln = 0.7;
      burst(g, p.x, p.y, '#ff6a5e', 10, 120);
      addFloater(g, p.x, p.y - 42, `-${CFG.wolfDamage} hp`, '#ff8a7a');
      sfx.hurt();
      if (p.hp <= 0) { p.hp = 0; g.phase = 'over'; sfx.lose(); }
    }
  }
  g.structures = g.structures.filter((s) => s.hp > 0);
}

// --- the fixed-step heartbeat ------------------------------------------------
export function update(g, dt, keys) {
  if (g.phase !== 'play') return;
  const p = g.player;
  g.time += dt;
  g.dayT += dt;
  if (g.dayT >= CFG.dayLength) {
    g.dayT -= CFG.dayLength;
    g.day += 1;
    g.nightSpawned = 0;
    if (g.day >= CFG.winDay) {
      g.score += CFG.scorePerDay;
      g.phase = 'won';
      sfx.win();
      return;
    }
    g.score += CFG.scorePerDay;
    addFloater(g, p.x, p.y - 52, `Day ${g.day} — +${CFG.scorePerDay}`, '#ffe9a8');
    sfx.dawn();
  }
  const night = isNight(g);
  if (night && !g.wasNight) {
    sfx.dusk();
    toast(g, 'Night falls — wolves are coming. Stay near your campfire!');
    if (g.wolves.length === 0) sfx.howl();
    g.spawnQueue = Math.min(2 + g.day, 6);
  }
  if (!night && g.wasNight) toast(g, `Dawn of day ${g.day} — you survived the night!`);
  g.wasNight = night;
  if (night && g.spawnQueue > 0 && g.nightSpawned < 2 + g.day) {
    spawnWolf(g);
    g.spawnQueue -= 1;
  }

  // Movement (WASD / arrows), clamped to the island.
  let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  if (mx || my) {
    const len = Math.hypot(mx, my);
    p.vx = (mx / len) * CFG.playerSpeed;
    p.vy = (my / len) * CFG.playerSpeed;
    p.face = mx !== 0 ? Math.sign(mx) : p.face;
    p.walkPhase += dt * 11;
    p.moving = true;
  } else { p.vx = 0; p.vy = 0; p.moving = false; }
  p.x = clamp(p.x + p.vx * dt, 40, CFG.worldW - 40);
  p.y = clamp(p.y + p.vy * dt, 40, CFG.worldH - 40);
  // Keep out of the pond.
  const pd = dist(p.x, p.y, g.pond.x, g.pond.y);
  const pr = Math.hypot((p.x - g.pond.x) / g.pond.rx, (p.y - g.pond.y) / g.pond.ry);
  if (pr < 1) {
    const a = Math.atan2(p.y - g.pond.y, p.x - g.pond.x);
    p.x = g.pond.x + Math.cos(a) * g.pond.rx;
    p.y = g.pond.y + Math.sin(a) * g.pond.ry;
  }
  void pd;

  // Swing resolution.
  if (p.swing > 0) {
    p.swing -= dt;
    if (p.swing <= 0) { p.swing = 0; resolveSwing(g); }
  }
  if (p.invuln > 0) p.invuln -= dt;

  // Hunger: eat or starve — the trade at the heart of the game.
  p.hunger = clamp(p.hunger - CFG.hungerDrain * dt, 0, 100);
  if (p.hunger <= 0) {
    p.hp -= CFG.starveDps * dt;
    if (Math.floor(g.time) !== Math.floor(g.time - dt)) addFloater(g, p.x, p.y - 42, 'Starving!', '#ff8a7a');
    if (p.hp <= 0) { p.hp = 0; g.phase = 'over'; sfx.lose(); }
  }
  // Warmth heals: campfire by day, shelter at night.
  const fire = nearestCampfire(g, p.x, p.y, 150);
  const shelter = g.structures.find((s) => s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < 130);
  if (fire) p.hp = clamp(p.hp + CFG.campfireHeal * dt, 0, 100);
  if (shelter && night) p.hp = clamp(p.hp + CFG.shelterHeal * dt, 0, 100);

  // Nodes regrow a day after being harvested.
  for (const n of g.nodes) {
    if (n.hp <= 0) {
      n.respawn -= dt;
      if (n.respawn <= 0) { n.hp = n.maxHp; n.wobble = 0; }
    }
  }

  updateWolves(g, dt);

  // Particles and floaters.
  for (const pt of g.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.96; pt.vy *= 0.96; }
  g.particles = g.particles.filter((pt) => pt.t < pt.life);
  for (const f of g.floaters) { f.t += dt; f.y -= 26 * dt; }
  g.floaters = g.floaters.filter((f) => f.t < 1.4);
  if (g.messageT > 0) g.messageT -= dt;
}
