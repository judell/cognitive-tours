import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { MAP_DIAGRAM_ID, type Waypoint } from '@/app/lib/types';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<Waypoint>;
    return await updateMap(map => {
      const w = map.waypoints.find(x => x.id === id);
      if (!w) return Response.json({ error: 'Waypoint not found' }, { status: 404 });
      const known = (d: string) => map.diagrams.some(x => x.id === d);

      // Moving to another diagram, or becoming (or ceasing to be) a door: the
      // diagrams must exist and a door never opens its own diagram. A move is
      // allowed even if the waypoint has links; a link whose ends are then on
      // different diagrams stays in the data but is drawn on no diagram until
      // its other end follows. An appearance on the diagram it moves home to,
      // or on the diagram it now opens (it is the frame box there), goes
      // (Dec 11): a waypoint never appears where it already is.
      let diagramId: string | undefined;
      let opensDiagramId: string | null | undefined;
      if (body.diagramId !== undefined) {
        if (!body.diagramId) return Response.json({ error: 'diagramId must not be empty' }, { status: 400 });
        if (!known(body.diagramId)) {
          return Response.json({ error: `Unknown diagram ${body.diagramId}` }, { status: 400 });
        }
        diagramId = body.diagramId;
      }
      if (body.opensDiagramId !== undefined) {
        const opens = body.opensDiagramId || null;
        if (opens !== null && !known(opens)) {
          return Response.json({ error: `Unknown diagram ${opens}` }, { status: 400 });
        }
        opensDiagramId = opens;
      }
      const finalDiagram = diagramId ?? w.diagramId ?? MAP_DIAGRAM_ID;
      const finalOpens = opensDiagramId === undefined ? (w.opensDiagramId ?? null) : opensDiagramId;
      if (finalOpens !== null && finalOpens === finalDiagram) {
        return Response.json({ error: 'A door cannot open its own diagram' }, { status: 400 });
      }

      if (body.label !== undefined) w.label = body.label;
      if (body.type !== undefined) w.type = body.type;
      if (body.description !== undefined) setOptional(w, 'description', body.description);
      if (body.notes !== undefined) setOptional(w, 'notes', body.notes);
      if (body.filePath !== undefined) setOptional(w, 'filePath', body.filePath || null);
      if (body.position !== undefined) w.position = { x: body.position.x, y: body.position.y };
      if (diagramId !== undefined) w.diagramId = diagramId;
      if (opensDiagramId !== undefined) w.opensDiagramId = opensDiagramId;

      const supersededOn = [diagramId, opensDiagramId].filter((d): d is string => typeof d === 'string' && d !== '');
      if (supersededOn.length > 0) {
        map.appearances = map.appearances.filter(a => !(a.waypointId === id && supersededOn.includes(a.diagramId)));
      }
      return Response.json(w);
    });
  } catch {
    return Response.json({ error: 'Failed to update waypoint' }, { status: 500 });
  }
}

/** An optional text field: null clears it (the database's null), anything else sets it. */
function setOptional(w: Waypoint, key: 'description' | 'notes' | 'filePath', value: string | null | undefined) {
  if (value == null) delete w[key];
  else w[key] = value;
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    return await updateMap(map => {
      if (!map.waypoints.some(w => w.id === id)) {
        return Response.json({ error: 'Waypoint not found' }, { status: 404 });
      }
      // Its appearances go with it (Dec 11); its links and tour stops stay in
      // the data, as before (undo restores the waypoint with the same id).
      map.waypoints = map.waypoints.filter(w => w.id !== id);
      map.appearances = map.appearances.filter(a => a.waypointId !== id);
      return Response.json({ id });
    });
  } catch {
    return Response.json({ error: 'Failed to delete waypoint' }, { status: 500 });
  }
}
