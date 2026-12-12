import { now, storedStops, updateMap } from '@/app/lib/map-store';
import { INITIAL_DIAGRAMS, INITIAL_WAYPOINTS, INITIAL_EDGES, INITIAL_TOURS } from '@/app/lib/mock-data';
import { MAP_DIAGRAM_ID } from '@/app/lib/types';

/**
 * The whole map, read from the map folder (ADR 010). Through updateMap, so
 * the two repairs below are written back; a read that changes nothing writes
 * nothing.
 */
export async function GET() {
  try {
    const map = await updateMap(map => {
      // map:dev sets SEED_ON_EMPTY=false so a new subproject's map starts
      // empty instead of with the self-documentation map.
      const seedOnEmpty = process.env.SEED_ON_EMPTY !== 'false';
      if (seedOnEmpty && map.waypoints.length === 0) {
        const stamp = now();
        for (const d of INITIAL_DIAGRAMS) {
          if (!map.diagrams.some(x => x.id === d.id)) map.diagrams.push({ ...d, createdAt: stamp });
        }
        for (const w of INITIAL_WAYPOINTS) {
          map.waypoints.push({
            id: w.id,
            label: w.label,
            type: w.type,
            ...(w.description != null && { description: w.description }),
            ...(w.notes != null && { notes: w.notes }),
            position: { x: w.position.x, y: w.position.y },
            diagramId: MAP_DIAGRAM_ID,
            opensDiagramId: null,
          });
        }
        for (const e of INITIAL_EDGES) {
          map.edges.push({ id: e.id, source: e.source, target: e.target, ...(e.label != null && { label: e.label }) });
        }
        for (const t of INITIAL_TOURS) {
          map.tours.push({
            id: t.id,
            name: t.name,
            description: t.description,
            createdAt: stamp,
            updatedAt: stamp,
            diagramId: MAP_DIAGRAM_ID,
            stops: storedStops(t.stops),
          });
        }
      }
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
