import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { MAP_DIAGRAM_ID, type Waypoint } from '@/app/lib/types';

export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Waypoint;
    if (!body.id || !body.label || !body.type || !body.position) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    // The diagram it is drawn on (Map unless told otherwise) and, for a door,
    // the one it opens; both must exist, and a door never opens its own diagram.
    const diagramId = body.diagramId || MAP_DIAGRAM_ID;
    const opensDiagramId = body.opensDiagramId || null;
    return await updateMap(map => {
      const known = (id: string) => map.diagrams.some(d => d.id === id);
      if (!known(diagramId)) {
        return Response.json({ error: `Unknown diagram ${diagramId}` }, { status: 400 });
      }
      if (opensDiagramId !== null) {
        if (opensDiagramId === diagramId) {
          return Response.json({ error: 'A door cannot open its own diagram' }, { status: 400 });
        }
        if (!known(opensDiagramId)) {
          return Response.json({ error: `Unknown diagram ${opensDiagramId}` }, { status: 400 });
        }
      }
      if (map.waypoints.some(w => w.id === body.id)) {
        return Response.json({ error: 'Failed to create waypoint' }, { status: 500 });
      }
      const waypoint: Waypoint = {
        id: body.id,
        label: body.label,
        type: body.type,
        ...(body.description != null && { description: body.description }),
        ...(body.notes != null && { notes: body.notes }),
        ...(body.filePath != null && { filePath: body.filePath }),
        position: { x: body.position.x, y: body.position.y },
        diagramId,
        opensDiagramId,
      };
      map.waypoints.push(waypoint);
      return Response.json(waypoint);
    });
  } catch {
    return Response.json({ error: 'Failed to create waypoint' }, { status: 500 });
  }
}
