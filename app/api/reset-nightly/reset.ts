import type { PrismaClient } from '@/app/generated/prisma/client';
import type { Appearance, Diagram, Tour, Waypoint, WaypointEdge } from '@/app/lib/types';
import { MAP_DIAGRAM_ID } from '@/app/lib/types';
import demoCanonical from '@/backups/demo-canonical.json';
import demoFlask from '@/backups/demo-flask.json';

/**
 * The hourly reset of a demo site (route.ts beside this file).
 *
 * It deletes the whole map, so it runs only when a site has opted in AND is
 * named as a demo: a slip in one setting on a team site or the owner's own
 * site can't wipe a real map.
 *   RESET_NIGHTLY_FROM        demo-canonical | demo-flask | empty
 *   NEXT_PUBLIC_PROJECT_NAME  must contain the word "demo" (any case)
 * The copies are the committed reset files in backups/, bundled at build
 * time, so refreshing one of those files changes what the next reset puts
 * back (after a deploy).
 */
export interface SiteData {
  diagrams?: Diagram[]; // backups before Dec 10 have none: everything is on d-map
  waypoints: Waypoint[];
  edges: WaypointEdge[];
  tours: Tour[];
  appearances?: Appearance[]; // copies before Dec 11 have none
}

const SOURCES: Record<string, SiteData> = {
  'demo-canonical': demoCanonical as unknown as SiteData,
  'demo-flask': demoFlask as unknown as SiteData,
  empty: { waypoints: [], edges: [], tours: [] },
};

export type ResetPlan = { source: string; data: SiteData } | { skip: string };

export function resetPlan(env: Record<string, string | undefined>): ResetPlan {
  const from = env.RESET_NIGHTLY_FROM?.trim();
  if (!from) return { skip: 'RESET_NIGHTLY_FROM is not set' };
  const data = SOURCES[from];
  if (!data) return { skip: `RESET_NIGHTLY_FROM "${from}" is not one of ${Object.keys(SOURCES).join(', ')}` };
  const project = env.NEXT_PUBLIC_PROJECT_NAME?.trim() ?? '';
  if (!/\bdemo\b/i.test(project)) return { skip: `project "${project}" is not a demo site` };
  return { source: from, data };
}

const date = (value: string | undefined): Date | undefined => (value ? new Date(value) : undefined);

/**
 * The diagrams a backup puts back: its own list, with d-map "Map" added when
 * the backup predates diagrams or left it out, so every waypoint and tour
 * without a diagramId has somewhere to be.
 */
export function diagramsOf(data: { diagrams?: Diagram[] }): Diagram[] {
  const diagrams = data.diagrams ?? [];
  if (diagrams.some(d => d.id === MAP_DIAGRAM_ID)) return diagrams;
  return [{ id: MAP_DIAGRAM_ID, name: 'Map', createdAt: new Date(0).toISOString() }, ...diagrams];
}

/** Replace the whole map with `data`, in one transaction (all or nothing). */
export async function applyReset(prisma: PrismaClient, data: SiteData): Promise<void> {
  await prisma.$transaction([
    prisma.appearance.deleteMany(),
    prisma.tourWaypoint.deleteMany(),
    prisma.tour.deleteMany(),
    prisma.edge.deleteMany(),
    prisma.waypoint.deleteMany(),
    prisma.diagram.deleteMany(),
    prisma.diagram.createMany({
      data: diagramsOf(data).map(d => ({ id: d.id, name: d.name, createdAt: date(d.createdAt) })),
    }),
    prisma.waypoint.createMany({
      data: data.waypoints.map(w => ({
        id: w.id,
        label: w.label,
        type: w.type,
        description: w.description ?? null,
        notes: w.notes ?? null,
        filePath: w.filePath ?? null,
        posX: w.position.x,
        posY: w.position.y,
        diagramId: w.diagramId ?? MAP_DIAGRAM_ID,
        opensDiagramId: w.opensDiagramId ?? null,
      })),
    }),
    prisma.appearance.createMany({
      data: (data.appearances ?? []).map(a => ({ waypointId: a.waypointId, diagramId: a.diagramId, posX: a.position.x, posY: a.position.y })),
    }),
    prisma.edge.createMany({
      data: data.edges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label ?? null,
        startMarker: e.startMarker ?? null,
        endMarker: e.endMarker ?? null,
        lineStyle: e.lineStyle ?? null,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        handlesDiagramId: e.handlesDiagramId ?? null,
      })),
    }),
    ...data.tours.map(t =>
      prisma.tour.create({
        data: {
          id: t.id,
          name: t.name,
          description: t.description ?? '',
          author: t.author?.trim() || null,
          diagramId: t.diagramId ?? MAP_DIAGRAM_ID,
          createdAt: date(t.createdAt),
          updatedAt: date(t.updatedAt),
          waypoints: {
            create: t.stops.map((s, order) => ({ waypointId: s.waypointId, order, narrative: s.narrative?.trim() || null })),
          },
        },
      })
    ),
  ]);
}
