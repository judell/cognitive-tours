import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

// The whole-tour view (tour-overview-mode): selecting a tour fits its stops
// once and the map then holds still; a step pans only if the new stop is
// out of view. Emphasis moves along the path: visited stops at full
// strength, the walked links a heavier trail, the current → next link the
// bridge in amber, a dotted guide where consecutive stops have no link.
// "Follow the stop" is the Oct 20 camera, kept behind the bubble's toggle
// and remembered per browser.

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);
const made: { waypoints: string[]; edges: string[]; tours: string[] } = { waypoints: [], edges: [], tours: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.tours.splice(0)) await request.delete(`/api/tours/${id}`);
  for (const id of made.edges.splice(0)) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
});

/**
 * Waypoints in a column of their own, well right of everything (tests run in
 * parallel; the shared column under the map is where other specs add theirs).
 * `offsets` places each stop relative to the column's top: the default is a
 * column 250 px apart.
 */
async function addWaypoints(request: APIRequestContext, labels: string[], offsets?: { x: number; y: number }[]) {
  const { waypoints } = (await (await request.get('/api/data')).json()) as {
    waypoints: { position: { x: number; y: number } }[];
  };
  const x = waypoints.length === 0 ? 100 : Math.max(...waypoints.map(w => w.position.x)) + 1500;
  const y = waypoints.length > 0 ? Math.min(...waypoints.map(w => w.position.y)) : 100;
  const ids: string[] = [];
  for (const [i, label] of labels.entries()) {
    const id = `w-ov-${Date.now()}-${rand()}`;
    const off = offsets?.[i] ?? { x: 0, y: i * 250 };
    const res = await request.post('/api/waypoints', {
      data: { id, label, type: 'Feature', description: `About ${label}.`, position: { x: x + off.x, y: y + off.y } },
    });
    expect(res.ok()).toBeTruthy();
    made.waypoints.push(id);
    ids.push(id);
  }
  return ids;
}

async function addEdge(request: APIRequestContext, source: string, target: string, label?: string) {
  const id = `e-ov-${Date.now()}-${rand()}`;
  expect((await request.post('/api/edges', { data: { id, source, target, label } })).ok()).toBeTruthy();
  made.edges.push(id);
  return id;
}

async function addTour(request: APIRequestContext, stops: string[], description = '') {
  const id = `t-ov-${Date.now()}-${rand()}`;
  const name = `Overview Tour ${id.slice(-6)}`;
  const res = await request.post('/api/tours', {
    data: { id, name, description, stops: stops.map(waypointId => ({ waypointId })) },
  });
  expect(res.ok()).toBeTruthy();
  made.tours.push(id);
  return name;
}

/** The camera: React Flow's viewport transform, as numbers. */
async function camera(page: Page) {
  return page.locator('.react-flow__viewport').evaluate(el => {
    const t = (el as HTMLElement).style.transform;
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(t);
    return m ? { x: Number(m[1]), y: Number(m[2]), zoom: Number(m[3]) } : null;
  });
}

/** Wait until the camera has stopped moving (its animations take 400 ms). */
async function settled(page: Page) {
  let last = JSON.stringify(await camera(page));
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(150);
    const now = JSON.stringify(await camera(page));
    if (now === last) return;
    last = now;
  }
}

/** The part of the canvas not under the floating panel (or its tab). */
async function visibleArea(page: Page) {
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  // boundingBox() waits for its locator, so check what's there first.
  const panel = page.getByTestId('about-this-waypoint');
  const tab = page.getByRole('button', { name: 'Waypoints «' });
  const right = (await panel.count())
    ? (await panel.boundingBox())!.x
    : (await tab.count()) ? (await tab.boundingBox())!.x - 8 : pane.x + pane.width;
  return { x: pane.x, y: pane.y, right, bottom: pane.y + pane.height };
}

async function inView(page: Page, label: string) {
  const node = page.locator('.react-flow__node', { hasText: label }).first();
  const box = await node.boundingBox();
  if (!box) return false;
  const area = await visibleArea(page);
  return box.x >= area.x && box.y >= area.y && box.x + box.width <= area.right && box.y + box.height <= area.bottom;
}

const edgeClass = (page: Page, edgeId: string) => page.getByTestId(`rf__edge-${edgeId}`).getAttribute('class');

test('the whole tour stays in frame as you step; the path is drawn as trail, bridge and guide', async ({ page, request }) => {
  const labels = [`Ov A ${rand()}`, `Ov B ${rand()}`, `Ov C ${rand()}`];
  const [a, b, c] = await addWaypoints(request, labels);
  // Stops 1 → 2 are linked (the other way round still counts); 2 → 3 are not.
  const ab = await addEdge(request, b, a, 'follows');
  const name = await addTour(request, [a, b, c]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const bubble = page.getByTestId('tour-bubble');
  await expect(bubble).toContainText('Stop 1 of 3');
  await expect(bubble.getByRole('button', { name: 'Follow the stop' })).toBeVisible();

  // Selecting the tour fits every stop into the visible part of the map.
  await settled(page);
  for (const label of labels) expect(await inView(page, label), `${label} in view`).toBe(true);

  // On stop 1 the link to stop 2 is the bridge; there is no guide yet for 2 → 3.
  expect(await edgeClass(page, ab)).toContain('ct-bridge');
  await expect(page.locator('[data-testid^="rf__edge-tour-guide-"]')).toHaveCount(0);
  // Stop 3, not yet reached, sits at 60%; the current stop at full strength.
  await expect(page.locator('.react-flow__node', { hasText: labels[2] })).toHaveAttribute('style', /opacity: 0\.6/);

  // Next: the current stop moves, the camera doesn't.
  const before = await camera(page);
  await bubble.getByRole('button', { name: `Next: ${labels[1]} →` }).click();
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[1]);
  await page.waitForTimeout(700);
  expect(await camera(page)).toEqual(before);

  // The walked link is now the trail, with its label; 2 → 3 has a dotted guide as the bridge.
  expect(await edgeClass(page, ab)).toContain('ct-trail');
  await expect(page.getByTestId(`rf__edge-${ab}`)).toContainText('follows');
  const guide = page.locator('[data-testid^="rf__edge-tour-guide-"]');
  await expect(guide).toHaveCount(1);
  expect(await guide.getAttribute('class')).toContain('ct-guide');
  expect(await guide.getAttribute('class')).toContain('ct-bridge');
  // Stop 1, visited, is back at full strength (no opacity set).
  await expect(page.locator('.react-flow__node', { hasText: labels[0] })).not.toHaveAttribute('style', /opacity/);

  // Prev: the camera still holds; the path goes back to its first state.
  await bubble.getByRole('button', { name: '← Prev' }).click();
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[0]);
  await page.waitForTimeout(700);
  expect(await camera(page)).toEqual(before);
  expect(await edgeClass(page, ab)).toContain('ct-bridge');
  await expect(guide).toHaveCount(0);
});

test('a step pans only when the stop is out of view, and only as far as needed; hand zoom stays', async ({ page, request }) => {
  const labels = [`Ov Near ${rand()}`, `Ov Far ${rand()}`];
  const [a, b] = await addWaypoints(request, labels, [{ x: 0, y: 0 }, { x: 3000, y: 0 }]);
  const name = await addTour(request, [a, b]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const bubble = page.getByTestId('tour-bubble');
  await expect(bubble).toContainText('Stop 1 of 2');
  await settled(page);
  expect(await inView(page, labels[0])).toBe(true);
  expect(await inView(page, labels[1])).toBe(true);

  // Zoom in by hand (React Flow's control, about the centre) until the far
  // stop has left the view. A step never undoes this zoom.
  const zoomIn = page.locator('.react-flow__controls-zoomin');
  for (let i = 0; i < 12 && (await inView(page, labels[1])); i++) {
    await zoomIn.dispatchEvent('click');
    await settled(page);
  }
  expect(await inView(page, labels[1])).toBe(false);
  const before = (await camera(page))!;

  // The zoom may have pushed stop 1's bubble off-screen too, so step by a
  // dispatched click rather than a pointer click.
  await bubble.getByRole('button', { name: `Next: ${labels[1]} →` }).dispatchEvent('click');
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[1]);
  await settled(page);
  const after = (await camera(page))!;
  expect(after.zoom).toBeCloseTo(before.zoom, 5);
  expect(after.x).not.toBe(before.x);
  expect(await inView(page, labels[1])).toBe(true);
  // Its bubble is in view too.
  const bubbleBox = (await bubble.boundingBox())!;
  const area = await visibleArea(page);
  expect(bubbleBox.y + bubbleBox.height).toBeLessThanOrEqual(area.bottom + 1);
  expect(bubbleBox.x + bubbleBox.width).toBeLessThanOrEqual(area.right + 1);
});

test('Follow the stop centres each stop at a readable zoom and is remembered; Whole tour fits again', async ({ page, request }) => {
  const labels = [`Ov F1 ${rand()}`, `Ov F2 ${rand()}`, `Ov F3 ${rand()}`];
  const ids = await addWaypoints(request, labels);
  const name = await addTour(request, ids);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const bubble = page.getByTestId('tour-bubble');
  await settled(page);
  expect((await camera(page))!.zoom).toBeLessThan(1);

  // Follow: today's zoom-in on the stop (1.0 to 1.5).
  await bubble.getByRole('button', { name: 'Follow the stop' }).click();
  await expect(bubble.getByRole('button', { name: 'Whole tour' })).toBeVisible();
  await expect.poll(async () => (await camera(page))!.zoom).toBeGreaterThanOrEqual(1);
  // In follow view the other stops recede evenly, as before.
  await expect(page.locator('.react-flow__node', { hasText: labels[2] })).toHaveAttribute('style', /opacity: 0\.85/);
  expect(await page.evaluate(() => localStorage.getItem('cognitiveTours.tourView'))).toBe('follow');

  // A reload keeps the follow view.
  await page.reload();
  await page.getByLabel('Tour:').selectOption({ label: name });
  await expect(bubble.getByRole('button', { name: 'Whole tour' })).toBeVisible();
  await expect.poll(async () => (await camera(page))!.zoom).toBeGreaterThanOrEqual(1);

  // Back to the whole tour: every stop in frame again.
  await bubble.getByRole('button', { name: 'Whole tour' }).click();
  await expect(bubble.getByRole('button', { name: 'Follow the stop' })).toBeVisible();
  await settled(page);
  for (const label of labels) expect(await inView(page, label), `${label} in view`).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('cognitiveTours.tourView'))).toBe('whole');
});

test('the tour header is one line: the name, and an eye that opens the description in a dialog', async ({ page, request }) => {
  const ids = await addWaypoints(request, [`Ov H1 ${rand()}`, `Ov H2 ${rand()}`]);
  const description = `Why this tour exists ${rand()}.`;
  const name = await addTour(request, ids, description);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const header = page.getByTestId('tour-header');
  await expect(header).toContainText(name);
  await expect(header).not.toContainText(description);
  await expect(header).not.toContainText('Tour Description');
  const headerBox = (await header.boundingBox())!;
  expect(headerBox.height).toBeLessThan(48);

  const eye = header.getByRole('button', { name: 'About this tour' });
  await eye.click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Tour description');
  await expect(dialog).toContainText(description);

  // Escape closes the dialog and nothing else: the tour is still running.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#tour-select')).not.toHaveValue('');
  await expect(page.getByTestId('tour-bubble')).toBeVisible();

  // Close, and a click on the backdrop, close it too.
  await eye.click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await eye.click();
  await page.mouse.click(5, headerBox.y + headerBox.height + 200);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('tour-bubble')).toBeVisible();
});

test('a tour with no description has no eye', async ({ page, request }) => {
  const ids = await addWaypoints(request, [`Ov N1 ${rand()}`, `Ov N2 ${rand()}`]);
  const name = await addTour(request, ids);
  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  await expect(page.getByTestId('tour-header')).toContainText(name);
  await expect(page.getByTestId('tour-description-button')).toHaveCount(0);
});
