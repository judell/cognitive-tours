import type {
  Diagram as DbDiagram,
  Waypoint as DbWaypoint,
  Edge as DbEdge,
  Tour as DbTour,
  TourWaypoint as DbTourWaypoint,
} from '../generated/prisma/client';
import type { Diagram, Waypoint, WaypointEdge, Tour, TourStop, WaypointType, EdgeMarker, LineStyle, HandleId } from './types';
import { EDGE_MARKERS, HANDLE_IDS, LINE_STYLES } from './types';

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
 * Every stop of a tour is on the tour's diagram, or is the door that opens it
 * (Dec 10; the door since Dec 11: the frame box is the diagram's own waypoint
 * drawn inside it, so a tour may begin with it). Given the stops and the
 * waypoint rows they point at, returns the 400 message for the first stop
 * that is neither, or null. A stop at a waypoint that isn't among the rows
 * (one that doesn't exist) is let through, as before.
 */
export function stopOffDiagram(
  stops: { waypointId: string }[],
  diagramId: string,
  rows: Pick<DbWaypoint, 'id' | 'label' | 'diagramId' | 'opensDiagramId'>[],
): string | null {
  const byId = new Map(rows.map(w => [w.id, w]));
  for (let i = 0; i < stops.length; i++) {
    const w = byId.get(stops[i].waypointId);
    if (w && w.diagramId !== diagramId && w.opensDiagramId !== diagramId) {
      return `Stop ${i + 1} (${w.label}) is on diagram ${w.diagramId}, not the tour's diagram ${diagramId}`;
    }
  }
  return null;
}

/**
 * A link belongs where its ends are: both on one diagram, or (Dec 11) one end
 * the door that opens the diagram the other is on, since the door is drawn in
 * that diagram as its frame box. Given the waypoint rows of the ends found
 * (an end that doesn't exist is let through, as before), returns the 400
 * message for a pair that is neither, or null.
 */
export function linkAcrossDiagrams(
  ends: Pick<DbWaypoint, 'id' | 'diagramId' | 'opensDiagramId'>[],
): string | null {
  if (ends.length < 2) return null;
  const [a, b] = ends;
  if (a.diagramId === b.diagramId) return null;
  if (a.opensDiagramId === b.diagramId || b.opensDiagramId === a.diagramId) return null;
  return 'A link cannot join waypoints on different diagrams';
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
