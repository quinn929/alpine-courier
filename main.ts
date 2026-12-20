// ALPINE COURIER: High Pass Run — the hand-in program.
//
// A best-flight-game entry (Node 22+, standard library only). The game itself is game/: plain
// static files a desktop browser loads offline (index.html plus ES modules, one vendored library,
// no network request, no build step). This program copies game/ and screenshots/ to the output
// directory and writes the dossier.json the judge reads, using the kit's unchanged library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output. main.ts runs twice and must write
// the same bytes both times: the copy and the dossier are pure functions of the repository.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, as the kit's main.ts states them: they decide the bytes and refuse here what
// the scorer would refuse on the server.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });
cpSync(join(repo, 'game'), join(output, 'game'), { recursive: true });
mkdirSync(join(output, 'screenshots'), { recursive: true });
if (existsSync(join(repo, 'screenshots'))) {
  cpSync(join(repo, 'screenshots'), join(output, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(output, 'dossier.json'), buildDossier(output, CAPS));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier stops at its first refusal; report that one and exit non-zero so a local run
  // shows what to fix before the entry ever reaches the server.
  console.error(`dossier: ${error.message}`);
  process.exitCode = 1;
}

// One line of reassurance for a local run: what went into the dossier, with the tree's own counts.
if (process.exitCode !== 1) {
  const walk = (path: string): string[] => readdirSync(path, { recursive: true }).map(String);
  const bytes = (path: string): number =>
    walk(path).reduce((sum, entry) => {
      try {
        const stat = statSync(join(path, entry));
        return sum + (stat.isFile() ? stat.size : 0);
      } catch {
        return sum;
      }
    }, 0);
  console.log(
    `ALPINE COURIER: ${walk(join(output, 'game')).length} game entries (${bytes(join(output, 'game'))} B), ` +
      `${walk(join(output, 'screenshots')).length} screenshots; dossier at ${join(output, 'dossier.json')}`,
  );
}
