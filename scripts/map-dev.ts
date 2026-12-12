/**
 * Run the app on one subproject's map: `next dev` with DATABASE_URL pointing
 * at maps/<name>/<name>.db, the local cache that `map:load` builds from the
 * committed JSON in maps/<name>/.
 *
 * Usage:
 *   npm run map:dev -- <name>               # port 3000
 *   npm run map:dev -- <name> --port 3005   # two subprojects side by side
 *
 * An existing DATABASE_URL in the environment is replaced; .env's is not
 * read over it (Next and dotenv leave a set variable alone). A new
 * subproject: `map:load -- <name>` with no folder yet makes an empty cache.
 */

import { spawn } from 'child_process';
import * as fs from 'fs';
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

const db = `maps/${name}/${name}.db`;
if (!fs.existsSync(path.join(PROJECT_ROOT, db))) {
  console.error(`No ${db} yet: run \`npm run map:load -- ${name}\` first.`);
  process.exit(1);
}

console.log(`Map "${name}": ${db} on http://localhost:${port}`);
const child = spawn('npx', ['next', 'dev', '-p', String(port)], {
  cwd: PROJECT_ROOT,
  stdio: 'inherit',
  // SEED_ON_EMPTY=false: a new subproject starts as an empty map, not the
  // self-documentation seed app/api/data would otherwise write into it.
  env: { ...process.env, DATABASE_URL: `file:./${db}`, SEED_ON_EMPTY: 'false' },
});
child.on('exit', code => process.exit(code ?? 0));
