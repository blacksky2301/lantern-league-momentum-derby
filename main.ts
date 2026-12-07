// Lantern League: Momentum Derby — the hand-in program (Node 22, stdlib only).
// Copies this repository's game/ and the screenshots named in shots.json to
// /output and writes /output/dossier.json with buildDossier from the
// vendored make.fun library. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The same repository always writes the same bytes: nothing here reads the
// clock, the network, or anything outside this directory.
//
// Only the manifest's screenshots are handed in. A repository uploaded
// through the web can hold stale images the manifest no longer names (an
// upload adds and overwrites but never deletes); copying the whole folder
// could hand the scorer more than the four screenshots it allows. The
// manifest is the entry's own list, so it decides what travels.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });

// The screenshots to hand in, in manifest order. With no readable manifest,
// fall back to the first four image files by name — never over the cap.
function manifestShots(): string[] {
  try {
    const list: unknown = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
    const entries = Array.isArray(list)
      ? list
      : (list as { shots?: unknown[] }).shots ?? [];
    const names = entries
      .map((entry) => basename(String((entry as { name?: unknown })?.name ?? entry)))
      .filter((name) => /\.(jpe?g|png)$/i.test(name));
    if (names.length > 0) return [...new Set(names)].slice(0, 4);
  } catch {
    // Fall through to the folder listing below.
  }
  if (!existsSync(join(here, 'screenshots'))) return [];
  return readdirSync(join(here, 'screenshots'))
    .filter((name) => /\.(jpe?g|png)$/i.test(name))
    .sort()
    .slice(0, 4);
}

for (const name of manifestShots()) {
  const source = join(here, 'screenshots', name);
  if (existsSync(source)) cpSync(source, join(out, 'screenshots', name));
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse, so a local run fails
// here first, where the reason can be read.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
