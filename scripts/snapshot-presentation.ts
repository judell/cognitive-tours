/**
 * Snapshot a map for the view-only presentation build (pages-presentation).
 *
 * Usage (the name is the presentation's folder and its address,
 * https://<owner>.github.io/cognitive-tours/<name>/):
 *   npm run snapshot:presentation -- <name>                # http://localhost:3000/api/data
 *   npm run snapshot:presentation -- <name> <url>          # another site's /api/data
 *   npm run snapshot:presentation -- <name> <file.json>    # a saved /api/data backup
 *
 * Read-only towards the source: it sends one GET (or reads a file) and never
 * touches a database. It writes public/presentation/<name>/data.json, which
 * the presentation build loads instead of /api/data and which GitHub Pages
 * publishes PUBLICLY: review its diff before committing. A new name is a new
 * presentation: the build makes a page for every folder there.
 *
 * Each waypoint's `notes` and `filePath` are left out (the minimal card never
 * shows them, and they are working asides and local paths); everything else
 * (diagrams, waypoints, appearances, edges, tours with their stops and
 * narratives) is kept as the API returned it.
 */

import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');
const PRESENTATIONS_DIR = path.resolve(PROJECT_ROOT, 'public', 'presentation');
const DEFAULT_SOURCE = 'http://localhost:3000/api/data';

type Json = Record<string, unknown>;

async function load(source: string): Promise<Json> {
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source, { method: 'GET', cache: 'no-store' });
    if (!res.ok) throw new Error(`GET ${source}: HTTP ${res.status}`);
    return (await res.json()) as Json;
  }
  return JSON.parse(fs.readFileSync(path.resolve(source), 'utf8')) as Json;
}

async function main() {
  const name = process.argv[2];
  // A URL path segment and a folder name: keep it plain.
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new Error('Usage: snapshot-presentation <name> [url | file.json]  (name: lowercase letters, digits and dashes)');
  }
  const OUT_FILE = path.join(PRESENTATIONS_DIR, name, 'data.json');
  const source = process.argv[3] ?? DEFAULT_SOURCE;
  const data = await load(source);
  const waypoints = Array.isArray(data.waypoints) ? (data.waypoints as Json[]) : null;
  if (!waypoints) throw new Error(`${source} has no waypoints array: is it an /api/data response?`);

  const stripped = waypoints.map(w => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { notes, filePath, ...rest } = w;
    return rest;
  });
  const snapshot: Json = { ...data, waypoints: stripped };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(snapshot, null, 2) + '\n');

  const count = (k: string) => (Array.isArray(data[k]) ? (data[k] as unknown[]).length : 0);
  console.log(
    `Wrote ${path.relative(PROJECT_ROOT, OUT_FILE)} from ${source}: ` +
      `${count('diagrams')} diagrams, ${stripped.length} waypoints, ${count('appearances')} appearances, ` +
      `${count('edges')} edges, ${count('tours')} tours (notes and filePath left out).`,
  );
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
