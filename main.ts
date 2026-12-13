// Bannerfall Tactics — hand-in program.
// Copies game/ and screenshots/ from this repository into the output directory
// (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// dossier.json with the kit's buildDossier, byte for byte as the gate rebuilds it.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The output folder itself may be a mount point: clear its contents, never the folder.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

// Fail loudly rather than hand in a partial entry if the repository is incomplete.
for (const required of ['game/index.html', 'game/style.css', 'game/src/main.js', 'screenshots']) {
  if (!existsSync(join(repoRoot, required))) {
    throw new Error(`Bannerfall Tactics: missing ${required} in the repository`);
  }
}
const shotCount = readdirSync(join(repoRoot, 'screenshots')).filter(name => !name.startsWith('.')).length;
if (shotCount < 3 || shotCount > 4) {
  throw new Error(`Bannerfall Tactics: screenshots/ must hold 3 or 4 images, found ${shotCount}`);
}

for (const part of ['game', 'screenshots']) {
  cpSync(join(repoRoot, part), join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Bannerfall Tactics handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`);
