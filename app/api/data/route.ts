import { now, updateMap } from '@/app/lib/map-store';
import { ensureRootDiagram, mapResponse } from '@/app/lib/map-files';

/**
 * The whole map, read from the map folder (ADR 010). Through updateMap, so
 * the repair below is written back; a read that changes nothing writes
 * nothing. An empty folder gets only the root diagram, d-map: no seeding.
 * The shaping (ensureRootDiagram, mapResponse) is shared with the Pages build.
 */
export async function GET() {
  try {
    const map = await updateMap(map => ensureRootDiagram(map, now()));
    return Response.json(mapResponse(map));
  } catch (err) {
    console.error('Failed to load data:', err);
    return Response.json({ error: 'Failed to load data', detail: String(err) }, { status: 500 });
  }
}
