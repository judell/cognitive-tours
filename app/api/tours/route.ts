import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { stopOffDiagram, toTour } from '@/app/lib/db-mappers';
import { MAP_DIAGRAM_ID, type Tour } from '@/app/lib/types';

export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Tour;
    if (!body.id || !body.name) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const diagramId = body.diagramId || MAP_DIAGRAM_ID;
    if (!(await prisma.diagram.findUnique({ where: { id: diagramId } }))) {
      return Response.json({ error: `Unknown diagram ${diagramId}` }, { status: 400 });
    }
    const stops = body.stops ?? [];
    const stopIds = stops.map(s => s.waypointId);
    const offDiagram = stopOffDiagram(stops, diagramId, await prisma.waypoint.findMany({
      where: { id: { in: stopIds } },
      select: { id: true, label: true, diagramId: true, opensDiagramId: true },
    }), await prisma.appearance.findMany({
      where: { waypointId: { in: stopIds }, diagramId },
      select: { waypointId: true, diagramId: true },
    }));
    if (offDiagram) return Response.json({ error: offDiagram }, { status: 400 });
    const row = await prisma.tour.create({
      data: {
        id: body.id,
        name: body.name,
        description: body.description ?? '',
        author: body.author?.trim() || null,
        diagramId,
        waypoints: {
          create: (body.stops ?? []).map((s, order) => ({
            waypointId: s.waypointId,
            order,
            narrative: s.narrative?.trim() || null,
          })),
        },
      },
      include: { waypoints: true },
    });
    return Response.json(toTour(row));
  } catch {
    return Response.json({ error: 'Failed to create tour' }, { status: 500 });
  }
}
