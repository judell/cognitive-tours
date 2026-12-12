/**
 * A map as files in the repo (ADR 010): maps/<name>/<diagram id>.json, one
 * per diagram. JSON in git is the map; there is no database.
 *
 * Each record lands in exactly one file, so the files put back together are
 * the whole map:
 *   - the diagram record itself (first, so the file names its diagram);
 *   - waypoints whose home is the diagram;
 *   - appearances placed on it;
 *   - links whose source waypoint lives there (a link whose source doesn't
 *     exist, kept for undo, goes with d-map);
 *   - tours that belong to it.
 * Records are sorted by id (appearances by waypoint id) and written one per
 * line, so a git diff reads "this link changed" and edits to different
 * records merge cleanly. A tour's stops keep their order.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { Appearance, Diagram, Tour, Waypoint, WaypointEdge } from './types';
import { MAP_DIAGRAM_ID } from './types';

export interface MapData {
  diagrams: Diagram[];
  waypoints: Waypoint[];
  appearances: Appearance[];
  edges: WaypointEdge[];
  tours: Tour[];
}

interface DiagramFile {
  diagram: Diagram;
  waypoints: Waypoint[];
  appearances: Appearance[];
  edges: WaypointEdge[];
  tours: Tour[];
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const byAppearance = (a: Appearance, b: Appearance) =>
  a.waypointId === b.waypointId ? (a.diagramId < b.diagramId ? -1 : 1) : a.waypointId < b.waypointId ? -1 : 1;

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

/** File name → content, one per diagram. */
export function renderMapFiles(data: MapData): Map<string, string> {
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
  for (const a of [...data.appearances].sort(byAppearance)) fileFor(a.diagramId).appearances.push(a);
  for (const e of [...data.edges].sort(byId)) fileFor(home.get(e.source)).edges.push(e);
  for (const t of [...data.tours].sort(byId)) fileFor(t.diagramId).tours.push(t);

  const out = new Map<string, string>();
  for (const [id, file] of files) out.set(`${id}.json`, render(file));
  return out;
}

/**
 * Write the folder: only files whose content changed (each through a temp
 * file and a rename, so a reader never sees half a file), and remove the file
 * of any diagram that no longer exists. Returns the names written or removed.
 */
export function writeMapFiles(dir: string, files: Map<string, string>): string[] {
  fs.mkdirSync(dir, { recursive: true });
  const changed: string[] = [];
  for (const [name, content] of files) {
    const file = path.join(dir, name);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf-8') === content) continue;
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, content);
    fs.renameSync(tmp, file);
    changed.push(name);
  }
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.json') && !files.has(name)) {
      fs.unlinkSync(path.join(dir, name));
      changed.push(name);
    }
  }
  return changed;
}

/** Put a folder's files back together into one map. Missing folder: empty. */
export function readMapFolder(dir: string): MapData {
  const data: MapData = { diagrams: [], waypoints: [], appearances: [], edges: [], tours: [] };
  if (!fs.existsSync(dir)) return data;
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.json')).sort()) {
    const part = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
    if (!part.diagram || !Array.isArray(part.waypoints)) {
      throw new Error(`${name} is not a diagram file ({ diagram, waypoints, appearances, edges, tours })`);
    }
    data.diagrams.push(part.diagram);
    data.waypoints.push(...part.waypoints);
    data.appearances.push(...(part.appearances ?? []));
    data.edges.push(...(part.edges ?? []));
    data.tours.push(...(part.tours ?? []));
  }
  return data;
}

/** Every diagramId names a diagram and d-map always exists: add it if missing. Mutates the map. */
export function ensureRootDiagram(map: MapData, createdAt: string): MapData {
  if (!map.diagrams.some(d => d.id === MAP_DIAGRAM_ID)) {
    map.diagrams.push({ id: MAP_DIAGRAM_ID, name: 'Map', createdAt });
  }
  return map;
}

/**
 * The shape GET /api/data returns, and the presentation's data.json: diagrams
 * and tours in creation order, as the database used to return them. Shared by
 * the route and scripts/build-presentation-data.ts so the two can't drift.
 */
export function mapResponse(map: MapData): MapData {
  const byCreated = (a: { id: string; createdAt?: string }, b: { id: string; createdAt?: string }) =>
    (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);
  return {
    diagrams: [...map.diagrams].sort(byCreated),
    waypoints: map.waypoints,
    appearances: map.appearances,
    edges: map.edges,
    tours: [...map.tours].sort(byCreated),
  };
}
