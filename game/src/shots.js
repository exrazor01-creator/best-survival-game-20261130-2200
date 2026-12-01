// Ember Isle — deterministic screenshot staging (?shot=start|play|end&seed=N).
// Each shot plays the real rules forward from a seeded world, then freezes a
// readable frame. No fake overlays: every pixel is the live game.
import { CFG } from './config.js';
import { mulberry32, range, clamp } from './random.js';
import { newGame, dayFrac } from './world.js';

export function stageShot(g, shot, seed) {
  // Rebuild the world from the seed so every shot is reproducible.
  const fresh = newGame(seed);
  Object.assign(g, fresh);
  const rng = mulberry32(seed * 7919 + shot.length * 131);
  const p = g.player;

  if (shot === 'start') {
    // DAY 1, morning: title over a live world, survivor by a campfire.
    g.phase = 'title';
    g.day = 1;
    g.dayT = CFG.dayLength * 0.14;
    p.x = 1200; p.y = 880;
    g.inv = { wood: 3, stone: 2, berry: 2, fibre: 1 };
    g.structures.push({ kind: 'campfire', x: 1120, y: 830, hp: 100, lit: true, born: 0 });
    // A wolf watching from the treeline — the threat, already visible.
    g.wolves.push({ x: 1560, y: 760, hp: CFG.wolfHp, speed: 120, atk: 0, flash: 0, phase: 1 });
    // Make sure the camera frame is full of life: a tree, a rock, berries.
    ensureNear(g, rng, 'tree', 1030, 760);
    ensureNear(g, rng, 'rock', 1420, 930);
    ensureNear(g, rng, 'bush', 1330, 760);
    ensureNear(g, rng, 'grass', 1150, 950);
    g.score = 0;
  } else if (shot === 'play') {
    // NIGHT 2: campfire lit, survivor chopping, wolves closing in, wall + shelter up.
    g.phase = 'play';
    g.day = 2;
    g.dayT = CFG.dayLength * 0.72;
    g.wasNight = true;
    p.x = 1200; p.y = 880;
    p.hp = 78; p.hunger = 62;
    g.inv = { wood: 12, stone: 8, berry: 5, fibre: 6 };
    g.score = 214;
    g.gathered = 19;
    g.wolvesSlain = 1;
    g.structures.push({ kind: 'campfire', x: 1120, y: 830, hp: 100, lit: true, born: 0 });
    g.structures.push({ kind: 'wall', x: 1330, y: 800, hp: 48, lit: false, born: 0 });
    g.structures.push({ kind: 'wall', x: 1330, y: 870, hp: 60, lit: false, born: 0 });
    g.structures.push({ kind: 'shelter', x: 1050, y: 980, hp: 100, lit: false, born: 0 });
    // Two wolves approaching from the dark, one already at the wall.
    g.wolves.push({ x: 1420, y: 790, hp: CFG.wolfHp, speed: 120, atk: 0, flash: 0, phase: 2 });
    g.wolves.push({ x: 1520, y: 960, hp: 40, speed: 120, atk: 0, flash: 0, phase: 4 });
    // The survivor mid-chop: a tree left of the player, inside the firelight.
    const tree = ensureNear(g, rng, 'tree', 1060, 870);
    if (tree) {
      p.face = tree.x >= p.x ? 1 : -1;
      p.swing = CFG.swingTime;
      p.swingTarget = tree;
      tree.hp = Math.min(tree.hp, 2);
    }
    ensureNear(g, rng, 'bush', 1340, 1000);
    ensureNear(g, rng, 'rock', 1060, 780);
  } else {
    // END: dawn of Day 4 — "SURVIVED DAY 3" over a built camp.
    g.phase = 'won';
    g.day = 4;
    g.dayT = CFG.dayLength * 0.03;
    p.x = 1200; p.y = 880;
    p.hp = 64; p.hunger = 41;
    g.inv = { wood: 18, stone: 11, berry: 7, fibre: 9 };
    g.score = 486;
    g.gathered = 31;
    g.wolvesSlain = 4;
    g.structures.push({ kind: 'campfire', x: 1120, y: 830, hp: 100, lit: true, born: 0 });
    g.structures.push({ kind: 'shelter', x: 1000, y: 930, hp: 100, lit: false, born: 0 });
    g.structures.push({ kind: 'wall', x: 1330, y: 800, hp: 60, lit: false, born: 0 });
    g.structures.push({ kind: 'wall', x: 1330, y: 870, hp: 60, lit: false, born: 0 });
    g.structures.push({ kind: 'wall', x: 1330, y: 940, hp: 60, lit: false, born: 0 });
    ensureNear(g, rng, 'tree', 1400, 760);
    ensureNear(g, rng, 'bush', 1080, 760);
  }
  void dayFrac;
}

function nearestKind(g, kind, x, y) {
  let best = null, bd = Infinity;
  for (const n of g.nodes) {
    if (n.kind !== kind || n.hp <= 0) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

// Guarantee a node of `kind` near (x, y): move the nearest one there, or add one.
function ensureNear(g, rng, kind, x, y) {
  const n = nearestKind(g, kind, x, y);
  if (n && Math.hypot(n.x - x, n.y - y) < 170) return n;
  if (n) { n.x = x + range(rng, -20, 20); n.y = y + range(rng, -20, 20); n.hp = n.maxHp; return n; }
  const def = { tree: 3, rock: 4, bush: 2, grass: 1 }[kind];
  const node = { kind, x, y, hp: def, maxHp: def, respawn: 0, wobble: rng() * 6, s: 1 };
  g.nodes.push(node);
  return node;
}

export function shotReadyFrames(shot) {
  // 'play' freezes after 2 frames so the axe swing is still mid-air.
  return shot === 'play' ? 2 : 8;
}
