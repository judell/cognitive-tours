import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { MAP_DIAGRAM_ID, type Diagram } from '@/app/lib/types';

/** Renames a diagram: `{ name }`. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<Diagram>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return Response.json({ error: 'name is required' }, { status: 400 });
    return await updateMap(map => {
      const diagram = map.diagrams.find(d => d.id === id);
      if (!diagram) return Response.json({ error: 'Diagram not found' }, { status: 404 });
      diagram.name = name;
      return Response.json(diagram);
    });
  } catch (err) {
    console.error(`diagram update failed id=${id}`, err);
    return Response.json({ error: 'Failed to update diagram' }, { status: 500 });
  }
}

/**
 * Deletes an empty diagram. d-map, and a diagram that is still home to
 * waypoints or holds tours, are refused (400): move or delete what is on it
 * first. Every door that opened the deleted diagram stops being a door, and
 * every appearance on it goes (Dec 11): those waypoints stay at home.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    if (id === MAP_DIAGRAM_ID) {
      return Response.json({ error: 'The Map diagram cannot be deleted' }, { status: 400 });
    }
    return await updateMap(map => {
      if (!map.diagrams.some(d => d.id === id)) return Response.json({ error: 'Diagram not found' }, { status: 404 });
      const waypoints = map.waypoints.filter(w => (w.diagramId ?? MAP_DIAGRAM_ID) === id).length;
      const tours = map.tours.filter(t => (t.diagramId ?? MAP_DIAGRAM_ID) === id).length;
      if (waypoints > 0 || tours > 0) {
        return Response.json(
          { error: `This diagram still holds ${waypoints} waypoint(s) and ${tours} tour(s); move or delete them first` },
          { status: 400 },
        );
      }
      for (const w of map.waypoints) if (w.opensDiagramId === id) w.opensDiagramId = null;
      map.appearances = map.appearances.filter(a => a.diagramId !== id);
      map.diagrams = map.diagrams.filter(d => d.id !== id);
      return Response.json({ id });
    });
  } catch (err) {
    console.error(`diagram delete failed id=${id}`, err);
    return Response.json({ error: 'Failed to delete diagram' }, { status: 500 });
  }
}
