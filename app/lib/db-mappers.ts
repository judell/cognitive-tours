/**
 * The rules the write routes share (ADR 010; the name is from when these
 * also mapped database rows): checking a link's style and pin fields
 * (edgeStyleData, handlesDiagramData, applyEdgeFields), where a link may go
 * (endsOf, diagramsOn, linkAcrossDiagrams) and a position in a body
 * (positionOf).
 */

import type { Appearance, Waypoint, WaypointEdge } from './types';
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
 * checked, for applyEdgeFields: a value sets the field, null clears it. Each
 * may be left out (unchanged), null or '' (cleared), or one of its allowed
 * values.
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
