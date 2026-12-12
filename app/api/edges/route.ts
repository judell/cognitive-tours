import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { applyEdgeFields, edgeStyleData, endsOf, handlesDiagramData, linkAcrossDiagrams } from '@/app/lib/db-mappers';
import type { WaypointEdge } from '@/app/lib/types';

export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as WaypointEdge;
    if (!body.id || !body.source || !body.target) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const style = edgeStyleData(body);
    if ('error' in style) return Response.json({ error: style.error }, { status: 400 });
    return await updateMap(async map => {
      // The diagram the attachment points are pinned on (a known one), or null.
      const pin = await handlesDiagramData(body, async d => map.diagrams.some(x => x.id === d));
      if ('error' in pin) return Response.json({ error: pin.error }, { status: 400 });
      // A link belongs where its ends are: both on one diagram, by home,
      // appearance or as its door (linkAcrossDiagrams). An end that
      // doesn't exist yet is let through, as before; undo restores waypoints
      // first and the map never shows a link without both ends.
      const across = linkAcrossDiagrams(...endsOf(map, body.source, body.target));
      if (across) return Response.json({ error: across }, { status: 400 });
      if (map.edges.some(e => e.id === body.id)) {
        return Response.json({ error: 'Failed to create edge' }, { status: 500 });
      }
      const edge: WaypointEdge = { id: body.id, source: body.source, target: body.target };
      if (body.label != null) edge.label = body.label;
      applyEdgeFields(edge, { ...style.data, ...pin.data });
      map.edges.push(edge);
      return Response.json(edge);
    });
  } catch {
    return Response.json({ error: 'Failed to create edge' }, { status: 500 });
  }
}
