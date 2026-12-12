import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { positionOf } from '@/app/lib/db-mappers';
import { MAP_DIAGRAM_ID, type Appearance } from '@/app/lib/types';

/**
 * Shows a waypoint on another diagram (Dec 11): `{ waypointId, diagramId,
 * position }`. Refused (400) for an unknown waypoint or diagram, the
 * waypoint's home diagram, the diagram it opens (it is the frame box there),
 * or a diagram it already appears on.
 */
export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Partial<Appearance>;
    const position = positionOf(body.position);
    if (!body.waypointId || !body.diagramId || !position) {
      return Response.json({ error: 'waypointId, diagramId and position {x, y} are required' }, { status: 400 });
    }
    const { waypointId, diagramId } = body;
    return await updateMap(map => {
      const waypoint = map.waypoints.find(w => w.id === waypointId);
      if (!waypoint) return Response.json({ error: `Unknown waypoint ${waypointId}` }, { status: 400 });
      if (!map.diagrams.some(d => d.id === diagramId)) {
        return Response.json({ error: `Unknown diagram ${diagramId}` }, { status: 400 });
      }
      if ((waypoint.diagramId ?? MAP_DIAGRAM_ID) === diagramId) {
        return Response.json({ error: 'A waypoint cannot appear on its own home diagram' }, { status: 400 });
      }
      if (waypoint.opensDiagramId === diagramId) {
        return Response.json({ error: 'A door cannot appear on the diagram it opens' }, { status: 400 });
      }
      if (map.appearances.some(a => a.waypointId === waypointId && a.diagramId === diagramId)) {
        return Response.json({ error: 'This waypoint already appears on that diagram' }, { status: 400 });
      }
      const appearance: Appearance = { waypointId, diagramId, position };
      map.appearances.push(appearance);
      return Response.json(appearance, { status: 201 });
    });
  } catch (err) {
    console.error('appearance create failed', err);
    return Response.json({ error: 'Failed to create appearance' }, { status: 500 });
  }
}
