/**
 * Build the Pages data from the maps in the repo: for every folder in maps/
 * except local/, write public/presentation/<name>/data.json in the shape
 * GET /api/data returns. Run by .github/workflows/pages.yml before
 * `next build`; run it by hand (npm run presentation:data) to build the site
 * locally. public/presentation/ is generated and gitignored.
 *
 * Read-only towards maps/: it never writes there. Nothing is left out, and
 * everything it writes is published PUBLICLY on Pages.
 */

import * as fs from 'fs';
import * as path from 'path';
import { ensureRootDiagram, mapResponse, readMapFolder } from '../app/lib/map-files';

const PROJECT_ROOT = path.resolve(__dirname, '..');
const MAPS_DIR = path.join(PROJECT_ROOT, 'maps');
const PRESENTATIONS_DIR = path.join(PROJECT_ROOT, 'public', 'presentation');

function main() {
  const names = fs
    .readdirSync(MAPS_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name !== 'local' && /^[a-z0-9][a-z0-9-]*$/.test(e.name))
    .map(e => e.name)
    .sort();
  if (names.length === 0) throw new Error('No map folders in maps/');
  for (const name of names) {
    const data = mapResponse(ensureRootDiagram(readMapFolder(path.join(MAPS_DIR, name)), new Date().toISOString()));
    const out = path.join(PRESENTATIONS_DIR, name, 'data.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n');
    console.log(
      `Wrote ${path.relative(PROJECT_ROOT, out)}: ${data.diagrams.length} diagrams, ${data.waypoints.length} waypoints, ` +
        `${data.appearances.length} appearances, ${data.edges.length} edges, ${data.tours.length} tours.`,
    );
  }
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
