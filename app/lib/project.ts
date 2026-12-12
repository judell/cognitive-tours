import { MAP_DIAGRAM_ID } from './types';

/**
 * The project this deployment's map belongs to, e.g. "Acme" on a team site.
 * Set per Vercel project via NEXT_PUBLIC_PROJECT_NAME (inlined at build time);
 * null on the instructor's own site, in local dev and in tests.
 */
export const PROJECT_NAME: string | null = process.env.NEXT_PUBLIC_PROJECT_NAME?.trim() || null;

/**
 * An optional notice shown under the header title, so a visitor can tell at
 * once what kind of site this is (e.g. "Demonstration site … changes may be
 * lost."). Plain text, whitespace collapsed, at most 300 characters.
 */
export function parseSiteNotice(raw: string | undefined): string | null {
  const text = raw?.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 300) : null;
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * An optional header background colour, as a CSS hex value such as #7f1d1d.
 * Anything else is ignored (the header stays black), so a typo can't break
 * the page. Header text stays white, so use a dark colour.
 */
export function parseSiteColor(raw: string | undefined): string | null {
  const value = raw?.trim();
  return value && HEX_COLOR.test(value) ? value : null;
}

// Each set per Vercel project and inlined at build time; unset everywhere by default.
export const SITE_NOTICE: string | null = parseSiteNotice(process.env.NEXT_PUBLIC_SITE_NOTICE);
export const SITE_COLOR: string | null = parseSiteColor(process.env.NEXT_PUBLIC_SITE_COLOR);
// The map canvas's background (Nov 10), same rules as the header colour; keep
// it light, so waypoints and link labels stay readable. Unset: white.
export const CANVAS_COLOR: string | null = parseSiteColor(process.env.NEXT_PUBLIC_CANVAS_COLOR);

/**
 * Which tour the "Start here" walkthrough opens (Nov 7): the tour with exactly
 * the name in NEXT_PUBLIC_START_HERE_TOUR, else the map's first tour. Set only
 * on the demo, to the tour the ICSE paper points readers to. Null when the map
 * has no tours (the walkthrough then skips its tour steps).
 *
 * Since Dec 10 (doors-and-tours-per-diagram) a tour belongs to a diagram:
 * given `diagramId`, only that diagram's tours count (a tour the server sent
 * without one is on the root), so the Intro and the open-on-tour launch work
 * on the root and on a deep-linked child alike. Without it, every tour counts.
 */
export function pickStartHereTourId(
  tours: readonly { id: string; name: string; diagramId?: string | null }[],
  preferredName: string | null,
  diagramId?: string,
): string | null {
  const here = diagramId ? tours.filter(t => (t.diagramId ?? MAP_DIAGRAM_ID) === diagramId) : tours;
  const preferred = preferredName ? here.find(t => t.name === preferredName) : undefined;
  return (preferred ?? here[0])?.id ?? null;
}

export const START_HERE_TOUR: string | null = process.env.NEXT_PUBLIC_START_HERE_TOUR?.trim() || null;

/**
 * Open on a tour (Dec 10): when NEXT_PUBLIC_OPEN_ON_TOUR is exactly "true",
 * the app selects the Start-here tour (above: the named one, else the first)
 * of the diagram it lands on as soon as the data loads, instead of landing
 * with no tour selected; since doors-and-tours-per-diagram that is the root's
 * tour on a plain launch and the child's on a deep link. Off everywhere by
 * default; set per site and inlined at build time.
 */
/**
 * The presentation build (Dec 11, pages-presentation): when
 * NEXT_PUBLIC_PRESENTATION is exactly "true", the app is built as a static,
 * view-only export for GitHub Pages (next.config.ts sets output 'export', the
 * base path below and pageExtensions ['presentation.tsx'], so only the
 * files named *.presentation.tsx under app/ are routes). Each presentation is a folder
 * `public/presentation/<name>/` holding a committed snapshot, `data.json`
 * (scripts/snapshot-presentation.ts), served at `<basePath>/<name>/`; the
 * app loads that snapshot instead of /api/data, never refreshes it, refuses
 * every write, and hides every control that would make one. It implies
 * MINIMAL_MAP and OPEN_ON_TOUR.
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

export const OPEN_ON_TOUR: boolean = PRESENTATION || process.env.NEXT_PUBLIC_OPEN_ON_TOUR?.trim() === 'true';

/**
 * A minimal map (Dec 10): when NEXT_PUBLIC_MINIMAL_MAP is exactly "true",
 * the chrome around the map goes so the diagram has the screen: the black
 * header row holds only the words "Cognitive Tours" (no tagline, Project pill,
 * site notice, tour controls, Intro or Claude Code skills), and the canvas's
 * + Add Waypoint, its Search box and the tour header's eye button are not
 * rendered. The breadcrumb and the tour's name stay: they are the navigation.
 * Meant with OPEN_ON_TOUR, since there is then no selector to pick a tour.
 * Off everywhere by default; set per site and inlined at build time.
 */
export const MINIMAL_MAP: boolean = PRESENTATION || process.env.NEXT_PUBLIC_MINIMAL_MAP?.trim() === 'true';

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
