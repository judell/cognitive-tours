import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { positionOf, toAppearance } from '@/app/lib/db-mappers';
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
    const row = await prisma.appearance.update({
      where: { waypointId_diagramId: { waypointId, diagramId } },
      data: { posX: position.x, posY: position.y },
    });
    return Response.json(toAppearance(row));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Appearance not found' }, { status: 404 });
    }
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
    await prisma.appearance.delete({ where: { waypointId_diagramId: { waypointId, diagramId } } });
    return Response.json({ waypointId, diagramId });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Appearance not found' }, { status: 404 });
    }
    console.error(`appearance delete failed waypoint=${waypointId} diagram=${diagramId}`, err);
    return Response.json({ error: 'Failed to delete appearance' }, { status: 500 });
  }
}
