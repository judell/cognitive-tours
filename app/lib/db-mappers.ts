import type {
  Appearance as DbAppearance,
  Diagram as DbDiagram,
  Waypoint as DbWaypoint,
  Edge as DbEdge,
  Tour as DbTour,
  TourWaypoint as DbTourWaypoint,
} from '../generated/prisma/client';
import type { Appearance, Diagram, Waypoint, WaypointEdge, Tour, TourStop, WaypointType, EdgeMarker, LineStyle, HandleId } from './types';
import { EDGE_MARKERS, HANDLE_IDS, LINE_STYLES, MAP_DIAGRAM_ID } from './types';

type EdgeStyleKey = 'startMarker' | 'endMarker' | 'lineStyle' | 'sourceHandle' | 'targetHandle';
const EDGE_STYLE_FIELDS: { key: EdgeStyleKey; allowed: readonly string[] }[] = [
  { key: 'startMarker', allowed: EDGE_MARKERS },
  { key: 'endMarker', allowed: EDGE_MARKERS },
  { key: 'lineStyle', allowed: LINE_STYLES },
  { key: 'sourceHandle', allowed: HANDLE_IDS },
  { key: 'targetHandle', allowed: HANDLE_IDS },
];

/**
 * The optional look-and-attachment fields of a link in a request body,
 * checked, as Prisma column data (the reverse of toEdge). Each may be left
 * out (unchanged), null or '' (cleared), or one of its allowed values.
 */
export function edgeStyleData(
  body: Partial<WaypointEdge>,
): { data: Partial<Record<EdgeStyleKey, string | null>> } | { error: string } {
  const data: Partial<Record<EdgeStyleKey, string | null>> = {};
  for (const { key, allowed } of EDGE_STYLE_FIELDS) {
    const value = body[key] as string | null | undefined;
    if (value === undefined) continue;
    if (value === null || value === '') data[key] = null;
    else if (allowed.includes(value)) data[key] = value;
    else return { error: `${key} must be one of ${allowed.join(', ')}` };
  }
  return { data };
}

/**
 * The `handlesDiagramId` of a link in a request body (Dec 11,
 * link-sides-per-diagram): left out (unchanged), null or '' (unpinned), or
 * the id of a diagram that exists. `knownDiagram` is asked only for a string.
 */
export async function handlesDiagramData(
  body: { handlesDiagramId?: string | null },
  knownDiagram: (id: string) => Promise<boolean>,
): Promise<{ data: { handlesDiagramId?: string | null } } | { error: string }> {
  const value = body.handlesDiagramId;
  if (value === undefined) return { data: {} };
  if (value === null || value === '') return { data: { handlesDiagramId: null } };
  if (typeof value !== 'string' || !(await knownDiagram(value))) {
    return { error: 'handlesDiagramId must name a diagram, or be null' };
  }
  return { data: { handlesDiagramId: value } };
}

type OnDiagramRow = { id: string; diagramId: string; opensDiagramId: string | null };
type AppearanceKey = { waypointId: string; diagramId: string };

/**
 * A link's two ends as linkAcrossDiagrams wants them, from the map's records
 * (ADR 010): the waypoints found (an end that doesn't exist is left out) and
 * their appearances.
 */
export function endsOf(
  map: { waypoints: Waypoint[]; appearances: Appearance[] },
  source: string,
  target: string,
): [OnDiagramRow[], AppearanceKey[]] {
  const ends = map.waypoints
    .filter(w => w.id === source || w.id === target)
    .map(w => ({ id: w.id, diagramId: w.diagramId ?? MAP_DIAGRAM_ID, opensDiagramId: w.opensDiagramId ?? null }));
  const appearances = map.appearances.filter(a => a.waypointId === source || a.waypointId === target);
  return [ends, appearances];
}

/**
 * Apply checked style and pin fields (edgeStyleData, handlesDiagramData) to a
 * link record: a value sets the field, null clears it, as the database
 * columns did.
 */
export function applyEdgeFields(
  edge: WaypointEdge,
  data: Partial<Record<EdgeStyleKey | 'handlesDiagramId', string | null>>,
): void {
  const record = edge as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (value === null) delete record[key];
    else record[key] = value;
  }
}

/**
 * The diagrams a waypoint is on (Dec 11): its home, every diagram it has an
 * appearance on, and the diagram it opens, where it is drawn as the frame box.
 */
export function diagramsOn(w: OnDiagramRow, appearances: AppearanceKey[] = []): Set<string> {
  const on = new Set<string>([w.diagramId]);
  for (const a of appearances) if (a.waypointId === w.id) on.add(a.diagramId);
  if (w.opensDiagramId) on.add(w.opensDiagramId);
  return on;
}

// A tour's stops may be on any diagram (Dec 11, tour-across-diagrams: a tour
// starts on its own diagram and may continue down through a door and back
// up). Until then every stop had to be on the tour's diagram. A stop whose
// waypoint no longer exists is accepted, as it always was: a waypoint delete
// leaves its stop rows so undo can restore them.

/**
 * A link belongs where its ends are: it may join two waypoints that are both
 * on one diagram, by home, appearance or as its door (diagramsOn; the door
 * since Dec 11, appearances since Dec 11 too). Given the waypoint rows of the
 * ends found (an end that doesn't exist is let through, as before) and their
 * appearances, returns the 400 message for a pair on no common diagram, or null.
 */
export function linkAcrossDiagrams(
  ends: OnDiagramRow[],
  appearances: AppearanceKey[] = [],
): string | null {
  if (ends.length < 2) return null;
  const [a, b] = ends;
  const onB = diagramsOn(b, appearances);
  for (const d of diagramsOn(a, appearances)) if (onB.has(d)) return null;
  return 'A link cannot join waypoints on different diagrams';
}

/** A position in a request body: two finite numbers, or null. */
export function positionOf(value: unknown): { x: number; y: number } | null {
  if (!value || typeof value !== 'object') return null;
  const { x, y } = value as { x?: unknown; y?: unknown };
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)
    ? { x, y }
    : null;
}

export function toAppearance(row: DbAppearance): Appearance {
  return { waypointId: row.waypointId, diagramId: row.diagramId, position: { x: row.posX, y: row.posY } };
}

export function toDiagram(row: DbDiagram): Diagram {
  return { id: row.id, name: row.name, createdAt: row.createdAt.toISOString() };
}

export function toWaypoint(row: DbWaypoint): Waypoint {
  return {
    id: row.id,
    label: row.label,
    // SQLite stores WaypointType as a plain string; safe to cast because only valid union values are written.
    type: row.type as WaypointType,
    description: row.description ?? undefined,
    notes: row.notes ?? undefined,
    filePath: row.filePath ?? undefined,
    position: { x: row.posX, y: row.posY },
    diagramId: row.diagramId,
    opensDiagramId: row.opensDiagramId,
  };
}

export function toEdge(row: DbEdge): WaypointEdge {
  return {
    id: row.id,
    source: row.source,
    target: row.target,
    label: row.label ?? undefined,
    // Plain strings in SQLite; only valid values are written (checked in the routes).
    ...(row.startMarker ? { startMarker: row.startMarker as EdgeMarker } : {}),
    ...(row.endMarker ? { endMarker: row.endMarker as EdgeMarker } : {}),
    ...(row.lineStyle ? { lineStyle: row.lineStyle as LineStyle } : {}),
    ...(row.sourceHandle ? { sourceHandle: row.sourceHandle as HandleId } : {}),
    ...(row.targetHandle ? { targetHandle: row.targetHandle as HandleId } : {}),
    ...(row.handlesDiagramId ? { handlesDiagramId: row.handlesDiagramId } : {}),
  };
}

export function toTour(row: DbTour & { waypoints: DbTourWaypoint[] }): Tour {
  const sorted = [...row.waypoints].sort((a, b) => a.order - b.order);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    ...(row.author ? { author: row.author } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    diagramId: row.diagramId,
    stops: sorted.map((tw): TourStop => ({
      waypointId: tw.waypointId,
      ...(tw.narrative ? { narrative: tw.narrative } : {}),
    })),
  };
}
