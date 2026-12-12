import { writeFileSync } from 'node:fs';
import { readMapFolder } from '../app/lib/map-files';
import { POSITIONS_FILE } from './keep-positions';

/**
 * Playwright globalSetup: record every waypoint position in the test map
 * once, before any test runs, so tests/keep-positions.ts can put back
 * whatever the map's "make room" pushed aside during the run. Read from the
 * committed fixture, which the test server's copy (tests/.map/) starts as.
 */
export default function snapshotPositions() {
  const { waypoints } = readMapFolder('tests/fixtures/map');
  writeFileSync(POSITIONS_FILE, JSON.stringify(Object.fromEntries(waypoints.map(w => [w.id, w.position]))));
}
