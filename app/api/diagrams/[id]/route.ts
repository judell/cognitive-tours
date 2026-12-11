import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { toDiagram } from '@/app/lib/db-mappers';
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
    const row = await prisma.diagram.update({ where: { id }, data: { name } });
    return Response.json(toDiagram(row));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Diagram not found' }, { status: 404 });
    }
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
    const diagram = await prisma.diagram.findUnique({ where: { id } });
    if (!diagram) return Response.json({ error: 'Diagram not found' }, { status: 404 });
    const [waypoints, tours] = await Promise.all([
      prisma.waypoint.count({ where: { diagramId: id } }),
      prisma.tour.count({ where: { diagramId: id } }),
    ]);
    if (waypoints > 0 || tours > 0) {
      return Response.json(
        { error: `This diagram still holds ${waypoints} waypoint(s) and ${tours} tour(s); move or delete them first` },
        { status: 400 },
      );
    }
    await prisma.$transaction([
      prisma.waypoint.updateMany({ where: { opensDiagramId: id }, data: { opensDiagramId: null } }),
      prisma.appearance.deleteMany({ where: { diagramId: id } }),
      prisma.diagram.delete({ where: { id } }),
    ]);
    return Response.json({ id });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return Response.json({ error: 'Diagram not found' }, { status: 404 });
    }
    console.error(`diagram delete failed id=${id}`, err);
    return Response.json({ error: 'Failed to delete diagram' }, { status: 500 });
  }
}
