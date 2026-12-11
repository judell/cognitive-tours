import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { toWaypoint } from '@/app/lib/db-mappers';
import type { Waypoint } from '@/app/lib/types';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<Waypoint>;

    // Moving to another diagram, or becoming (or ceasing to be) a door: the
    // diagrams must exist and a door never opens its own diagram. A move is
    // allowed even if the waypoint has links; a link whose ends are then on
    // different diagrams stays in the data but is drawn on no diagram until
    // its other end follows.
    const diagramData: { diagramId?: string; opensDiagramId?: string | null } = {};
    if (body.diagramId !== undefined || body.opensDiagramId !== undefined) {
      const current = await prisma.waypoint.findUnique({ where: { id } });
      if (!current) return Response.json({ error: 'Waypoint not found' }, { status: 404 });
      if (body.diagramId !== undefined) {
        if (!body.diagramId) return Response.json({ error: 'diagramId must not be empty' }, { status: 400 });
        if (!(await prisma.diagram.findUnique({ where: { id: body.diagramId } }))) {
          return Response.json({ error: `Unknown diagram ${body.diagramId}` }, { status: 400 });
        }
        diagramData.diagramId = body.diagramId;
      }
      if (body.opensDiagramId !== undefined) {
        const opens = body.opensDiagramId || null;
        if (opens !== null && !(await prisma.diagram.findUnique({ where: { id: opens } }))) {
          return Response.json({ error: `Unknown diagram ${opens}` }, { status: 400 });
        }
        diagramData.opensDiagramId = opens;
      }
      const finalDiagram = diagramData.diagramId ?? current.diagramId;
      const finalOpens = diagramData.opensDiagramId === undefined ? current.opensDiagramId : diagramData.opensDiagramId;
      if (finalOpens !== null && finalOpens === finalDiagram) {
        return Response.json({ error: 'A door cannot open its own diagram' }, { status: 400 });
      }
    }

    const row = await prisma.waypoint.update({
      where: { id },
      data: {
        ...(body.label !== undefined && { label: body.label }),
        ...(body.type !== undefined && { type: body.type }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.notes !== undefined && { notes: body.notes ?? null }),
        ...(body.filePath !== undefined && { filePath: body.filePath || null }),
        ...(body.position !== undefined && { posX: body.position.x, posY: body.position.y }),
        ...diagramData,
      },
    });
    return Response.json(toWaypoint(row));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Waypoint not found' }, { status: 404 });
    }
    return Response.json({ error: 'Failed to update waypoint' }, { status: 500 });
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
    await prisma.waypoint.delete({ where: { id } });
    return Response.json({ id });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Waypoint not found' }, { status: 404 });
    }
    return Response.json({ error: 'Failed to delete waypoint' }, { status: 500 });
  }
}
