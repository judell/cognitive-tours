import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { edgeStyleData, handlesDiagramData, linkAcrossDiagrams, toEdge } from '@/app/lib/db-mappers';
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
    // The diagram the attachment points are pinned on (a known one), or null.
    const pin = await handlesDiagramData(
      body,
      async d => (await prisma.diagram.count({ where: { id: d } })) > 0,
    );
    if ('error' in pin) return Response.json({ error: pin.error }, { status: 400 });
    // A link belongs where its ends are: both on one diagram, by home,
    // appearance or as its door (linkAcrossDiagrams). An end that
    // doesn't exist yet is let through, as before; undo restores waypoints
    // first and the map never shows a link without both ends.
    const ends = await prisma.waypoint.findMany({
      where: { id: { in: [body.source, body.target] } },
      select: { id: true, diagramId: true, opensDiagramId: true },
    });
    const appearances = await prisma.appearance.findMany({
      where: { waypointId: { in: [body.source, body.target] } },
      select: { waypointId: true, diagramId: true },
    });
    const across = linkAcrossDiagrams(ends, appearances);
    if (across) return Response.json({ error: across }, { status: 400 });
    const row = await prisma.edge.create({
      data: {
        id: body.id,
        source: body.source,
        target: body.target,
        label: body.label ?? null,
        ...style.data,
        ...pin.data,
      },
    });
    return Response.json(toEdge(row));
  } catch {
    return Response.json({ error: 'Failed to create edge' }, { status: 500 });
  }
}
