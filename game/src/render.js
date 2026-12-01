// Ember Isle — all drawing: island, day/night light, creatures, HUD, screens.
import { CFG } from './config.js';
import { clamp, lerp } from './random.js';
import { dayFrac, daylight, isNight } from './world.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cameraFor(g) {
  const p = g.player;
  // On the big overlay screens (title / game over / victory) the panel covers
  // the centre, so shift the view down: the survivor and camp sit below it.
  const yOff = (g.phase === 'title' || g.phase === 'won' || g.phase === 'over') ? 240 : 0;
  return {
    x: clamp(p.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW),
    y: clamp(p.y - yOff - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH),
  };
}

export function render(ctx, g) {
  const W = CFG.viewW, H = CFG.viewH;
  const p = g.player;
  const { x: camX, y: camY } = cameraFor(g);
  ctx.save();
  ctx.translate(-camX, -camY);
  drawGround(ctx, g, camX, camY);
  drawPond(ctx, g);
  drawStructures(ctx, g);
  drawNodes(ctx, g);
  drawWolves(ctx, g);
  drawPlayer(ctx, g);
  drawParticles(ctx, g);
  drawFloaters(ctx, g);
  ctx.restore();
  drawNight(ctx, g);
  drawHUD(ctx, g);
  if (g.phase === 'title') drawTitle(ctx, g);
  if (g.phase === 'paused') drawPaused(ctx, g);
  if (g.phase === 'over') drawOver(ctx, g, false);
  if (g.phase === 'won') drawOver(ctx, g, true);
}

function drawGround(ctx, g, camX, camY) {
  // Meadow gradient + mottled grass patches, cached per frame by camera tile.
  const grad = ctx.createLinearGradient(0, 0, 0, CFG.worldH);
  grad.addColorStop(0, '#4c8a3f');
  grad.addColorStop(0.55, '#3f7a3a');
  grad.addColorStop(1, '#356b31');
  ctx.fillStyle = grad;
  ctx.fillRect(camX, camY, CFG.viewW, CFG.viewH);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 40; i++) {
    const x = ((i * 397) % CFG.worldW), y = ((i * 631) % CFG.worldH);
    ctx.beginPath(); ctx.ellipse(x, y, 120, 60, (i % 5) * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // Treeline border: a dense forest ring around the island edge.
  ctx.fillStyle = '#2c5c28';
  for (let x = 20; x < CFG.worldW; x += 46) {
    treeShape(ctx, x, 26, 1.05, 0); treeShape(ctx, x + 20, CFG.worldH - 26, 1.05, 0);
  }
  for (let y = 60; y < CFG.worldH; y += 46) {
    treeShape(ctx, 26, y, 1.05, 0); treeShape(ctx, CFG.worldW - 26, y + 20, 1.05, 0);
  }
  // Seeded flowers and pebbles.
  for (const d of g.decor) {
    if (d.x < camX - 20 || d.x > camX + CFG.viewW + 20 || d.y < camY - 20 || d.y > camY + CFG.viewH + 20) continue;
    if (d.kind === 'flower') {
      ctx.fillStyle = ['#ffd76e', '#ff9fb0', '#ffffff'][Math.floor(d.hue * 3)];
      ctx.beginPath(); ctx.arc(d.x, d.y, d.s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2f6b2a';
      ctx.fillRect(d.x - 1, d.y, 2, 6);
    } else {
      ctx.fillStyle = 'rgba(90,90,90,0.5)';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.s + 2, d.s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawPond(ctx, g) {
  const { x, y, rx, ry } = g.pond;
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.ellipse(x, y, rx + 12, ry + 10, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(x, y, 10, x, y, rx);
  grad.addColorStop(0, '#6fc3e8');
  grad.addColorStop(1, '#2f7fb5');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x - 20, y - 8, rx * 0.55, ry * 0.4, 0, 0.2, 2.4); ctx.stroke();
  ctx.fillStyle = '#1d5c86';
  ctx.font = 'italic 15px "Trebuchet MS", sans-serif';
  ctx.fillText('Mudskipper Pond', x - 62, y + 4);
}

function treeShape(ctx, x, y, s, wobble) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(wobble) * 0.03);
  ctx.scale(s, s);
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(-4, -6, 8, 22);
  ctx.fillStyle = '#2e6b2a';
  ctx.beginPath(); ctx.arc(0, -18, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f8a37';
  ctx.beginPath(); ctx.arc(-8, -26, 14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(9, -25, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#57a34b';
  ctx.beginPath(); ctx.arc(-4, -32, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawNodes(ctx, g) {
  for (const n of g.nodes) {
    if (n.hp <= 0) {
      // A harvested stump / empty bush patch regrows.
      ctx.fillStyle = n.kind === 'tree' ? '#7a5a34' : 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y + 8, 16 * n.s, 7 * n.s, 0, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const wob = Math.sin(n.wobble) * (n.hp < n.maxHp ? 0.12 : 0.02);
    if (n.kind === 'tree') treeShape(ctx, n.x, n.y, n.s, n.wobble + wob * 8);
    else if (n.kind === 'rock') {
      ctx.fillStyle = '#8d9299';
      ctx.beginPath(); ctx.ellipse(n.x, n.y, 26 * n.s, 19 * n.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b7bcc2';
      ctx.beginPath(); ctx.ellipse(n.x - 6, n.y - 7, 14 * n.s, 9 * n.s, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d7278';
      ctx.beginPath(); ctx.ellipse(n.x + 8, n.y + 4, 9 * n.s, 6 * n.s, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = '#2e6b2a';
      ctx.beginPath(); ctx.arc(n.x - 10, n.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x + 10, n.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x, n.y - 8, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e14b5c';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + n.wobble;
        ctx.beginPath(); ctx.arc(n.x + Math.cos(a) * 11, n.y - 6 + Math.sin(a) * 8, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#8fbf5a';
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(n.x + i * 8, n.y + 8);
        ctx.quadraticCurveTo(n.x + i * 8 - 4, n.y - 8, n.x + i * 8 - 8, n.y - 16);
        ctx.stroke();
      }
    }
    if (n.hp < n.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(n.x - 18, n.y - 52, 36, 5);
      ctx.fillStyle = '#ffd76e';
      ctx.fillRect(n.x - 18, n.y - 52, 36 * (n.hp / n.maxHp), 5);
    }
  }
}

function drawStructures(ctx, g) {
  for (const s of g.structures) {
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7d838a';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 13, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#6b4a26';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 8); ctx.lineTo(s.x + 14, s.y - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x + 14, s.y + 8); ctx.lineTo(s.x - 14, s.y - 6); ctx.stroke();
      const fl = 1 + Math.sin(g.time * 9 + s.x) * 0.18;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y);
      ctx.quadraticCurveTo(s.x - 8, s.y - 34 * fl, s.x, s.y - 40 * fl);
      ctx.quadraticCurveTo(s.x + 8, s.y - 34 * fl, s.x + 12, s.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd76e';
      ctx.beginPath();
      ctx.moveTo(s.x - 7, s.y);
      ctx.quadraticCurveTo(s.x - 4, s.y - 20 * fl, s.x, s.y - 24 * fl);
      ctx.quadraticCurveTo(s.x + 4, s.y - 20 * fl, s.x + 7, s.y);
      ctx.closePath(); ctx.fill();
      // Warm glow on the ground.
      const glow = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, 150);
      glow.addColorStop(0, 'rgba(255,170,60,0.28)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(s.x, s.y, 150, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'wall') {
      ctx.fillStyle = '#8a5a2b';
      for (let i = -1; i <= 1; i++) {
        ctx.fillRect(s.x + i * 15 - 6, s.y - 34, 12, 62);
        ctx.fillStyle = '#a9743a';
        ctx.fillRect(s.x + i * 15 - 6, s.y - 34, 12, 8);
        ctx.fillStyle = '#8a5a2b';
      }
      ctx.fillStyle = '#6b4a26';
      ctx.fillRect(s.x - 24, s.y - 20, 48, 6);
      ctx.fillRect(s.x - 24, s.y + 4, 48, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(s.x - 22, s.y - 44, 44, 4);
      ctx.fillStyle = '#ffd76e';
      ctx.fillRect(s.x - 22, s.y - 44, 44 * clamp(s.hp / 60, 0, 1), 4);
    } else {
      // Shelter: a leaf-thatched A-frame tent.
      ctx.fillStyle = '#5d3f1e';
      ctx.fillRect(s.x - 34, s.y + 12, 68, 8);
      ctx.fillStyle = '#3f8a37';
      ctx.beginPath();
      ctx.moveTo(s.x - 36, s.y + 14);
      ctx.lineTo(s.x, s.y - 42);
      ctx.lineTo(s.x + 36, s.y + 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#57a34b';
      ctx.beginPath();
      ctx.moveTo(s.x - 26, s.y + 12);
      ctx.lineTo(s.x, s.y - 30);
      ctx.lineTo(s.x + 26, s.y + 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1d2a18';
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y + 14);
      ctx.lineTo(s.x, s.y - 12);
      ctx.lineTo(s.x + 12, s.y + 14);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawWolves(ctx, g) {
  for (const w of g.wolves) {
    const bob = Math.sin(w.phase) * 2;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    const dir = w.x < g.player.x ? 1 : -1;
    ctx.scale(dir, 1);
    if (w.flash > 0) ctx.globalAlpha = 0.55;
    // Body, head, ears, tail, legs.
    ctx.fillStyle = '#6f747c';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(26, -6, 13, 10, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a5e66';
    ctx.beginPath(); ctx.moveTo(18, -14); ctx.lineTo(22, -26); ctx.lineTo(27, -13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(28, -14); ctx.lineTo(33, -25); ctx.lineTo(37, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a5e66';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-24, -2); ctx.quadraticCurveTo(-36, -12, -30, -22); ctx.stroke();
    ctx.strokeStyle = '#4a4e55';
    ctx.lineWidth = 4;
    const lp = Math.sin(w.phase) * 5;
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-14 + lp, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(12 - lp, 18); ctx.stroke();
    // Snout + glowing eyes — the threat reads at night.
    ctx.fillStyle = '#3f434a';
    ctx.beginPath(); ctx.ellipse(38, -4, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    const eyeGlow = isNight(g) ? '#ffe066' : '#ffd76e';
    ctx.fillStyle = eyeGlow;
    ctx.beginPath(); ctx.arc(28, -9, 2.6, 0, Math.PI * 2); ctx.fill();
    if (isNight(g)) {
      ctx.fillStyle = 'rgba(255,224,102,0.35)';
      ctx.beginPath(); ctx.arc(28, -9, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Wolf health bar when hurt.
    if (w.hp < CFG.wolfHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(w.x - 20, w.y - 34, 40, 5);
      ctx.fillStyle = '#ff6a5e';
      ctx.fillRect(w.x - 20, w.y - 34, 40 * (w.hp / CFG.wolfHp), 5);
    }
  }
}

function drawPlayer(ctx, g) {
  const p = g.player;
  if (g.phase === 'over') return;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(g.time * 2) * 1.2;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  if (p.invuln > 0 && Math.floor(g.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  const dir = p.face;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 20 + bob, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Legs.
  const lp = p.moving ? Math.sin(p.walkPhase) * 7 : 0;
  ctx.strokeStyle = '#3a4a6b';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-4 + lp, 18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, 2); ctx.lineTo(5 - lp, 18); ctx.stroke();
  // Body: green ranger tunic.
  ctx.fillStyle = '#3f7a3a';
  rr(ctx, -12, -16, 24, 22, 7); ctx.fill();
  ctx.fillStyle = '#2e5c28';
  ctx.fillRect(-12, -2, 24, 4);
  // Arms + axe (swings when gathering/fighting).
  const swing = p.swing > 0 ? (1 - p.swing / CFG.swingTime) * Math.PI * 0.9 : 0;
  ctx.save();
  ctx.translate(dir * 10, -8);
  ctx.rotate(dir * (0.5 + swing));
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dir * 20, -8); ctx.stroke();
  ctx.fillStyle = '#b7bcc2';
  ctx.beginPath(); ctx.moveTo(dir * 20, -14); ctx.lineTo(dir * 30, -8); ctx.lineTo(dir * 20, -2); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#e8b88a';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-dir * 10, -8); ctx.lineTo(-dir * 15, 2); ctx.stroke();
  // Head + ranger hat.
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath(); ctx.arc(0, -26, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d3f1e';
  ctx.beginPath(); ctx.arc(0, -28, 10, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-15, -30, 30, 4);
  ctx.fillStyle = '#1d2a18';
  ctx.beginPath(); ctx.arc(dir * 4, -26, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, g) {
  for (const pt of g.particles) {
    ctx.globalAlpha = 1 - pt.t / pt.life;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, g) {
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const f of g.floaters) {
    ctx.globalAlpha = 1 - f.t / 1.4;
    ctx.fillStyle = '#000';
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawNight(ctx, g) {
  const dl = daylight(g);
  if (dl >= 0.98 && g.phase !== 'title') return;
  const f = dayFrac(g);
  // Sun / moon arc across the sky strip (drawn in screen space, top area).
  const sunX = 90 + (f / 1) * (CFG.viewW - 180);
  const sunY = 66 - Math.sin(f * Math.PI) * 34;
  if (!isNight(g)) {
    ctx.fillStyle = 'rgba(255,214,110,0.9)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,110,0.25)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 32, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(235,240,255,0.9)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,210,240,0.5)';
    ctx.beginPath(); ctx.arc(sunX - 5, sunY - 3, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 24; i++) {
      const sx = (i * 173) % CFG.viewW, sy = (i * 97) % 130 + 8;
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(g.time + i);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Darkness overlay: warm dusk tint, then deep blue night.
  const nightA = (1 - dl) * 0.5;
  if (nightA > 0.01) {
    ctx.fillStyle = f > 0.5 && f < 0.62
      ? `rgba(80,40,90,${nightA * 0.7})`
      : `rgba(8,16,52,${nightA})`;
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    // Campfire light punches a hole in the dark (screen-space, approximate).
    const p = g.player;
    const { x: camX, y: camY } = cameraFor(g);
    for (const s of g.structures) {
      if (s.kind !== 'campfire') continue;
      const sx = s.x - camX, sy = s.y - camY;
      const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 190);
      glow.addColorStop(0, 'rgba(255,180,70,0.30)');
      glow.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx, sy, 190, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x - 2, y - 2, w + 4, h + 4, 5); ctx.fill();
  ctx.fillStyle = '#222';
  rr(ctx, x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) { rr(ctx, x, y, Math.max(6, w * clamp(frac, 0, 1)), h, 4); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 4);
}

function drawHUD(ctx, g) {
  const p = g.player;
  // Top-left: health + hunger.
  ctx.save();
  bar(ctx, 16, 14, 220, 18, p.hp / 100, p.hp > 30 ? '#e14b4b' : '#ff2e2e', `♥ ${Math.ceil(p.hp)}`);
  bar(ctx, 16, 38, 220, 18, p.hunger / 100, p.hunger > 25 ? '#f2a541' : '#ff7a1a', `🍗 ${Math.ceil(p.hunger)}`);
  // Top-centre: day + time-of-day dial.
  const f = dayFrac(g);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, CFG.viewW / 2 - 150, 12, 300, 44, 10); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${g.day}  ·  ${isNight(g) ? '🌙 NIGHT' : '☀️ DAY'}`, CFG.viewW / 2, 32);
  ctx.fillStyle = '#3a2f18';
  rr(ctx, CFG.viewW / 2 - 130, 40, 260, 8, 4); ctx.fill();
  ctx.fillStyle = isNight(g) ? '#8fa8e8' : '#ffd76e';
  rr(ctx, CFG.viewW / 2 - 130, 40, 260 * f, 8, 4); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(CFG.viewW / 2 - 130 + 260 * f, 44, 6, 0, Math.PI * 2); ctx.fill();
  // Top-right: score + wolves.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, CFG.viewW - 236, 12, 220, 44, 10); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.fillText(`SCORE ${g.score}`, CFG.viewW - 30, 31);
  ctx.fillStyle = '#cfe8c9';
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText(`🐺 slain ${g.wolvesSlain}  ·  gathered ${g.gathered}`, CFG.viewW - 30, 49);
  ctx.textAlign = 'left';
  // Bottom: inventory bar + craft hints.
  const inv = g.inv;
  const items = [
    ['🪵', 'Wood', inv.wood, '#8a5a2b'],
    ['🪨', 'Stone', inv.stone, '#9aa0a6'],
    ['🫐', 'Berries', inv.berry, '#d94f5c'],
    ['🌾', 'Fibre', inv.fibre, '#7fae4e'],
  ];
  let bx = 16;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, 12, CFG.viewH - 58, 560, 46, 10); ctx.fill();
  for (const [icon, name, count, color] of items) {
    ctx.fillStyle = color;
    rr(ctx, bx, CFG.viewH - 50, 128, 30, 6); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.fillText(`${icon} ${name} ${count}`, bx + 8, CFG.viewH - 29);
    bx += 136;
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText('1 Campfire (5🪵 3🪨)   2 Wall (4🪵)   3 Shelter (8🪵 4🪨)   E Eat berry', 584, CFG.viewH - 30);
  // Toast message.
  if (g.messageT > 0 && g.message) {
    ctx.globalAlpha = clamp(g.messageT, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const w = ctx.measureText(g.message).width + 28;
    rr(ctx, CFG.viewW / 2 - w / 2, CFG.viewH - 108, w, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.message, CFG.viewW / 2, CFG.viewH - 88);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  // Low-health vignette.
  if (p.hp < 30 && g.phase === 'play') {
    const a = (0.3 - p.hp / 100) * (0.6 + 0.4 * Math.sin(g.time * 5));
    ctx.strokeStyle = `rgba(200,20,20,${clamp(a, 0, 0.45)})`;
    ctx.lineWidth = 26;
    ctx.strokeRect(0, 0, CFG.viewW, CFG.viewH);
  }
  ctx.restore();
}

function panel(ctx, title, lines, accent, h) {
  const ph = h || 400;
  const py = 150 + (400 - ph) / 2;
  ctx.fillStyle = 'rgba(8,20,12,0.82)';
  rr(ctx, CFG.viewW / 2 - 330, py, 660, ph, 18); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  rr(ctx, CFG.viewW / 2 - 330, py, 660, ph, 18); ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, CFG.viewW / 2, py + 66);
  ctx.font = '17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e8f2e0';
  lines.forEach((ln, i) => ctx.fillText(ln, CFG.viewW / 2, py + 112 + i * 30));
  ctx.textAlign = 'left';
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(6,18,10,0.45)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  // Compact top panel so the survivor, campfire and wolf show below it.
  const px = CFG.viewW / 2 - 350, py = 92, pw = 700, ph = 330;
  ctx.fillStyle = 'rgba(8,20,12,0.85)';
  rr(ctx, px, py, pw, ph, 18); ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  rr(ctx, px, py, pw, ph, 18); ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔥 EMBER ISLE', CFG.viewW / 2, py + 64);
  ctx.font = '16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e8f2e0';
  const lines = [
    'A 2D survival game — gather by day, survive the wolves by night.',
    'Chop trees, mine stone, pick berries. Craft a campfire,',
    'walls and a shelter. Eat berries when hunger bites.',
    'Survive to the dawn of Day 4 to win.',
    '',
    'WASD / arrows — move      Click — chop · mine · pick · fight',
    'E — eat a berry      1 campfire · 2 wall · 3 shelter',
    '',
    'PRESS ENTER OR CLICK TO START',
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, CFG.viewW / 2, py + 106 + i * 26));
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,18,10,0.6)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  panel(ctx, '⏸ PAUSED', [
    'The island waits. The wolves do not — not for long.',
    '',
    'P / Esc — resume      M — sound      R — restart',
  ], '#8fa8e8');
}

function drawOver(ctx, g, won) {
  ctx.fillStyle = won ? 'rgba(20,40,10,0.55)' : 'rgba(30,6,6,0.6)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  const inv = g.inv;
  panel(ctx, won ? '🌅 SURVIVED DAY 3!' : '💀 GAME OVER', won ? [
    `You made it to the dawn of Day ${g.day} on Ember Isle.`,
    `Score ${g.score}  ·  Days survived ${g.day - 1}  ·  Wolves slain ${g.wolvesSlain}`,
    `Stockpile: ${inv.wood} wood · ${inv.stone} stone · ${inv.berry} berries · ${inv.fibre} fibre`,
    '',
    'Your shelter and campfire stand against the night.',
    '',
    'PRESS R TO PLAY AGAIN',
  ] : [
    `The island claimed you on Day ${g.day}.`,
    `Score ${g.score}  ·  Wolves slain ${g.wolvesSlain}  ·  Gathered ${g.gathered}`,
    '',
    'Tip: build a campfire before nightfall — wolves fear its light,',
    'and eat berries before hunger starts eating you.',
    '',
    'PRESS R TO PLAY AGAIN',
  ], won ? '#ffd76e' : '#ff6a5e', 340);
}
