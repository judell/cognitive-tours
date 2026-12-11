import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { toTour } from '@/app/lib/db-mappers';
import type { Tour } from '@/app/lib/types';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<Tour>;
    // The tour's diagram must exist, and every stop in a new list must be a
    // waypoint (on any diagram since Dec 11, tour-across-diagrams).
    if (body.diagramId !== undefined || body.stops !== undefined) {
      const current = await prisma.tour.findUnique({ where: { id }, include: { waypoints: true } });
      if (!current) return Response.json({ error: 'Tour not found' }, { status: 404 });
      if (body.diagramId !== undefined) {
        if (!body.diagramId) return Response.json({ error: 'diagramId must not be empty' }, { status: 400 });
        if (!(await prisma.diagram.findUnique({ where: { id: body.diagramId } }))) {
          return Response.json({ error: `Unknown diagram ${body.diagramId}` }, { status: 400 });
        }
      }
    }
    const row = await prisma.$transaction(async (tx) => {
      if (body.stops !== undefined) {
        await tx.tourWaypoint.deleteMany({ where: { tourId: id } });
        await tx.tourWaypoint.createMany({
          data: body.stops.map((s, order) => ({
            tourId: id,
            waypointId: s.waypointId,
            order,
            narrative: s.narrative?.trim() || null,
          })),
        });
      }
      return tx.tour.update({
        where: { id },
        data: {
          ...(body.name !== undefined && { name: body.name }),
          ...(body.description !== undefined && { description: body.description }),
          ...(body.author !== undefined && { author: body.author.trim() || null }),
          ...(body.diagramId !== undefined && { diagramId: body.diagramId }),
          // Explicit so a stops-only save (empty field update) still counts as a change.
          updatedAt: new Date(),
        },
        include: { waypoints: true },
      });
    });
    return Response.json(toTour(row));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Tour not found' }, { status: 404 });
    }
    return Response.json({ error: 'Failed to update tour' }, { status: 500 });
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
    await prisma.tour.delete({ where: { id } });
    return Response.json({ id });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Tour not found' }, { status: 404 });
    }
    return Response.json({ error: 'Failed to delete tour' }, { status: 500 });
  }
}
