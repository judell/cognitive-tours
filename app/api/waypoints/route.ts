import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { toWaypoint } from '@/app/lib/db-mappers';
import { MAP_DIAGRAM_ID, type Waypoint } from '@/app/lib/types';

export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Waypoint;
    if (!body.id || !body.label || !body.type || !body.position) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    // The diagram it is drawn on (Map unless told otherwise) and, for a door,
    // the one it opens; both must exist, and a door never opens its own diagram.
    const diagramId = body.diagramId || MAP_DIAGRAM_ID;
    const opensDiagramId = body.opensDiagramId || null;
    if (!(await prisma.diagram.findUnique({ where: { id: diagramId } }))) {
      return Response.json({ error: `Unknown diagram ${diagramId}` }, { status: 400 });
    }
    if (opensDiagramId !== null) {
      if (opensDiagramId === diagramId) {
        return Response.json({ error: 'A door cannot open its own diagram' }, { status: 400 });
      }
      if (!(await prisma.diagram.findUnique({ where: { id: opensDiagramId } }))) {
        return Response.json({ error: `Unknown diagram ${opensDiagramId}` }, { status: 400 });
      }
    }
    const row = await prisma.waypoint.create({
      data: {
        id: body.id,
        label: body.label,
        type: body.type,
        description: body.description ?? null,
        notes: body.notes ?? null,
        filePath: body.filePath ?? null,
        posX: body.position.x,
        posY: body.position.y,
        diagramId,
        opensDiagramId,
      },
    });
    return Response.json(toWaypoint(row));
  } catch {
    return Response.json({ error: 'Failed to create waypoint' }, { status: 500 });
  }
}
