// Cantilever — make.fun hand-in program (Node 22, standard library only).
//
// What it does: copies this repository's game/ and screenshots/ into the
// output directory (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes
// output/dossier.json, the judge's summary, using the vendored make.fun
// library. It runs twice in grading and both runs must write identical bytes,
// so everything here is deterministic: fixed copy order, no timestamps, no
// random output. When the dossier library refuses the entry, this program
// prints every problem it can find itself and exits non-zero instead of
// writing a half-finished dossier.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Where this file lives, and where the hand-in goes.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: the dossier text cap shapes the bytes,
// the rest refuse an entry the scorer would refuse anyway.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  }

  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, dossierCaps));
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(describeRefusals(outputDir, error));
    process.exitCode = 1;
    return;
  }
  console.log(`dossier written: ${join(outputDir, 'dossier.json')}`);
}

// ---------------------------------------------------------------------------
// Refusal reporting: re-check the output directory against the same caps and
// list every problem, so a local run shows all of them at once instead of
// only the first one buildDossier stops at.
// ---------------------------------------------------------------------------

function describeRefusals(outDir: string, firstError: DossierError): string {
  const problems = findProblems(outDir);
  const lines = ['main.ts: no dossier.json written — the entry is refused:'];
  if (problems.length === 0) {
    lines.push(`  ${firstError.message}`);
  } else {
    for (const p of problems) lines.push(`  - ${p}`);
    lines.push(`  (buildDossier stopped at the first: ${firstError.message})`);
  }
  return lines.join('\n');
}

function findProblems(outDir: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  // Walk game/ once, counting entries and bytes, flagging long paths and
  // anything that is not a plain file or directory.
  const gameDir = join(outDir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes: number | null = null;
  const walk = (dir: string, rel: string) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      problems.push(`game/${rel} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (Buffer.byteLength(childRel) > 1000) {
        problems.push(`game/${childRel} has a path of ${fmt(Buffer.byteLength(childRel))} bytes (max 1,000)`);
      }
      gameEntries++;
      const childPath = join(dir, entry.name);
      let stat;
      try {
        stat = lstatSync(childPath);
      } catch {
        problems.push(`game/${childRel} cannot be read`);
        continue;
      }
      if (stat.isDirectory()) walk(childPath, childRel);
      else if (stat.isFile()) {
        gameBytes += stat.size;
        if (childRel === 'index.html') indexBytes = stat.size;
      } else {
        problems.push(`game/${childRel} is a link or special file, not a plain file`);
      }
    }
  };
  if (!existsSync(gameDir)) {
    problems.push('game/ is missing (it holds the playable game, index.html at its root)');
  } else {
    walk(gameDir, '');
    if (gameEntries > 993) problems.push(`game/ holds ${fmt(gameEntries)} files and directories (max 993)`);
    if (gameBytes > 50331648) problems.push(`game/ files total ${fmt(gameBytes)} bytes (max 50,331,648)`);
    if (indexBytes === null) problems.push('game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  // Screenshots: 1..4 images, each a PNG or JPEG under the byte cap, with a
  // legal file name. The check reads only the first 8 bytes of each file.
  const shotsDir = join(outDir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds 3 or 4 renders of the game)');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (names.length > Math.min(4, DOSSIER_MAX_IMAGES)) {
      problems.push(`screenshots/ holds ${names.length} files (max 4): ${names.join(', ')}`);
    }
    for (const name of names) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: names use letters, digits and . _ -, 1 to 128 characters`);
      }
      const size = lstatSync(path).size;
      if (size > Math.min(262144, DOSSIER_MAX_BYTES)) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (max 262,144)`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

main();
