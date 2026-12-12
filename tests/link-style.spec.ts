import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

keepPositions(test);

// End symbols and line style (link-ends-and-style): chosen in the link panel,
// saved at once, drawn as SVG markers and a dash pattern on the link's path.
// A link with nothing set draws as every link always did.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);

type EdgeData = {
  id: string;
  source: string;
  target: string;
  label?: string;
  startMarker?: string;
  endMarker?: string;
  lineStyle?: string;
};

async function getEdge(request: APIRequestContext, id: string): Promise<EdgeData | undefined> {
  const { edges } = (await (await request.get('/api/data')).json()) as { edges: EdgeData[] };
  return edges.find(e => e.id === id);
}

async function clickLink(page: Page, edgeId: string) {
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);
  await edge.locator('path').first().dispatchEvent('click');
}

const made: { waypoints: string[]; edges: string[] } = { waypoints: [], edges: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.edges) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints) await request.delete(`/api/waypoints/${id}`);
  made.waypoints = [];
  made.edges = [];
});

async function addWaypoints(request: APIRequestContext, labels: string[], ownColumn = false) {
  const { waypoints } = (await (await request.get('/api/data')).json()) as {
    waypoints: { position: { x: number; y: number } }[];
  };
  // ownColumn: well to the right of everything, out of the way of specs that
  // box-select in the shared column under the map (tests run in parallel).
  const x = waypoints.length === 0 ? 100
    : ownColumn ? Math.max(...waypoints.map(w => w.position.x)) + 1500
    : Math.min(...waypoints.map(w => w.position.x));
  const y = waypoints.length > 0 ? Math.max(...waypoints.map(w => w.position.y)) + 300 : 100;
  const ids: string[] = [];
  for (const [i, label] of labels.entries()) {
    const id = `w-${Date.now()}-${rand()}`;
    const res = await request.post('/api/waypoints', {
      data: { id, label, type: 'Feature', description: `About ${label}.`, position: { x, y: y + i * 250 } },
    });
    expect(res.ok()).toBeTruthy();
    made.waypoints.push(id);
    ids.push(id);
  }
  return ids;
}

async function addEdge(request: APIRequestContext, source: string, target: string, extra: Partial<EdgeData> = {}) {
  const id = `e-${Date.now()}-${rand()}`;
  expect((await request.post('/api/edges', { data: { id, source, target, ...extra } })).ok()).toBeTruthy();
  made.edges.push(id);
  return id;
}

test('an arrow at the to-end and a dashed line are drawn, saved, and still there after a reload', async ({ page, request }) => {
  const bLabel = `Style To ${rand()}`;
  const [a, b] = await addWaypoints(request, [`Style From ${rand()}`, bLabel]);
  const edgeId = await addEdge(request, a, b, { label: 'feeds' });

  await page.goto('/');
  const path = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  // Unset: as before, no symbols and a solid line.
  await expect(path).not.toHaveAttribute('marker-end', /.+/);
  await expect(path).not.toHaveAttribute('marker-start', /.+/);
  await expect(path).toHaveCSS('stroke-dasharray', 'none');

  await clickLink(page, edgeId);
  const panel = page.getByTestId('link-detail');
  const toRow = panel.getByRole('group', { name: `At ${bLabel}` });
  await expect(toRow.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
  await toRow.getByRole('button', { name: 'Arrow' }).click();
  await expect(toRow.getByRole('button', { name: 'Arrow' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('group', { name: 'Line' }).getByRole('button', { name: 'Dashed' }).click();

  await expect(path).toHaveAttribute('marker-end', /url\(/);
  // Dashed; the pattern scales with the stroke, which follows the zoom.
  await expect(path).toHaveCSS('stroke-dasharray', /^\d+(\.\d+)?(px)?, \d+(\.\d+)?(px)?$/);
  await expect.poll(async () => {
    const e = await getEdge(request, edgeId);
    return e && `${e.endMarker}/${e.lineStyle}/${e.startMarker ?? '-'}/${e.label}`;
  }).toBe('arrow/dashed/-/feeds');

  // A diamond at the from-end names the custom marker.
  await panel.getByRole('group', { name: /^At Style From/ }).getByRole('button', { name: 'Diamond' }).click();
  await expect(path).toHaveAttribute('marker-start', /ct-marker-diamond/);
  await expect.poll(async () => (await getEdge(request, edgeId))?.startMarker).toBe('diamond');

  await page.reload();
  const again = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  await expect(again).toHaveAttribute('marker-end', /url\(/);
  await expect(again).toHaveAttribute('marker-start', /ct-marker-diamond/);
  await expect(again).toHaveCSS('stroke-dasharray', /^\d+(\.\d+)?(px)?, \d+(\.\d+)?(px)?$/);
  // The symbols' definitions are on the canvas, so the markers resolve.
  await expect(page.locator('marker#ct-marker-diamond')).toHaveCount(1);
  await expect(page.locator('marker#ct-marker-circle')).toHaveCount(1);
});

test('choosing None and Solid clears the fields; the server refuses an unknown symbol', async ({ page, request }) => {
  const bLabel = `Clear To ${rand()}`;
  const [a, b] = await addWaypoints(request, [`Clear From ${rand()}`, bLabel]);
  const edgeId = await addEdge(request, a, b, { endMarker: 'circle', lineStyle: 'dashed' });

  await page.goto('/');
  const path = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  await expect(path).toHaveAttribute('marker-end', /ct-marker-circle/);

  await clickLink(page, edgeId);
  const panel = page.getByTestId('link-detail');
  await panel.getByRole('group', { name: `At ${bLabel}` }).getByRole('button', { name: 'None' }).click();
  await panel.getByRole('group', { name: 'Line' }).getByRole('button', { name: 'Solid' }).click();
  await expect(path).not.toHaveAttribute('marker-end', /.+/);
  await expect(path).toHaveCSS('stroke-dasharray', 'none');
  await expect.poll(async () => {
    const e = await getEdge(request, edgeId);
    return e && `${e.endMarker ?? '-'}/${e.lineStyle ?? '-'}`;
  }).toBe('none/solid');

  const bad = await request.put(`/api/edges/${edgeId}`, { data: { endMarker: 'star' } });
  expect(bad.status()).toBe(400);
  expect((await request.put(`/api/edges/e-does-not-exist-${rand()}`, { data: { label: 'x' } })).status()).toBe(404);
});

// link-vocabulary (Dec 11): socket and bar end symbols; dotted and double lines.
test('socket and bar symbols save and draw at the right end', async ({ page, request }) => {
  const bLabel = `Vocab To ${rand()}`;
  const aLabel = `Vocab From ${rand()}`;
  const [a, b] = await addWaypoints(request, [aLabel, bLabel]);
  const edgeId = await addEdge(request, a, b, { label: 'runs on' });

  await page.goto('/');
  const path = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  await clickLink(page, edgeId);
  const panel = page.getByTestId('link-detail');
  await panel.getByRole('group', { name: `At ${bLabel}` }).getByRole('button', { name: 'Socket (runs on)' }).click();
  await expect(path).toHaveAttribute('marker-end', /ct-marker-socket/);
  await panel.getByRole('group', { name: `At ${aLabel}` }).getByRole('button', { name: 'Bar (does not depend on)' }).click();
  await expect(path).toHaveAttribute('marker-start', /ct-marker-bar/);
  await expect.poll(async () => {
    const e = await getEdge(request, edgeId);
    return e && `${e.startMarker}/${e.endMarker}`;
  }).toBe('bar/socket');

  await page.reload();
  const again = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  await expect(again).toHaveAttribute('marker-end', /ct-marker-socket/);
  await expect(again).toHaveAttribute('marker-start', /ct-marker-bar/);
  await expect(page.locator('marker#ct-marker-socket')).toHaveCount(1);
  await expect(page.locator('marker#ct-marker-bar')).toHaveCount(1);
});

test('dotted and double lines save and draw; double shows two strokes', async ({ page, request }) => {
  const [a, b] = await addWaypoints(request, [`Line From ${rand()}`, `Line To ${rand()}`]);
  const edgeId = await addEdge(request, a, b, { label: 'only when' });

  await page.goto('/');
  const group = page.getByTestId(`rf__edge-${edgeId}`);
  const path = group.locator('path.react-flow__edge-path');
  await expect(group.locator('path.ct-double-inner')).toHaveCount(0);
  await clickLink(page, edgeId);
  const line = page.getByTestId('link-detail').getByRole('group', { name: 'Line' });

  await line.getByRole('button', { name: 'Dotted' }).click();
  await expect(path).toHaveCSS('stroke-linecap', 'round');
  await expect(path).toHaveCSS('stroke-dasharray', /^0(px)?, \d+(\.\d+)?(px)?$/);
  await expect.poll(async () => (await getEdge(request, edgeId))?.lineStyle).toBe('dotted');

  await line.getByRole('button', { name: 'Double' }).click();
  await expect(group.locator('path.ct-double-inner')).toHaveCount(1);
  await expect(path).toHaveCount(1);
  await expect(path).toHaveCSS('stroke-dasharray', 'none');
  await expect.poll(async () => (await getEdge(request, edgeId))?.lineStyle).toBe('double');
  const outer = Number(await path.evaluate(el => getComputedStyle(el).strokeWidth.replace('px', '')));
  const inner = Number(await group.locator('path.ct-double-inner').evaluate(el => getComputedStyle(el).strokeWidth.replace('px', '')));
  expect(outer).toBeGreaterThan(inner);

  await page.reload();
  await expect(page.getByTestId(`rf__edge-${edgeId}`).locator('path.ct-double-inner')).toHaveCount(1);
  expect((await request.put(`/api/edges/${edgeId}`, { data: { lineStyle: 'wavy' } })).status()).toBe(400);
});

// tours-menu-and-label-size Part B: the link size follows the zoom (the Aa
// button is gone). Zoom with React Flow's own controls, then wait for the
// canvas's data-link-size to settle on a new step.
async function zoomUntilSizeChanges(page: Page, control: 'zoom-out' | 'zoom-in', from: number) {
  const canvas = page.locator('.ct-graph');
  const btn = page.locator(`.react-flow__controls-${control === 'zoom-out' ? 'zoomout' : 'zoomin'}`);
  for (let i = 0; i < 25; i++) {
    // (the whole test map can be fitted far out, so allow many steps)
    await btn.click();
    await page.waitForTimeout(450);
    if (Number(await canvas.getAttribute('data-link-size')) !== from) break;
  }
  await expect(canvas).not.toHaveAttribute('data-link-size', String(from));
  return Number(await canvas.getAttribute('data-link-size'));
}

test('zooming out raises the link label size, zooming in lowers it; no Aa button', async ({ page, request }) => {
  const [a, b] = await addWaypoints(request, [`Size From ${rand()}`, `Size To ${rand()}`], true);
  const edgeId = await addEdge(request, a, b, { label: `sized ${rand()}` });

  await page.goto('/');
  await expect(page.getByTestId('link-label-size')).toHaveCount(0);
  const canvas = page.locator('.ct-graph');
  const text = page.getByTestId(`rf__edge-${edgeId}`).locator('text.react-flow__edge-text');
  await expect(text).toBeVisible();
  // Let the initial fit settle, then read where we start.
  await page.waitForTimeout(1000);
  const start = Number(await canvas.getAttribute('data-link-size'));
  await expect(text).toHaveCSS('font-size', `${start}px`);

  // Zoom in first if already at the largest step, so zooming out has room to raise it.
  let base = start;
  if (base === 20) base = await zoomUntilSizeChanges(page, 'zoom-in', base);
  const out = await zoomUntilSizeChanges(page, 'zoom-out', base);
  expect(out).toBeGreaterThan(base);
  await expect(text).toHaveCSS('font-size', `${out}px`);
  // The label's background grows with it (React Flow re-measures on remount).
  const bg = page.getByTestId(`rf__edge-${edgeId}`).locator('rect.react-flow__edge-textbg');
  await expect.poll(async () => Number(await bg.getAttribute('height'))).toBeGreaterThan(out);

  const back = await zoomUntilSizeChanges(page, 'zoom-in', out);
  expect(back).toBeLessThan(out);
  await expect(text).toHaveCSS('font-size', `${back}px`);
});

// bigger-link-symbols: the symbol a link's path points at, measured in canvas
// px: markerWidth, times the path's stroke width when the marker is sized in
// stroke widths (React Flow's own arrowhead is; ours use userSpaceOnUse).
async function markerWidthPx(page: Page, edgeId: string, end: 'marker-start' | 'marker-end') {
  const path = page.getByTestId(`rf__edge-${edgeId}`).locator('path.react-flow__edge-path');
  const url = await path.getAttribute(end);
  const id = url?.match(/#([^')]+)/)?.[1];
  expect(id, `${end} should point at a marker`).toBeTruthy();
  const marker = page.locator(`marker[id="${id}"]`);
  await expect(marker).toHaveCount(1);
  const units = await marker.getAttribute('markerUnits');
  const width = Number(await marker.getAttribute('markerWidth'));
  const stroke = parseFloat(await path.evaluate(el => getComputedStyle(el).strokeWidth));
  return units === 'userSpaceOnUse' ? width : width * stroke;
}

test('links are 2px with 18px symbols at the default size, and both grow when zoomed out', async ({ page, request }) => {
  const [a, b, c] = await addWaypoints(request, [`Big From ${rand()}`, `Big To ${rand()}`, `Big Third ${rand()}`], true);
  const arrowId = await addEdge(request, a, b, { endMarker: 'arrow', startMarker: 'circle', lineStyle: 'dashed' });
  const diamondId = await addEdge(request, b, c, { endMarker: 'diamond' });

  await page.goto('/');
  const canvas = page.locator('.ct-graph');
  const path = page.getByTestId(`rf__edge-${arrowId}`).locator('path.react-flow__edge-path');
  await expect(path).toBeVisible();
  await page.waitForTimeout(1000);
  const size = Number(await canvas.getAttribute('data-link-size'));
  // Each step's stroke, symbol size, from the table in WaypointGraph.
  const steps: Record<number, { stroke: number; symbol: number }> = {
    10: { stroke: 2, symbol: 18 }, 13: { stroke: 2.5, symbol: 24 }, 16: { stroke: 3, symbol: 30 }, 20: { stroke: 3.5, symbol: 36 },
  };
  expect(steps[size]).toBeTruthy();
  await expect(path).toHaveCSS('stroke-width', `${steps[size].stroke}px`);
  expect(await markerWidthPx(page, arrowId, 'marker-end')).toBe(steps[size].symbol);
  expect(await markerWidthPx(page, arrowId, 'marker-start')).toBe(steps[size].symbol);
  expect(await markerWidthPx(page, diamondId, 'marker-end')).toBe(steps[size].symbol);
  for (const id of ['ct-marker-arrow', 'ct-marker-diamond', 'ct-marker-circle']) {
    await expect(page.locator(`marker#${id}`)).toHaveAttribute('markerWidth', String(steps[size].symbol));
    await expect(page.locator(`marker#${id}`)).toHaveAttribute('orient', 'auto-start-reverse');
  }

  let base = size;
  if (base === 20) base = await zoomUntilSizeChanges(page, 'zoom-in', base);
  const out = await zoomUntilSizeChanges(page, 'zoom-out', base);
  await expect(path).toHaveCSS('stroke-width', `${steps[out].stroke}px`);
  // The dash pattern scales with the stroke (8 5 at 2px).
  const dash = (n: number) => `${n}(px)?`;
  await expect(path).toHaveCSS('stroke-dasharray', new RegExp(`^${dash(steps[out].stroke * 4)}, ${dash(steps[out].stroke * 2.5)}$`));
  expect(await markerWidthPx(page, arrowId, 'marker-end')).toBe(steps[out].symbol);
  expect(await markerWidthPx(page, diamondId, 'marker-end')).toBe(steps[out].symbol);
});

// A dimmed link keeps its label, faded with the line (Dec 11, dimmed-link-labels).
test('a link dimmed by a search keeps its label in the DOM', async ({ page, request }) => {
  const aLabel = `Dim From ${rand()}`;
  const [a, b] = await addWaypoints(request, [aLabel, `Dim To ${rand()}`]);
  const edgeId = await addEdge(request, a, b, { label: 'faded words' });

  await page.goto('/');
  await page.getByPlaceholder(/Search/).fill(aLabel);
  const group = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(group).toHaveClass(/ct-dimmed/);
  await expect(group).toContainText('faded words');
});
