// Hands the entry in: copies game/ and screenshots/ from this repository to $MAKEFUN_OUTPUT_DIR
// (default /output) and writes dossier.json with buildDossier from vendor/makefun-game.ts.
// Node 22.18+ runs this TypeScript as it stands; no build step.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The kit's copy of the dossier library, byte for byte. The gate rebuilds the dossier with the same
// file and compares the bytes, so a drifted vendor file makes the entry invalid.
const VENDOR_SHA256 = 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129';

// The bounty's gate caps, the same numbers the scorer holds the entry to.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1_000,
};

function checkVendor(): void {
  const vendor = join(ROOT, 'vendor', 'makefun-game.ts');
  if (!existsSync(vendor)) throw new Error('main.ts: vendor/makefun-game.ts is missing');
  const digest = createHash('sha256').update(readFileSync(vendor)).digest('hex');
  if (digest !== VENDOR_SHA256) {
    throw new Error(`main.ts: vendor/makefun-game.ts is not the kit's copy (sha256 ${digest})`);
  }
}

// Count files and directories under a tree, which is how the gate counts game/.
function countEntries(dir: string): { files: number; dirs: number; bytes: number } {
  let files = 0;
  let dirs = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      dirs += 1;
      const sub = countEntries(full);
      files += sub.files;
      dirs += sub.dirs;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, dirs, bytes };
}

function copyTree(name: string): void {
  const src = join(ROOT, name);
  if (!existsSync(src)) throw new Error(`main.ts: ${name}/ is missing from ${ROOT}`);
  if (!statSync(src).isDirectory()) throw new Error(`main.ts: ${name} is not a directory`);
  const dst = join(OUT, name);
  // Replace the destination wholesale so a stale file from an earlier run never rides along.
  rmSync(dst, { recursive: true, force: true });
  cpSync(src, dst, { recursive: true, dereference: true, preserveTimestamps: false });
}

function main(): void {
  checkVendor();
  mkdirSync(OUT, { recursive: true });
  copyTree('game');
  copyTree('screenshots');

  const game = countEntries(join(OUT, 'game'));
  const entries = game.files + game.dirs;
  if (entries > CAPS.game_max_files) throw new Error(`main.ts: game/ has ${entries} entries, over ${CAPS.game_max_files}`);
  if (game.bytes > CAPS.game_max_bytes) throw new Error(`main.ts: game/ is ${game.bytes} bytes, over ${CAPS.game_max_bytes}`);

  const dossier = buildDossier(OUT, CAPS);
  if (dossier.byteLength > 1_572_864) throw new Error(`main.ts: dossier is ${dossier.byteLength} bytes, over 1.5 MiB`);
  writeFileSync(join(OUT, 'dossier.json'), dossier);

  const text = new TextDecoder('utf-8').decode(dossier);
  const shots = JSON.parse(text).images?.length ?? 0;
  console.log(
    `main.ts: game/ ${game.files} files + ${game.dirs} dirs, ${(game.bytes / 1024).toFixed(0)} KiB; ` +
    `dossier ${(dossier.byteLength / 1024).toFixed(0)} KiB, ${shots} screenshots`,
  );
}

main();
