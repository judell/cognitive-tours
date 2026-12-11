import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { positionOf, toAppearance } from '@/app/lib/db-mappers';
import type { Appearance } from '@/app/lib/types';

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
    const waypoint = await prisma.waypoint.findUnique({ where: { id: body.waypointId } });
    if (!waypoint) return Response.json({ error: `Unknown waypoint ${body.waypointId}` }, { status: 400 });
    if (!(await prisma.diagram.findUnique({ where: { id: body.diagramId } }))) {
      return Response.json({ error: `Unknown diagram ${body.diagramId}` }, { status: 400 });
    }
    if (waypoint.diagramId === body.diagramId) {
      return Response.json({ error: 'A waypoint cannot appear on its own home diagram' }, { status: 400 });
    }
    if (waypoint.opensDiagramId === body.diagramId) {
      return Response.json({ error: 'A door cannot appear on the diagram it opens' }, { status: 400 });
    }
    const row = await prisma.appearance.create({
      data: { waypointId: body.waypointId, diagramId: body.diagramId, posX: position.x, posY: position.y },
    });
    return Response.json(toAppearance(row), { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return Response.json({ error: 'This waypoint already appears on that diagram' }, { status: 400 });
    }
    console.error('appearance create failed', err);
    return Response.json({ error: 'Failed to create appearance' }, { status: 500 });
  }
}
