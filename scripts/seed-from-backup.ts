/**
 * Load a map into a local SQLite database from JSON: a backup file in the
 * shape GET /api/data returns ({ diagrams, waypoints, appearances, edges,
 * tours }), or a map folder that scripts/dump-map.ts wrote (maps/<name>/, one
 * file per diagram), which is put back together first. Backups before Dec 10
 * have no diagrams, and everything in them lands on the one diagram, d-map;
 * backups before Dec 11 have no appearances.
 *
 * Usage:
 *   npm run map:load -- <name>
 *       maps/<name>/ into maps/<name>/<name>.db, the subproject's local
 *       cache: creates it if needed and runs `prisma migrate deploy` on it
 *       first. No folder yet makes an empty map (a new subproject).
 *   npx tsx scripts/seed-from-backup.ts <backup.json | folder> [--db <file>]
 *       into <file>, which must be under maps/ or be the root ./dev.db the
 *       app reads (the default).
 *
 * Clears every diagram, waypoint, appearance, edge and tour in the target and
 * replaces them. It only ever writes a local SQLite file, never Turso; see
 * assertSafeTarget() below.
 */

import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { spawnSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import type { Appearance, Diagram, Waypoint, WaypointEdge, Tour } from '../app/lib/types';
import { MAP_DIAGRAM_ID } from '../app/lib/types';

const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEV_DB_PATH = path.resolve(PROJECT_ROOT, 'dev.db');
const MAPS_DIR = path.resolve(PROJECT_ROOT, 'maps');

interface Backup {
  diagrams?: Diagram[];
  waypoints: Waypoint[];
  appearances?: Appearance[];
  edges: WaypointEdge[];
  tours: Tour[];
}

// Never production; and the target is either the app's local dev.db or a
// subproject cache under maps/, so a mistyped path can't overwrite test.db
// or anything else.
function assertSafeTarget(target: string) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to run: NODE_ENV is "production". This script only ever writes a local SQLite file.');
    process.exit(1);
  }
  const insideMaps = target.startsWith(MAPS_DIR + path.sep) && target.endsWith('.db');
  if (target !== DEV_DB_PATH && !insideMaps) {
    console.error(`Refusing to run: "${target}" is neither ${DEV_DB_PATH} nor a .db file under ${MAPS_DIR}.`);
    process.exit(1);
  }
}

function loadBackupFile(resolved: string): Backup {
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf-8'));
  if (!Array.isArray(parsed.waypoints) || !Array.isArray(parsed.edges) || !Array.isArray(parsed.tours)) {
    console.error('Backup file does not match the expected shape ({ waypoints: [], edges: [], tours: [] }).');
    process.exit(1);
  }
  return parsed as Backup;
}

// A folder from dump-map.ts: each file holds one diagram and the records
// that live there; every record is in exactly one file.
function loadMapFolder(dir: string): Backup {
  const backup: Required<Backup> = { diagrams: [], waypoints: [], appearances: [], edges: [], tours: [] };
  if (!fs.existsSync(dir)) return backup;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const part = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8'));
    if (!part.diagram || !Array.isArray(part.waypoints)) {
      console.error(`${f} is not a diagram file ({ diagram, waypoints, appearances, edges, tours }).`);
      process.exit(1);
    }
    backup.diagrams.push(part.diagram);
    backup.waypoints.push(...part.waypoints);
    backup.appearances.push(...(part.appearances ?? []));
    backup.edges.push(...(part.edges ?? []));
    backup.tours.push(...(part.tours ?? []));
  }
  return backup;
}

function migrate(target: string) {
  const url = `file:./${path.relative(PROJECT_ROOT, target)}`;
  const run = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
  if (run.status !== 0) {
    console.error(`prisma migrate deploy failed on ${target}`);
    process.exit(1);
  }
}

function parseArgs(): { source: string; target: string; isMap: boolean } {
  const args = process.argv.slice(2);
  let source: string | undefined;
  let db: string | undefined;
  let map: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--db') db = args[++i];
    else if (args[i] === '--map') map = args[++i];
    else source ??= args[i];
  }
  if (map !== undefined) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(map)) {
      console.error('Usage: map:load -- <name>  (name: lowercase letters, digits and dashes)');
      process.exit(1);
    }
    return { source: path.join(MAPS_DIR, map), target: path.join(MAPS_DIR, map, `${map}.db`), isMap: true };
  }
  if (!source) {
    console.error('Usage: npx tsx scripts/seed-from-backup.ts <backup.json | folder> [--db <file>]');
    process.exit(1);
  }
  return { source: path.resolve(source), target: path.resolve(db ?? DEV_DB_PATH), isMap: false };
}

async function main() {
  const { source, target, isMap } = parseArgs();
  assertSafeTarget(target);

  let backup: Backup;
  if (isMap || (fs.existsSync(source) && fs.statSync(source).isDirectory())) {
    backup = loadMapFolder(source);
  } else if (fs.existsSync(source)) {
    backup = loadBackupFile(source);
  } else {
    console.error(`Not found: ${source}`);
    process.exit(1);
  }

  if (isMap) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    migrate(target);
  }

  const adapter = new PrismaBetterSqlite3({ url: target });
  const prisma = new PrismaClient({ adapter });

  console.log(`Refreshing ${target} from ${source}...`);

  await prisma.tourWaypoint.deleteMany();
  await prisma.tour.deleteMany();
  await prisma.edge.deleteMany();
  await prisma.appearance.deleteMany();
  await prisma.waypoint.deleteMany();
  await prisma.diagram.deleteMany();
  console.log('✓ Cleared existing diagrams, waypoints, appearances, edges, and tours');

  // Diagrams first: d-map "Map" is always among them, so waypoints and tours
  // without a diagramId (every backup before Dec 10) have somewhere to be.
  const diagrams = backup.diagrams ?? [];
  if (!diagrams.some(d => d.id === MAP_DIAGRAM_ID)) diagrams.unshift({ id: MAP_DIAGRAM_ID, name: 'Map', createdAt: new Date(0).toISOString() });
  await prisma.diagram.createMany({
    data: diagrams.map(d => ({ id: d.id, name: d.name, ...(d.createdAt ? { createdAt: new Date(d.createdAt) } : {}) })),
  });

  await prisma.waypoint.createMany({
    data: backup.waypoints.map(w => ({
      id: w.id,
      label: w.label,
      type: w.type,
      description: w.description ?? null,
      notes: w.notes ?? null,
      filePath: w.filePath ?? null,
      posX: w.position.x,
      posY: w.position.y,
      diagramId: w.diagramId ?? MAP_DIAGRAM_ID,
      opensDiagramId: w.opensDiagramId ?? null,
    })),
  });

  // Appearances after their waypoints (backups before Dec 11 have none).
  const appearances = backup.appearances ?? [];
  await prisma.appearance.createMany({
    data: appearances.map(a => ({ waypointId: a.waypointId, diagramId: a.diagramId, posX: a.position.x, posY: a.position.y })),
  });

  await prisma.edge.createMany({
    data: backup.edges.map(e => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label ?? null,
      startMarker: e.startMarker ?? null,
      endMarker: e.endMarker ?? null,
      lineStyle: e.lineStyle ?? null,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
      handlesDiagramId: e.handlesDiagramId ?? null,
    })),
  });

  for (const t of backup.tours) {
    await prisma.tour.create({
      data: {
        id: t.id,
        name: t.name,
        description: t.description ?? '',
        author: t.author?.trim() || null,
        diagramId: t.diagramId ?? MAP_DIAGRAM_ID,
        // Older backups predate these fields; the database defaults to now().
        ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
        ...(t.updatedAt ? { updatedAt: new Date(t.updatedAt) } : {}),
        waypoints: {
          create: (t.stops ?? []).map((s, order) => ({
            waypointId: s.waypointId,
            order,
            narrative: s.narrative?.trim() || null,
          })),
        },
      },
    });
  }

  console.log(`Imported ${diagrams.length} diagrams, ${backup.waypoints.length} waypoints, ${appearances.length} appearances, ${backup.edges.length} edges, ${backup.tours.length} tours`);
  await prisma.$disconnect();
}

main().catch(err => {
  console.error('Failed to seed from backup:', err);
  process.exit(1);
});
