// Ember Isle — quick live play-test in headless Chrome (no screenshots).
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright');

const browser = await chromium.launch({
  executablePath: '/home/hatch/workspace/makefun/shot-tool/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto('http://localhost:8086/index.html?seed=20261201', { waitUntil: 'load', timeout: 20000 });
await page.waitForTimeout(800);
const state = (expr) => page.evaluate(expr);
const checks = [];
const check = (name, ok) => { checks.push(`${ok ? 'PASS' : 'FAIL'} ${name}`); };

// 1. Title shows, then Enter starts.
check('title phase', (await state(`window.__game.phase`)) === 'title');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
check('play after Enter', (await state(`window.__game.phase`)) === 'play');

// 2. Movement: hold D, x increases.
const x0 = await state(`window.__game.player.x`);
await page.keyboard.down('KeyD');
await page.waitForTimeout(1400);
await page.keyboard.up('KeyD');
const x1 = await state(`window.__game.player.x`);
check(`move right x ${x0.toFixed(0)}->${x1.toFixed(0)}`, x1 > x0 + 30);

// 3. Gather: teleport next to a tree via state, click on it until it falls.
await state(`(() => { const g = window.__game; const t = g.nodes.find(n => n.kind==='tree' && n.hp>0); g.player.x = t.x - 60; g.player.y = t.y; window.__tree = t; })()`);
for (let i = 0; i < 5; i++) {
  const t = await state(`({x: window.__tree.x, y: window.__tree.y})`);
  // Convert world -> screen: camera follows player.
  const s = await state(`(() => { const g = window.__game; const cx = Math.max(0, Math.min(2400-1280, g.player.x-640)); const cy = Math.max(0, Math.min(1800-720, g.player.y-360)); return {x: window.__tree.x-cx, y: window.__tree.y-cy}; })()`);
  await page.mouse.click(s.x, s.y);
  await page.waitForTimeout(1400);
}
const wood = await state(`window.__game.inv.wood`);
check(`chop tree -> wood=${wood}`, wood >= 2);
check('gathered count > 0', (await state(`window.__game.gathered`)) > 0);

// 4. Craft campfire: give resources, press 1.
await state(`(() => { const g = window.__game; g.inv.wood = 10; g.inv.stone = 10; })()`);
await page.keyboard.press('Digit1');
await page.waitForTimeout(200);
check('campfire crafted', (await state(`window.__game.structures.some(s => s.kind==='campfire')`)) === true);
check('campfire cost paid', (await state(`window.__game.inv.wood`)) === 5);

// 5. Eat berry.
await state(`(() => { const g = window.__game; g.inv.berry = 2; g.player.hunger = 50; })()`);
await page.keyboard.press('KeyE');
await page.waitForTimeout(150);
check('eat berry hunger 50->76', (await state(`Math.round(window.__game.player.hunger)`)) === 76);

// 6. Wolf fight: spawn a wolf next to player, swing with Space until dead.
await state(`(() => { const g = window.__game; const p = g.player; g.wolves.push({x: p.x+70, y: p.y, hp: 52, speed: 0, atk: 0, flash: 0, phase: 0}); })()`);
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(1400);
}
check('wolf slain', (await state(`window.__game.wolvesSlain`)) >= 1);

// 7. Pause / resume.
await page.keyboard.press('KeyP');
await page.waitForTimeout(150);
check('paused', (await state(`window.__game.phase`)) === 'paused');
await page.keyboard.press('KeyP');
await page.waitForTimeout(150);
check('resumed', (await state(`window.__game.phase`)) === 'play');

// 8. Game over + restart via R.
await state(`(() => { const g = window.__game; g.player.hp = 1; g.player.hunger = 0; })()`);
await page.waitForTimeout(4000);
check('game over on starve', (await state(`window.__game.phase`)) === 'over');
await page.keyboard.press('KeyR');
await page.waitForTimeout(200);
check('restart to play', (await state(`window.__game.phase`)) === 'play');
check('hp reset 100', (await state(`window.__game.player.hp`)) === 100);

console.log(checks.join('\n'));
console.log('ERRORS:', JSON.stringify(errors));
await browser.close();
