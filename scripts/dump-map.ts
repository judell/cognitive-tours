/**
 * Write a map to the repo as JSON, one file per diagram (issue #3, step 1:
 * JSON in git is the map of record; SQLite is a local cache rebuilt from it).
 *
 * Usage:
 *   npm run map:dump -- <name>                # http://localhost:3000/api/data
 *   npm run map:dump -- <name> --port 3005    # the app on another port
 *
 * Writes maps/<name>/<diagram id>.json for every diagram and removes the
 * file of any diagram that no longer exists. Read-only towards the app: one
 * GET of /api/data. Everything is kept, notes and file paths included.
 *
 * Each record lands in exactly one file, so the files put back together are
 * the whole map (scripts/seed-from-backup.ts reads a folder):
 *   - the diagram record itself (first, so the file names its diagram);
 *   - waypoints whose home is the diagram;
 *   - appearances placed on it;
 *   - links whose source waypoint lives there;
 *   - tours that belong to it.
 * Records are sorted by id (appearances by waypoint id) and written one per
 * line, so a git diff reads "this link changed" and edits to different
 * records merge cleanly. A tour's stops keep their order.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { AppState, Appearance, Diagram, Tour, Waypoint, WaypointEdge } from '../app/lib/types';
import { MAP_DIAGRAM_ID } from '../app/lib/types';

const PROJECT_ROOT = path.resolve(__dirname, '..');
const MAPS_DIR = path.resolve(PROJECT_ROOT, 'maps');

interface DiagramFile {
  diagram: Diagram;
  waypoints: Waypoint[];
  appearances: Appearance[];
  edges: WaypointEdge[];
  tours: Tour[];
}

function parseArgs(): { name: string; port: number } {
  const args = process.argv.slice(2);
  let name: string | undefined;
  let port = 3000;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port') port = Number(args[++i]);
    else name ??= args[i];
  }
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name) || !Number.isInteger(port)) {
    throw new Error('Usage: map:dump -- <name> [--port N]  (name: lowercase letters, digits and dashes)');
  }
  return { name, port };
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function lines(records: unknown[]): string {
  if (records.length === 0) return '[]';
  return '[\n' + records.map(r => JSON.stringify(r)).join(',\n') + '\n]';
}

function render(file: DiagramFile): string {
  return [
    '{',
    `"diagram": ${JSON.stringify(file.diagram)},`,
    `"waypoints": ${lines(file.waypoints)},`,
    `"appearances": ${lines(file.appearances)},`,
    `"edges": ${lines(file.edges)},`,
    `"tours": ${lines(file.tours)}`,
    '}',
  ].join('\n') + '\n';
}

async function main() {
  const { name, port } = parseArgs();
  const source = `http://localhost:${port}/api/data`;
  const res = await fetch(source, { cache: 'no-store' });
  if (!res.ok) throw new Error(`GET ${source}: HTTP ${res.status}`);
  const data = (await res.json()) as AppState;

  const files = new Map<string, DiagramFile>();
  for (const d of [...data.diagrams].sort(byId)) {
    files.set(d.id, { diagram: d, waypoints: [], appearances: [], edges: [], tours: [] });
  }
  const fileFor = (diagramId: string | undefined | null): DiagramFile => {
    const f = files.get(diagramId ?? MAP_DIAGRAM_ID) ?? files.get(MAP_DIAGRAM_ID);
    if (!f) throw new Error(`No diagram "${diagramId}" and no ${MAP_DIAGRAM_ID} to fall back on`);
    return f;
  };

  const home = new Map<string, string>();
  for (const w of [...data.waypoints].sort(byId)) {
    const f = fileFor(w.diagramId);
    home.set(w.id, f.diagram.id);
    f.waypoints.push(w);
  }
  const appearances = [...(data.appearances ?? [])].sort((a, b) =>
    a.waypointId === b.waypointId ? (a.diagramId < b.diagramId ? -1 : 1) : a.waypointId < b.waypointId ? -1 : 1,
  );
  for (const a of appearances) fileFor(a.diagramId).appearances.push(a);
  for (const e of [...data.edges].sort(byId)) fileFor(home.get(e.source)).edges.push(e);
  for (const t of [...data.tours].sort(byId)) fileFor(t.diagramId).tours.push(t);

  const dir = path.join(MAPS_DIR, name);
  fs.mkdirSync(dir, { recursive: true });
  const written = new Set<string>();
  for (const [id, file] of files) {
    const fileName = `${id}.json`;
    fs.writeFileSync(path.join(dir, fileName), render(file));
    written.add(fileName);
  }
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith('.json') && !written.has(f)) {
      fs.unlinkSync(path.join(dir, f));
      console.log(`Removed ${f} (its diagram no longer exists)`);
    }
  }
  console.log(
    `Wrote ${files.size} diagram files to maps/${name}/: ${data.waypoints.length} waypoints, ` +
      `${appearances.length} appearances, ${data.edges.length} edges, ${data.tours.length} tours`,
  );
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
