// Regenerates tests/golden.as from the web game in ../src.
// Run from the repo root after `npm install`: node rive/tools/golden.mjs
// ESBUILD can name an esbuild binary elsewhere.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const esbuild = process.env.ESBUILD ?? join(here, '../../node_modules/.bin/esbuild');
const work = mkdtempSync(join(tmpdir(), 'golden-'));
try {
  const bundle = join(work, 'golden.mjs');
  execFileSync(esbuild, [join(here, 'golden-source.ts'), '--bundle', '--format=esm', '--platform=node',
    '--define:import.meta.env={}', `--outfile=${bundle}`, '--log-level=error']);
  writeFileSync(join(here, '../tests/golden.as'), execFileSync(process.execPath, [bundle]));
} finally {
  rmSync(work, { recursive: true, force: true });
}
