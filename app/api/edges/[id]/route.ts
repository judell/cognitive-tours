import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { edgeStyleData, handlesDiagramData, linkAcrossDiagrams, toEdge } from '@/app/lib/db-mappers';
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
    // The diagram the attachment points are pinned on (a known one), or null.
    const pin = await handlesDiagramData(
      body,
      async d => (await prisma.diagram.count({ where: { id: d } })) > 0,
    );
    if ('error' in pin) return Response.json({ error: pin.error }, { status: 400 });
    // Moving an end (reconnect, Reverse): both ends must stay on one common
    // diagram, by home, appearance or as its door (linkAcrossDiagrams).
    if (body.source !== undefined || body.target !== undefined) {
      const current = await prisma.edge.findUnique({ where: { id } });
      if (!current) return Response.json({ error: 'Edge not found' }, { status: 404 });
      const source = body.source ?? current.source;
      const target = body.target ?? current.target;
      const ends = await prisma.waypoint.findMany({
        where: { id: { in: [source, target] } },
        select: { id: true, diagramId: true, opensDiagramId: true },
      });
      const appearances = await prisma.appearance.findMany({
        where: { waypointId: { in: [source, target] } },
        select: { waypointId: true, diagramId: true },
      });
      const across = linkAcrossDiagrams(ends, appearances);
      if (across) return Response.json({ error: across }, { status: 400 });
    }
    const row = await prisma.edge.update({
      where: { id },
      data: {
        ...(body.label !== undefined && { label: body.label || null }),
        ...(body.source !== undefined && { source: body.source }),
        ...(body.target !== undefined && { target: body.target }),
        ...style.data,
        ...pin.data,
      },
    });
    return Response.json(toEdge(row));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Edge not found' }, { status: 404 });
    }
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
    await prisma.edge.delete({ where: { id } });
    return Response.json({ id });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Edge not found' }, { status: 404 });
    }
    return Response.json({ error: 'Failed to delete edge' }, { status: 500 });
  }
}
