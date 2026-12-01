// Ember Isle — entry hand-in for make.fun best-survival-game-20261130-2200.
//
// Written for this entry (Node 22, standard library only). The game is the
// static game/ folder beside this file: a top-down 2D survival game that runs
// offline in a desktop browser (game/index.html + ES modules, no library, no
// network request). This program copies game/ and screenshots/ into /output
// (or $MAKEFUN_OUTPUT_DIR locally) and writes /output/dossier.json, the
// summary the judge reads, using the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   Serve it locally: node serve.ts, then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the scorer's reference gate: text budget shapes the dossier;
// the rest refuse an entry the scorer would refuse (too many / too large
// screenshots, a game/ tree over 993 files or 48 MiB, a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(reportRefusals(out, caps, err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// --- refusal report: every reason buildDossier would refuse, in plain lines ---
//
// buildDossier stops at its first refusal; this walks the same trees and lists
// all of them, so one local run shows everything to fix before submitting.

function isDir(path: string): boolean {
  try { return lstatSync(path).isDirectory(); } catch { return false; }
}

function listDir(path: string, shown: string, found: string[]) {
  try { return readdirSync(path, { withFileTypes: true }); }
  catch { found.push(`dossier: ${shown} cannot be read`); return []; }
}

function checkGameTree(dir: string, caps: DossierCaps, found: string[]): void {
  const tree = join(dir, 'game');
  const fmt = (v: number) => v.toLocaleString('en-US');
  if (!isDir(tree)) {
    found.push('dossier: game/ is missing or not a directory (static files, index.html at its root)');
    return;
  }
  const files: { path: string; bytes: number }[] = [];
  const dirs: string[] = [];
  let entries = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const e of listDir(rel === '' ? tree : join(tree, rel), shown, found)) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries++;
      const full = join(tree, path);
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      const st = lstatSync(full);
      if (st.isDirectory()) { dirs.push(path); stack.push(path); }
      else if (st.isFile()) files.push({ path, bytes: st.size });
      else found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  }
  if (entries > (caps.game_max_files ?? Infinity)) {
    found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files!)})`);
  }
  const total = files.reduce((s, f) => s + f.bytes, 0);
  if (total > (caps.game_max_bytes ?? Infinity)) {
    const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`).join(', ');
    found.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes!)}); the largest: ${biggest}`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (dirs.includes('index.html')) found.push('dossier: game/index.html is a directory, not the page');
  else if (!index) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
}

function checkScreenshots(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const fmt = (v: number) => v.toLocaleString('en-US');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const shots = listDir(shotsDir, 'screenshots/', found)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    if (lstatSync(path).size > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(path).size)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
  }
}

function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  try { checkGameTree(dir, caps, found); } catch { /* buildDossier's words below still apply */ }
  try { checkScreenshots(dir, caps, found); } catch { /* same */ }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
