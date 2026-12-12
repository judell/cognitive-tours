/**
 * The map's store (ADR 010): the folder named by MAP_DIR (map:dev sets it to
 * maps/<name>; plain `npm run dev` uses maps/local, a gitignored scratch map).
 *
 * The map is small (tens of waypoints), so every request reads the whole
 * folder and every write rewrites only the files that changed. Reading on
 * every request means a `git pull`, or a hand edit to a file, shows up on the
 * next load. Writes go through one queue per server, so two requests never
 * read-modify-write the folder at the same time.
 */

import * as path from 'path';
import { readMapFolder, renderMapFiles, writeMapFiles, type MapData } from './map-files';
import type { TourStop } from './types';

export type { MapData } from './map-files';

export function mapDir(): string {
  return path.resolve(process.env.MAP_DIR || 'maps/local');
}

/** The whole map, as it is on disk now. */
export function readMap(): MapData {
  return readMapFolder(mapDir());
}

// One queue for every route module: Next may load each route's bundle
// separately, so the queue lives on globalThis rather than in this module.
const store = globalThis as unknown as { __mapWriteQueue?: Promise<unknown> };

/**
 * Read the map, let `fn` change it in place, and write back whatever changed.
 * `fn` returns the response; when it refuses (validation), it should do so
 * before changing anything, and nothing is written.
 */
export function updateMap<T>(fn: (map: MapData) => T | Promise<T>): Promise<T> {
  const run = (store.__mapWriteQueue ?? Promise.resolve()).then(async () => {
    const dir = mapDir();
    const map = readMapFolder(dir);
    const result = await fn(map);
    writeMapFiles(dir, renderMapFiles(map));
    return result;
  });
  store.__mapWriteQueue = run.catch(() => undefined);
  return run;
}

/** An ISO timestamp, as the database's now() used to give. */
export function now(): string {
  return new Date().toISOString();
}

/** A tour's stops as stored: in order, a narrative only when it has words. */
export function storedStops(stops: TourStop[] | undefined): TourStop[] {
  return (stops ?? []).map(s => {
    const narrative = s.narrative?.trim();
    return { waypointId: s.waypointId, ...(narrative ? { narrative } : {}) };
  });
}
