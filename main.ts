// Harbor FC vs Ember Rovers — entry program for make.fun's best soccer game.
// Copies game/ and screenshots/ to the output directory and writes the dossier
// with buildDossier from vendor/makefun-game.ts. Node 22, standard library only.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is the directory holding this file.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)));

// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output.
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

// The gate's caps, exactly as the bounty states them.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(REPO_ROOT, name);
  const to = join(OUTPUT_DIR, name);
  cpSync(from, to, { recursive: true });
}

function main(): void {
  // Never remove OUTPUT_DIR itself: in the grader it is a root-owned mount
  // point, so rmSync on it fails with EACCES. Clear only its contents.
  mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const entry of readdirSync(OUTPUT_DIR)) {
    rmSync(join(OUTPUT_DIR, entry), { recursive: true, force: true });
  }
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
  const gameFiles = readdirSync(join(OUTPUT_DIR, 'game'), { recursive: true }).length;
  const shots = readdirSync(join(OUTPUT_DIR, 'screenshots')).length;
  console.log(`wrote ${OUTPUT_DIR}/dossier.json (${dossier.length} bytes)`);
  console.log(`game entries: ${gameFiles}, screenshots: ${shots}`);
}

main();
