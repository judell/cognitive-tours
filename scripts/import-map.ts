/**
 * Bring a map in from an /api/data dump (ADR 010): a URL (another running
 * app, an upstream Cognitive Tours site) or a saved backup file. Writes
 * maps/<name>/ in the repo's format, one file per diagram, replacing what is
 * there; review with `git diff` before committing.
 *
 * Usage:
 *   npm run map:import -- <name> <url | backup.json>
 *
 * Backups before Dec 10 have no diagrams: everything lands on d-map, which is
 * added if missing.
 */

import * as fs from 'fs';
import * as path from 'path';
import { renderMapFiles, writeMapFiles, type MapData } from '../app/lib/map-files';
import { MAP_DIAGRAM_ID } from '../app/lib/types';

const PROJECT_ROOT = path.resolve(__dirname, '..');

async function load(source: string): Promise<Partial<MapData>> {
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source, { cache: 'no-store' });
    if (!res.ok) throw new Error(`GET ${source}: HTTP ${res.status}`);
    return (await res.json()) as Partial<MapData>;
  }
  return JSON.parse(fs.readFileSync(path.resolve(source), 'utf-8')) as Partial<MapData>;
}

async function main() {
  const [name, source] = process.argv.slice(2);
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name) || !source) {
    throw new Error('Usage: map:import -- <name> <url | backup.json>  (name: lowercase letters, digits and dashes)');
  }
  const raw = await load(source);
  if (!Array.isArray(raw.waypoints) || !Array.isArray(raw.edges) || !Array.isArray(raw.tours)) {
    throw new Error(`${source} is not an /api/data dump ({ waypoints, edges, tours, ... })`);
  }
  const data: MapData = {
    diagrams: raw.diagrams ?? [],
    waypoints: raw.waypoints,
    appearances: raw.appearances ?? [],
    edges: raw.edges,
    tours: raw.tours,
  };
  if (!data.diagrams.some(d => d.id === MAP_DIAGRAM_ID)) {
    data.diagrams.push({ id: MAP_DIAGRAM_ID, name: 'Map', createdAt: new Date(0).toISOString() });
  }
  const changed = writeMapFiles(path.join(PROJECT_ROOT, 'maps', name), renderMapFiles(data));
  console.log(
    `maps/${name}/: ${data.diagrams.length} diagrams, ${data.waypoints.length} waypoints, ` +
      `${data.appearances.length} appearances, ${data.edges.length} edges, ${data.tours.length} tours; ` +
      (changed.length ? `changed ${changed.join(', ')}` : 'no changes'),
  );
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
