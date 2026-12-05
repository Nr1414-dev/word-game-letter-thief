// Letter Thief — make.fun entry program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its classic scripts, no library
// and no network request). This program copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- Guards: refuse a broken entry before anything is copied. These only
// read the source tree; on a good entry they change nothing about the
// output (the guarded run writes byte-identical files to the unguarded one).

// Guard 1: game/index.html must exist and be at most 1 MiB (the gate cap).
function guardIndexHtml(): void {
  const index = join(here, 'game', 'index.html');
  let size: number;
  try {
    size = statSync(index).size;
  } catch {
    console.error('main.ts: refusing: game/index.html is missing');
    process.exit(1);
  }
  if (size! > INDEX_HTML_MAX_BYTES) {
    console.error(`main.ts: refusing: game/index.html is ${size!.toLocaleString('en-US')} bytes (max ${INDEX_HTML_MAX_BYTES.toLocaleString('en-US')})`);
    process.exit(1);
  }
}

// Guard 2: every screenshot must be at most 256 KiB (the gate cap).
const SHOT_MAX_BYTES = 262144;
function guardScreenshots(): void {
  const dir = join(here, 'screenshots');
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    console.error('main.ts: refusing: screenshots/ is missing');
    process.exit(1);
  }
  for (const name of names!) {
    const size = statSync(join(dir, name)).size;
    if (size > SHOT_MAX_BYTES) {
      console.error(`main.ts: refusing: screenshots/${name} is ${size.toLocaleString('en-US')} bytes (max ${SHOT_MAX_BYTES.toLocaleString('en-US')})`);
      process.exit(1);
    }
  }
}

// Guard 3: game/ in total must be at most 48 MiB (the gate cap).
function guardGameTotal(): void {
  let total = 0;
  const stack = [join(here, 'game')];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) total += statSync(p).size;
    }
  }
  if (total > 50331648) {
    console.error(`main.ts: refusing: game/ totals ${total.toLocaleString('en-US')} bytes (max 50,331,648)`);
    process.exit(1);
  }
}

// Guard 4: the dossier text itself must fit the 160 KiB cap, checked on the
// built text before anything is written. buildDossier returns bytes, so
// decode to UTF-8 text first (never JSON.parse the raw byte array).
function guardDossierText(dossierBytes: Uint8Array): void {
  const parsed = JSON.parse(Buffer.from(dossierBytes).toString('utf8')) as { text?: string };
  const textBytes = Buffer.byteLength(parsed.text ?? '', 'utf8');
  if (textBytes > 163840) {
    console.error(`main.ts: refusing: dossier text is ${textBytes.toLocaleString('en-US')} bytes (max 163,840)`);
    process.exit(1);
  }
}

// Guard 5: game/ must hold at most 993 entries (files + directories) and
// no symlinks (the gate cap). Counts entries the way the dossier walk
// does, so a refusal here matches a refusal there.
function guardGameEntries(): void {
  const root = join(here, 'game');
  let entries = 0;
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      entries++;
      const p = join(dir, e.name);
      if (e.isSymbolicLink()) {
        console.error(`main.ts: refusing: game/ contains a symlink: ${p}`);
        process.exit(1);
      }
      if (e.isDirectory()) stack.push(p);
    }
  }
  if (entries > 993) {
    console.error(`main.ts: refusing: game/ has ${entries.toLocaleString('en-US')} entries (max 993)`);
    process.exit(1);
  }
}

// Guard 6: screenshots/ must hold exactly the 4-shot set this entry
// promises (1-cover, 2-preview, 3-deadend, 4-win), each a JPEG, the first
// by name the cover. A stray fifth shot (e.g. a leftover from an earlier
// version) would break the kit's 4-image cap and change the contact sheet
// the judge sees, so refuse rather than ship it.
function guardScreenshotSet(): void {
  const dir = join(here, 'screenshots');
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  } catch {
    console.error('main.ts: refusing: screenshots/ is missing');
    process.exit(1);
  }
  if (names!.length !== 4) {
    console.error(`main.ts: refusing: screenshots/ holds ${names!.length} files (expected exactly 4): ${names!.join(', ')}`);
    process.exit(1);
  }
  const want = ['1-cover.jpg', '2-preview.jpg', '3-deadend.jpg', '4-win.jpg'];
  for (let i = 0; i < want.length; i++) {
    if (names![i] !== want[i]) {
      console.error(`main.ts: refusing: screenshots/${names![i]} is not the expected ${want[i]} (shot ${i + 1} of 4)`);
      process.exit(1);
    }
  }
}

// Guard 7 (v2.2): every screenshot must be a JPEG at the v2.2 shot size —
// the cover 1280x720, the three gameplay shots 960x540 (smaller viewport,
// so the UI reads bigger in the judge's thumbnails). Dimensions come from
// the JPEG SOF marker, not the filename. A wrong-size shot would silently
// change the contact sheet the judge sees, so refuse rather than ship it.
const SHOT_DIMS: Record<string, [number, number]> = {
  '1-cover.jpg': [1280, 720],
  '2-preview.jpg': [960, 540],
  '3-deadend.jpg': [960, 540],
  '4-win.jpg': [960, 540],
};
function jpegDims(buf: Buffer): [number, number] | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 4 <= buf.length) {
    if (buf[off] !== 0xff) return null;
    const marker = buf[off + 1]!;
    if (marker === 0xd9 || marker === 0xda) return null; // EOI / SOS: no SOF before scan data
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
    const len = buf.readUInt16BE(off + 2);
    if (marker === 0xc0 || marker === 0xc2) {
      if (off + 2 + len > buf.length || len < 7) return null;
      return [buf.readUInt16BE(off + 7), buf.readUInt16BE(off + 5)];
    }
    off += 2 + len;
  }
  return null;
}
function guardShotDims(): void {
  const dir = join(here, 'screenshots');
  for (const [name, [wantW, wantH]] of Object.entries(SHOT_DIMS)) {
    const dims = jpegDims(readFileSync(join(dir, name)).subarray(0, 65536));
    if (!dims) {
      console.error(`main.ts: refusing: screenshots/${name} is not a JPEG with a readable SOF marker`);
      process.exit(1);
    }
    if (dims[0] !== wantW || dims[1] !== wantH) {
      console.error(`main.ts: refusing: screenshots/${name} is ${dims[0]}x${dims[1]} (expected ${wantW}x${wantH})`);
      process.exit(1);
    }
  }
}

// Guard 8 (v2.2): shots.json must list exactly the 4 shots this entry
// promises, with the queries and viewports the screenshot script renders
// (cover 1280x720, gameplay 960x540). A stale shots.json — a fifth shot,
// a renamed file, a wrong viewport — would make the screenshots and the
// dossier disagree about what the judge sees, so refuse rather than ship.
const SHOT_SPECS: { name: string; query: string; width: number; height: number }[] = [
  { name: '1-cover.jpg', query: '?shot=title&seed=1', width: 1280, height: 720 },
  { name: '2-preview.jpg', query: '?shot=preview&seed=1', width: 960, height: 540 },
  { name: '3-deadend.jpg', query: '?shot=deadend&seed=1', width: 960, height: 540 },
  { name: '4-win.jpg', query: '?shot=win&seed=1', width: 960, height: 540 },
];
function guardShotsJson(): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
  } catch {
    console.error('main.ts: refusing: shots.json is missing or not valid JSON');
    process.exit(1);
  }
  if (!Array.isArray(parsed) || parsed.length !== SHOT_SPECS.length) {
    console.error(`main.ts: refusing: shots.json must list exactly ${SHOT_SPECS.length} shots`);
    process.exit(1);
  }
  for (let i = 0; i < SHOT_SPECS.length; i++) {
    const want = SHOT_SPECS[i]!;
    const got = parsed[i] as { name?: unknown; query?: unknown; viewport?: { width?: unknown; height?: unknown } };
    const vp = got.viewport ?? {};
    if (got.name !== want.name || got.query !== want.query || vp.width !== want.width || vp.height !== want.height) {
      console.error(`main.ts: refusing: shots.json[${i}] is ${JSON.stringify(got)} (expected ${want.name} ${want.query} ${want.width}x${want.height})`);
      process.exit(1);
    }
  }
}

guardIndexHtml();
guardScreenshots();
guardGameTotal();
guardGameEntries();
guardScreenshotSet();
guardShotDims();
guardShotsJson();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  const dossierText = buildDossier(out, caps);
  guardDossierText(dossierText);
  writeFileSync(
    join(out, 'dossier.json'),
    dossierText,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
