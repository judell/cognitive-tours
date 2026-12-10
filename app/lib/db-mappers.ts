import type {
  Waypoint as DbWaypoint,
  Edge as DbEdge,
  Tour as DbTour,
  TourWaypoint as DbTourWaypoint,
} from '../generated/prisma/client';
import type { Waypoint, WaypointEdge, Tour, TourStop, WaypointType, EdgeMarker, LineStyle, HandleId } from './types';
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
    stops: sorted.map((tw): TourStop => ({
      waypointId: tw.waypointId,
      ...(tw.narrative ? { narrative: tw.narrative } : {}),
    })),
  };
}
