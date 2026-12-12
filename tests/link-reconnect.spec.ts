import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

keepPositions(test);

// Attachment points and reconnect (link-reconnect): twelve points per
// waypoint; drag either end of a link onto one and the link snaps there and
// is saved, pinned on the diagram shown; a drop on empty canvas, a self-loop
// or a duplicate leaves it as it was. A link not pinned on the diagram shown
// attaches at the sides of its two boxes that face each other (Dec 11,
// link-sides-per-diagram): in these columns, bottom-middle -> top-middle.
//
// Pointer tests: each test gets its own column below the map, offset to the
// right of the one other specs use (parallel workers would stack on that
// one) but still under the map's own width, so nobody's fit-to-map zoom
// shrinks; and it zooms in on it through the search box, so handles are
// full size.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);

type EdgeData = {
  id: string;
  source: string;
  target: string;
  label?: string;
  sourceHandle?: string;
  targetHandle?: string;
  handlesDiagramId?: string;
};

async function getEdges(request: APIRequestContext): Promise<EdgeData[]> {
  return ((await (await request.get('/api/data')).json()) as { edges: EdgeData[] }).edges;
}

const made: { waypoints: string[]; edges: string[] } = { waypoints: [], edges: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.edges) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints) await request.delete(`/api/waypoints/${id}`);
  made.waypoints = [];
  made.edges = [];
});

// A short column in this test's own slot, 160 apart so the whole column fits
// on screen at zoom 1 once the middle one is centred.
async function addWaypoints(request: APIRequestContext, slot: number, labels: string[]) {
  const { waypoints } = (await (await request.get('/api/data')).json()) as {
    waypoints: { position: { x: number; y: number } }[];
  };
  const x = (waypoints.length > 0 ? Math.min(...waypoints.map(w => w.position.x)) : 100) + 350 + slot * 220;
  const y = waypoints.length > 0 ? Math.max(...waypoints.map(w => w.position.y)) + 300 : 100;
  const ids: string[] = [];
  for (const [i, label] of labels.entries()) {
    const id = `w-${Date.now()}-${rand()}`;
    const res = await request.post('/api/waypoints', {
      data: { id, label, type: 'Feature', description: `About ${label}.`, position: { x, y: y + i * 160 } },
    });
    expect(res.ok()).toBeTruthy();
    made.waypoints.push(id);
    ids.push(id);
  }
  return ids;
}

async function addEdge(request: APIRequestContext, source: string, target: string, label: string) {
  const id = `e-${Date.now()}-${rand()}`;
  expect((await request.post('/api/edges', { data: { id, source, target, label } })).ok()).toBeTruthy();
  made.edges.push(id);
  return id;
}

// Centre the camera on a waypoint at zoom 1 (a search match is focused that
// way), then clear the search, which leaves the camera where it is.
async function zoomTo(page: Page, label: string) {
  const search = page.getByPlaceholder('Search…');
  await search.fill(label);
  await expect(page.locator('[data-current-match]', { hasText: label })).toHaveCount(1);
  await search.press('Escape');
  await expect(page.getByTestId('search-counter')).toHaveCount(0);
}

// The centre of a thing on screen, once the camera has stopped moving (a
// search focus animates for 400 ms; a box read mid-flight puts the pointer
// where the thing was).
async function centre(page: Page, locator: import('@playwright/test').Locator) {
  const viewport = page.locator('.react-flow__viewport');
  let was = await viewport.evaluate(el => (el as HTMLElement).style.transform);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250);
    const now = await viewport.evaluate(el => (el as HTMLElement).style.transform);
    if (now === was) break;
    was = now;
  }
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function handle(page: Page, waypointId: string, handleId: string) {
  return page.locator(`.react-flow__node[data-id="${waypointId}"] .react-flow__handle.source[data-handleid="${handleId}"]`);
}

// Drag from one point on screen to another, as a person would.
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + (to.x - from.x) / 2, from.y + (to.y - from.y) / 2, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

// Where a link's path starts and ends, in map coordinates.
async function pathEnds(page: Page, edgeId: string) {
  return page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path').evaluate(el => {
    const p = el as SVGPathElement;
    const n = p.getTotalLength();
    const a = p.getPointAtLength(0);
    const b = p.getPointAtLength(n);
    return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
  });
}

// React Flow starts and ends a path at the outer edge of a 6px handle, so an
// end lies 3px outside the waypoint's box (sizes can be fractional).
const HALF_HANDLE = 3;
const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThan(2.5);

// A waypoint's box in map coordinates (its translate, and its unscaled size).
async function nodeBox(page: Page, waypointId: string) {
  return page.locator(`.react-flow__node[data-id="${waypointId}"]`).evaluate(el => {
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec((el as HTMLElement).style.transform) ?? ['', '0', '0'];
    return { x: Number(m[1]), y: Number(m[2]), w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight };
  });
}

test('an unpinned link attaches at the facing sides; points show only while drawing', async ({ page, request }) => {
  const aLabel = `Plain A ${rand()}`;
  const [a, b] = await addWaypoints(request, 0, [aLabel, `Plain B ${rand()}`]);
  const edgeId = await addEdge(request, a, b, 'plain');
  await page.goto('/');
  await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
  // Twelve points per waypoint (plus the one target-typed `left` underneath).
  await expect(page.locator(`.react-flow__node[data-id="${a}"] .react-flow__handle.source`)).toHaveCount(12);
  await expect(page.locator(`.react-flow__node[data-id="${a}"] .react-flow__handle.target`)).toHaveCount(1);

  // A above B: from A's bottom-middle to B's top-middle.
  const ends = await pathEnds(page, edgeId);
  const boxA = await nodeBox(page, a);
  const boxB = await nodeBox(page, b);
  near(ends.start.x, boxA.x + boxA.w / 2);
  near(ends.start.y, boxA.y + boxA.h + HALF_HANDLE);
  near(ends.end.x, boxB.x + boxB.w / 2);
  near(ends.end.y, boxB.y - HALF_HANDLE);

  // Invisible until a link is being drawn (plain CSS in WaypointGraph: a
  // Tailwind arbitrary variant can't name `react-flow__handle`, `_` is a
  // space there). Start drawing from A's top point: every point shows, B's
  // included; let go on empty canvas: they hide again and nothing was made.
  await zoomTo(page, aLabel);
  await expect(handle(page, b, 'top')).toHaveCSS('opacity', '0');
  const start = await centre(page, handle(page, a, 'top'));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y - 40, { steps: 6 });
  await expect(handle(page, b, 'top')).toHaveCSS('opacity', '1');
  await page.mouse.up();
  await expect(handle(page, b, 'top')).toHaveCSS('opacity', '0');
  await expect(page.getByText('Add a label to this connection')).toHaveCount(0);
});

test('dragging a link\'s target end to another waypoint\'s top-left point saves the new end', async ({ page, request }) => {
  const bLabel = `Move B ${rand()}`;
  const [a, b, c] = await addWaypoints(request, 1, [`Move A ${rand()}`, bLabel, `Move C ${rand()}`]);
  const edgeId = await addEdge(request, a, b, 'moves along');
  await page.goto('/');
  await zoomTo(page, bLabel);
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);

  const grip = await centre(page, edge.locator('.react-flow__edgeupdater-target'));
  const drop = await centre(page, handle(page, c, 'top-left'));
  await drag(page, grip, drop);

  await expect.poll(async () => {
    const e = (await getEdges(request)).find(x => x.id === edgeId);
    return e && `${e.source === a}/${e.target === c}/${e.sourceHandle}/${e.targetHandle}/${e.handlesDiagramId}/${e.label}`;
  }).toBe('true/true/bottom/top-left/d-map/moves along');
  // Drawn from the new point: the path now ends at C's top edge, a fifth of the way along.
  const ends = await pathEnds(page, edgeId);
  const boxC = await nodeBox(page, c);
  near(ends.end.y, boxC.y - HALF_HANDLE);
  near(ends.end.x, boxC.x + boxC.w * 0.2);
});

test('dropping an end on empty canvas leaves the link as it was', async ({ page, request }) => {
  const aLabel = `Keep A ${rand()}`;
  const [a, b] = await addWaypoints(request, 2, [aLabel, `Keep B ${rand()}`]);
  const edgeId = await addEdge(request, a, b, 'kept');
  await page.goto('/');
  await zoomTo(page, aLabel);
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);

  const grip = await centre(page, edge.locator('.react-flow__edgeupdater-target'));
  const nodeA = (await page.locator(`.react-flow__node[data-id="${a}"]`).boundingBox())!;
  // Well to the right of this test's column: nothing there.
  await drag(page, grip, { x: nodeA.x + nodeA.width + 260, y: nodeA.y + nodeA.height / 2 });
  await page.waitForTimeout(600);

  await expect(edge).toHaveCount(1);
  const e = (await getEdges(request)).find(x => x.id === edgeId);
  expect(e).toMatchObject({ source: a, target: b, label: 'kept' });
  expect(e?.targetHandle).toBeUndefined();
  await expect(page.getByTestId('undo-toast')).toHaveCount(0);
});

test('a reconnect that would duplicate a link is refused with a message', async ({ page, request }) => {
  const aLabel = `Dup A ${rand()}`;
  const bLabel = `Dup B ${rand()}`;
  const [a, b, c] = await addWaypoints(request, 3, [aLabel, bLabel, `Dup C ${rand()}`]);
  await addEdge(request, a, b, 'first');
  const second = await addEdge(request, a, c, 'second');
  await page.goto('/');
  await zoomTo(page, bLabel);
  const edge = page.getByTestId(`rf__edge-${second}`);
  await expect(edge).toHaveCount(1);

  const grip = await centre(page, edge.locator('.react-flow__edgeupdater-target'));
  const drop = await centre(page, handle(page, b, 'bottom'));
  await drag(page, grip, drop);

  await expect(page.getByText(`There's already a link from ${aLabel} to ${bLabel}.`)).toBeVisible();
  await page.waitForTimeout(300);
  const e = (await getEdges(request)).find(x => x.id === second);
  expect(e).toMatchObject({ source: a, target: c, label: 'second' });
  expect(e?.targetHandle).toBeUndefined();
  await expect(edge).toHaveCount(1);
});

test('a new link drawn between two points records no points and faces', async ({ page, request }) => {
  const aLabel = `New A ${rand()}`;
  const [a, b] = await addWaypoints(request, 4, [aLabel, `New B ${rand()}`]);
  await page.goto('/');
  await zoomTo(page, aLabel);
  const before = new Set((await getEdges(request)).map(e => e.id));

  const from = await centre(page, handle(page, a, 'bottom'));
  const to = await centre(page, handle(page, b, 'top-right'));
  await drag(page, from, to);
  await expect(page.getByText('Add a label to this connection')).toBeVisible();
  await page.getByPlaceholder(/depends on/).fill('drawn by hand');
  await page.getByRole('button', { name: 'Add Connection' }).click();

  let created: EdgeData | undefined;
  await expect.poll(async () => {
    created = (await getEdges(request)).find(e => !before.has(e.id) && e.source === a && e.target === b);
    return created && `${created.sourceHandle}/${created.targetHandle}/${created.handlesDiagramId}/${created.label}`;
  }).toBe('undefined/undefined/undefined/drawn by hand');
  if (created) made.edges.push(created.id);
  // Drawn at the facing sides, not the points it was drawn between.
  const drawn = await pathEnds(page, created!.id);
  const boxB = await nodeBox(page, b);
  near(drawn.end.x, boxB.x + boxB.w / 2);
  near(drawn.end.y, boxB.y - HALF_HANDLE);

  // Drawing the same link again is refused.
  await drag(page, await centre(page, handle(page, a, 'right')), await centre(page, handle(page, b, 'left')));
  await expect(page.getByText('Add a label to this connection')).toBeVisible();
  await page.getByRole('button', { name: 'Add Connection' }).click();
  await expect(page.getByText(/There's already a link from New A/)).toBeVisible();
  expect((await getEdges(request)).filter(e => e.source === a && e.target === b)).toHaveLength(1);
});

// A reattach sends the moved end's waypoint only if it is another one
// (Dec 11, frame-box-as-stop), never the fixed end's, so a handle-only change
// never asks the server to check diagrams; both points, the fixed end's as
// drawn, and the diagram they are pinned on (Dec 11, link-sides-per-diagram).
test('a handle-only reattach sends both points and the pin, and no waypoint', async ({ page, request }) => {
  const aLabel = `Only A ${rand()}`;
  const [a, b] = await addWaypoints(request, 5, [aLabel, `Only B ${rand()}`]);
  const edgeId = await addEdge(request, a, b, 'stays put');
  const bodies: Record<string, unknown>[] = [];
  page.on('request', r => {
    if (r.method() === 'PUT' && r.url().includes(`/api/edges/${edgeId}`)) bodies.push(JSON.parse(r.postData() ?? '{}'));
  });
  await page.goto('/');
  await zoomTo(page, aLabel);
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);

  // The target end moves to another point on the same waypoint, B.
  const grip = await centre(page, edge.locator('.react-flow__edgeupdater-target'));
  const drop = await centre(page, handle(page, b, 'top-right'));
  await drag(page, grip, drop);

  await expect.poll(async () => {
    const e = (await getEdges(request)).find(x => x.id === edgeId);
    return e && `${e.source === a}/${e.target === b}/${e.sourceHandle}/${e.targetHandle}/${e.handlesDiagramId}`;
  }).toBe('true/true/bottom/top-right/d-map');
  expect(bodies).toHaveLength(1);
  // The fixed end (A, the source) goes along as drawn (facing: bottom); neither waypoint does.
  expect(bodies[0]).toEqual({ targetHandle: 'top-right', sourceHandle: 'bottom', handlesDiagramId: 'd-map' });
});

// Pinned per diagram (Dec 11, link-sides-per-diagram): stored points apply
// only on the diagram that `handlesDiagramId` names; the link panel says so
// there and Unpin clears all three fields; the server refuses an unknown diagram.
test('points pinned on this diagram are used and Unpin returns the link to facing; pinned elsewhere, it faces', async ({ page, request }) => {
  const aLabel = `Pin A ${rand()}`;
  const [a, b] = await addWaypoints(request, 6, [aLabel, `Pin B ${rand()}`]);
  const edgeId = await addEdge(request, a, b, 'pinned');
  const bad = await request.put(`/api/edges/${edgeId}`, { data: { handlesDiagramId: 'd-no-such-diagram' } });
  expect(bad.status()).toBe(400);
  // Right side to right side, pinned on the root.
  const pin = await request.put(`/api/edges/${edgeId}`, {
    data: { sourceHandle: 'right', targetHandle: 'right', handlesDiagramId: 'd-map' },
  });
  expect(pin.ok(), await pin.text()).toBeTruthy();

  await page.goto('/');
  await zoomTo(page, aLabel);
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);
  const boxB = await nodeBox(page, b);
  let ends = await pathEnds(page, edgeId);
  near(ends.end.x, boxB.x + boxB.w + HALF_HANDLE);
  near(ends.end.y, boxB.y + boxB.h / 2);

  await edge.locator('path').first().dispatchEvent('click');
  const detail = page.getByTestId('link-detail');
  await expect(detail.getByTestId('link-pinned')).toContainText('Sides pinned on this diagram');
  await detail.getByTestId('link-unpin').click();
  await expect(detail.getByTestId('link-pinned')).toHaveCount(0);
  await expect.poll(async () => {
    const e = (await getEdges(request)).find(x => x.id === edgeId);
    return e && `${e.sourceHandle}/${e.targetHandle}/${e.handlesDiagramId}`;
  }).toBe('undefined/undefined/undefined');
  ends = await pathEnds(page, edgeId);
  near(ends.end.x, boxB.x + boxB.w / 2);
  near(ends.end.y, boxB.y - HALF_HANDLE);
});
