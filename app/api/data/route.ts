import { prisma } from '@/app/lib/db';
import { toAppearance, toDiagram, toWaypoint, toEdge, toTour } from '@/app/lib/db-mappers';
import { INITIAL_DIAGRAMS, INITIAL_WAYPOINTS, INITIAL_EDGES, INITIAL_TOURS } from '@/app/lib/mock-data';
import { MAP_DIAGRAM_ID } from '@/app/lib/types';

export async function GET() {
  try {
    // Team sites set SEED_ON_EMPTY=false so a new team's database starts empty
    // instead of with the self-documentation map.
    const seedOnEmpty = process.env.SEED_ON_EMPTY !== 'false';
    const count = await prisma.waypoint.count();
    if (seedOnEmpty && count === 0) {
      for (const d of INITIAL_DIAGRAMS) {
        await prisma.diagram.upsert({ where: { id: d.id }, update: {}, create: d });
      }
      for (const w of INITIAL_WAYPOINTS) {
        await prisma.waypoint.create({
          data: {
            id: w.id,
            label: w.label,
            type: w.type,
            description: w.description,
            notes: w.notes ?? null,
            posX: w.position.x,
            posY: w.position.y,
          },
        });
      }
      for (const e of INITIAL_EDGES) {
        await prisma.edge.create({
          data: { id: e.id, source: e.source, target: e.target, label: e.label ?? null },
        });
      }
      for (const t of INITIAL_TOURS) {
        await prisma.tour.create({
          data: {
            id: t.id,
            name: t.name,
            description: t.description,
            waypoints: {
              create: t.stops.map((s, order) => ({
                waypointId: s.waypointId,
                order,
                narrative: s.narrative?.trim() || null,
              })),
            },
          },
        });
      }
    }

    // Every diagramId names a diagram, and d-map always exists. A database
    // that got its columns without the migration (a dev.db synced with db
    // push, a restore from an old backup) has waypoints on d-map but no
    // Diagram row: put it there now, so no separate repair step is needed.
    if ((await prisma.diagram.count({ where: { id: MAP_DIAGRAM_ID } })) === 0) {
      await prisma.diagram.create({ data: { id: MAP_DIAGRAM_ID, name: 'Map' } });
    }

    const [diagramRows, waypointRows, appearanceRows, edgeRows, tourRows] = await Promise.all([
      prisma.diagram.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.waypoint.findMany(),
      prisma.appearance.findMany(),
      prisma.edge.findMany(),
      prisma.tour.findMany({ include: { waypoints: true } }),
    ]);

    return Response.json({
      diagrams: diagramRows.map(toDiagram),
      waypoints: waypointRows.map(toWaypoint),
      appearances: appearanceRows.map(toAppearance),
      edges: edgeRows.map(toEdge),
      tours: tourRows.map(toTour),
    });
  } catch (err) {
    console.error('Failed to load data:', err);
    return Response.json({ error: 'Failed to load data', detail: String(err) }, { status: 500 });
  }
}
