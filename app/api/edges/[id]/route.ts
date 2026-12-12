import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { updateMap } from '@/app/lib/map-store';
import { applyEdgeFields, edgeStyleData, endsOf, handlesDiagramData, linkAcrossDiagrams } from '@/app/lib/db-mappers';
import type { WaypointEdge } from '@/app/lib/types';

/**
 * Changes a link: its label, its two ends (Reverse, reconnect), the symbol at
 * each end, its line style, its attachment points and the diagram they are
 * pinned on (handlesDiagramId, a known diagram or null). Fields left out stay
 * as they are.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<WaypointEdge>;
    if (body.source !== undefined && !body.source) {
      return Response.json({ error: 'source must not be empty' }, { status: 400 });
    }
    if (body.target !== undefined && !body.target) {
      return Response.json({ error: 'target must not be empty' }, { status: 400 });
    }
    const style = edgeStyleData(body);
    if ('error' in style) return Response.json({ error: style.error }, { status: 400 });
    return await updateMap(async map => {
      // The diagram the attachment points are pinned on (a known one), or null.
      const pin = await handlesDiagramData(body, async d => map.diagrams.some(x => x.id === d));
      if ('error' in pin) return Response.json({ error: pin.error }, { status: 400 });
      const edge = map.edges.find(e => e.id === id);
      if (!edge) return Response.json({ error: 'Edge not found' }, { status: 404 });
      // Moving an end (reconnect, Reverse): both ends must stay on one common
      // diagram, by home, appearance or as its door (linkAcrossDiagrams).
      if (body.source !== undefined || body.target !== undefined) {
        const across = linkAcrossDiagrams(...endsOf(map, body.source ?? edge.source, body.target ?? edge.target));
        if (across) return Response.json({ error: across }, { status: 400 });
      }
      if (body.label !== undefined) {
        if (body.label) edge.label = body.label;
        else delete edge.label;
      }
      if (body.source !== undefined) edge.source = body.source;
      if (body.target !== undefined) edge.target = body.target;
      applyEdgeFields(edge, { ...style.data, ...pin.data });
      return Response.json(edge);
    });
  } catch (err) {
    // The client only sees "Failed to update link"; the reason goes to the server log.
    console.error(`edge update failed id=${id}`, err);
    return Response.json({ error: 'Failed to update edge' }, { status: 500 });
  }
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
      if (!map.edges.some(e => e.id === id)) return Response.json({ error: 'Edge not found' }, { status: 404 });
      map.edges = map.edges.filter(e => e.id !== id);
      return Response.json({ id });
    });
  } catch {
    return Response.json({ error: 'Failed to delete edge' }, { status: 500 });
  }
}
