import { MAP_DIAGRAM_ID } from './types';

/**
 * The tour the app opens on (Dec 10): the first tour of the diagram it lands
 * on, so a site lands in a tour rather than on a bare diagram. A tour belongs
 * to a diagram (one the server sent without one is on the root). Null when
 * that diagram has no tours.
 */
export function pickOpeningTourId(
  tours: readonly { id: string; diagramId?: string | null }[],
  diagramId: string,
): string | null {
  return tours.find(t => (t.diagramId ?? MAP_DIAGRAM_ID) === diagramId)?.id ?? null;
}

/**
 * The presentation build (Dec 11, pages-presentation): when
 * NEXT_PUBLIC_PRESENTATION is exactly "true", the app is built as a static,
 * view-only export for GitHub Pages (next.config.ts sets output 'export', the
 * base path below and pageExtensions ['presentation.tsx'], so only the
 * files named *.presentation.tsx under app/ are routes). Each presentation is a folder
 * `public/presentation/<name>/` holding `data.json`, generated from
 * `maps/<name>/` at build time (scripts/build-presentation-data.ts; not
 * committed), served at `<basePath>/<name>/`; the
 * app loads that snapshot instead of /api/data, never refreshes it, refuses
 * every write, and hides every control that would make one.
 */
export const PRESENTATION: boolean = process.env.NEXT_PUBLIC_PRESENTATION?.trim() === 'true';

/** The path GitHub Pages serves the presentations under (the repo's name). */
export const PRESENTATION_BASE_PATH = '/cognitive-tours';

/**
 * Where the app loads its data: a presentation's snapshot when the build is
 * a presentation and a name is given, else the API.
 */
export function dataUrl(presentation: string | null | undefined): string {
  return PRESENTATION && presentation
    ? `${PRESENTATION_BASE_PATH}/presentation/${encodeURIComponent(presentation)}/data.json`
    : '/api/data';
}

/**
 * Diagrams (Dec 10): a site is a tree of linked diagrams, each small enough
 * to read without zooming, and the app shows one at a time. The root every
 * site has is `d-map`, "Map"; a waypoint whose `opensDiagramId` names another
 * diagram is a door into it. The URL carries the current diagram as `?d=<id>`
 * (nothing for the root), pushed on every descent or ascent, so Back goes up
 * and a reload lands where you were.
 */
export const ROOT_DIAGRAM_ID: string = MAP_DIAGRAM_ID;
export const DIAGRAM_PARAM = 'd';

/** The diagram id in a URL's search string (`?d=<id>`), or null when there is none. */
export function diagramIdFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get(DIAGRAM_PARAM)?.trim();
  return value || null;
}

/** The search string for a diagram: '' for the root, so the root's URL stays clean. */
export function diagramSearch(id: string): string {
  return id === ROOT_DIAGRAM_ID ? '' : `?${DIAGRAM_PARAM}=${encodeURIComponent(id)}`;
}

/**
 * The path from the root to a diagram, for the breadcrumb on a reload or a
 * deep link (when the path descended isn't known): each diagram's parent is
 * the diagram of the first door that opens it. Stops at the root, at a
 * diagram no door opens (the root is then put in front, so Up always has
 * somewhere to go), or on a cycle. Ids only; the root alone for the root.
 */
export function diagramPathTo(
  id: string,
  waypoints: readonly { diagramId: string; opensDiagramId?: string | null }[],
): string[] {
  const path = [id];
  const seen = new Set(path);
  let current = id;
  while (current !== ROOT_DIAGRAM_ID) {
    const door = waypoints.find(w => w.opensDiagramId === current);
    if (!door || seen.has(door.diagramId)) {
      if (path[0] !== ROOT_DIAGRAM_ID) path.unshift(ROOT_DIAGRAM_ID);
      break;
    }
    current = door.diagramId;
    seen.add(current);
    path.unshift(current);
  }
  return path;
}

/**
 * Every diagram of the site as a tree, flattened in reading order for the
 * Diagrams menu (Dec 11, diagrams-menu Part A): the root first (depth 0),
 * then each diagram under its parent, one step of depth per level,
 * alphabetical within a level. A diagram's parent is the diagram holding the
 * first door that opens it, the rule diagramPathTo uses. A diagram no door
 * opens, one whose door sits on a diagram that doesn't exist, and every
 * diagram caught in a cycle sits at the top level, under the root.
 */
export function diagramTree<D extends { id: string; name: string }>(
  diagrams: readonly D[],
  waypoints: readonly { diagramId: string; opensDiagramId?: string | null }[],
): { diagram: D; depth: number }[] {
  const ids = new Set(diagrams.map(d => d.id));
  const parent = new Map<string, string | null>();
  for (const d of diagrams) {
    if (d.id === ROOT_DIAGRAM_ID) {
      parent.set(d.id, null);
      continue;
    }
    const door = waypoints.find(w => w.opensDiagramId === d.id);
    const p = door && door.diagramId !== d.id && ids.has(door.diagramId) ? door.diagramId : ROOT_DIAGRAM_ID;
    parent.set(d.id, p);
  }
  // Break cycles: every diagram on one goes to the top level.
  for (const d of diagrams) {
    const chain: string[] = [];
    let cur: string | null | undefined = d.id;
    while (cur && cur !== ROOT_DIAGRAM_ID && !chain.includes(cur)) {
      chain.push(cur);
      cur = parent.get(cur);
    }
    if (cur && cur !== ROOT_DIAGRAM_ID) {
      for (const id of chain.slice(chain.indexOf(cur))) parent.set(id, ROOT_DIAGRAM_ID);
    }
  }
  const children = new Map<string | null, D[]>();
  for (const d of diagrams) {
    // With no root diagram in the list, its children are the top level.
    const p = parent.get(d.id) ?? null;
    const key = p && ids.has(p) ? p : null;
    children.set(key, [...(children.get(key) ?? []), d]);
  }
  const out: { diagram: D; depth: number }[] = [];
  const walk = (key: string | null, depth: number) => {
    const kids = [...(children.get(key) ?? [])].sort((a, b) => a.name.localeCompare(b.name));
    for (const d of kids) {
      out.push({ diagram: d, depth });
      walk(d.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
