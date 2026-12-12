import { now, updateMap } from '@/app/lib/map-store';
import { MAP_DIAGRAM_ID } from '@/app/lib/types';

/**
 * The whole map, read from the map folder (ADR 010). Through updateMap, so
 * the repair below is written back; a read that changes nothing writes
 * nothing. An empty folder gets only the root diagram, d-map: no seeding.
 */
export async function GET() {
  try {
    const map = await updateMap(map => {
      // Every diagramId names a diagram, and d-map always exists: a new or
      // emptied folder gets it now, so no separate repair step is needed.
      if (!map.diagrams.some(d => d.id === MAP_DIAGRAM_ID)) {
        map.diagrams.push({ id: MAP_DIAGRAM_ID, name: 'Map', createdAt: now() });
      }
      return map;
    });

    // In creation order, as the database returned them.
    const byCreated = (a: { id: string; createdAt?: string }, b: { id: string; createdAt?: string }) =>
      (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);
    return Response.json({
      diagrams: [...map.diagrams].sort(byCreated),
      waypoints: map.waypoints,
      appearances: map.appearances,
      edges: map.edges,
      tours: [...map.tours].sort(byCreated),
    });
  } catch (err) {
    console.error('Failed to load data:', err);
    return Response.json({ error: 'Failed to load data', detail: String(err) }, { status: 500 });
  }
}
