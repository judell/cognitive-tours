/**
 * Run the app on one subproject's map (ADR 010): `next dev` with MAP_DIR set
 * to maps/<name>/. Every edit is written there at once, so `git status` shows
 * what hasn't been committed; commit and push to share it.
 *
 * Usage:
 *   npm run map:dev -- <name>               # port 3000
 *   npm run map:dev -- <name> --port 3005   # two subprojects side by side
 *
 * A new name starts an empty map (SEED_ON_EMPTY=false). Plain `npm run dev`
 * uses maps/local/, a gitignored scratch map seeded with the
 * self-documentation map.
 */

import { spawn } from 'child_process';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
let name: string | undefined;
let port = 3000;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port') port = Number(args[++i]);
  else name ??= args[i];
}
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name) || !Number.isInteger(port)) {
  console.error('Usage: map:dev -- <name> [--port N]  (name: lowercase letters, digits and dashes)');
  process.exit(1);
}

console.log(`Map "${name}": maps/${name}/ on http://localhost:${port}`);
const child = spawn('npx', ['next', 'dev', '-p', String(port)], {
  cwd: PROJECT_ROOT,
  stdio: 'inherit',
  env: { ...process.env, MAP_DIR: `maps/${name}`, SEED_ON_EMPTY: 'false' },
});
child.on('exit', code => process.exit(code ?? 0));
