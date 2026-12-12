import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { positionOf } from '@/app/lib/db-mappers';
import type { Appearance } from '@/app/lib/types';

type Params = { params: Promise<{ waypointId: string; diagramId: string }> };

/** Moves a waypoint's appearance on one diagram (Dec 11): `{ position }`. */
export async function PUT(request: Request, { params }: Params) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { waypointId, diagramId } = await params;
  try {
    const body = (await request.json()) as Partial<Appearance>;
    const position = positionOf(body.position);
    if (!position) return Response.json({ error: 'position {x, y} is required' }, { status: 400 });
    return await updateMap(map => {
      const appearance = map.appearances.find(a => a.waypointId === waypointId && a.diagramId === diagramId);
      if (!appearance) return Response.json({ error: 'Appearance not found' }, { status: 404 });
      appearance.position = position;
      return Response.json(appearance);
    });
  } catch (err) {
    console.error(`appearance update failed waypoint=${waypointId} diagram=${diagramId}`, err);
    return Response.json({ error: 'Failed to update appearance' }, { status: 500 });
  }
}

/** Removes a waypoint from one diagram it appears on; the waypoint stays at home. */
export async function DELETE(request: Request, { params }: Params) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { waypointId, diagramId } = await params;
  try {
    return await updateMap(map => {
      const before = map.appearances.length;
      map.appearances = map.appearances.filter(a => !(a.waypointId === waypointId && a.diagramId === diagramId));
      if (map.appearances.length === before) return Response.json({ error: 'Appearance not found' }, { status: 404 });
      return Response.json({ waypointId, diagramId });
    });
  } catch (err) {
    console.error(`appearance delete failed waypoint=${waypointId} diagram=${diagramId}`, err);
    return Response.json({ error: 'Failed to delete appearance' }, { status: 500 });
  }
}
