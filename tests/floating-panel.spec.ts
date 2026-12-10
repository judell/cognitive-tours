import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

// The right-hand panel floats over the map's right edge instead of taking
// width from it: the canvas never resizes, the camera keeps the current
// stop in the uncovered part, and the corner controls stay reachable.

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const created: string[] = [];
const tours: string[] = [];

test.afterEach(async ({ request }) => {
  for (const id of tours.splice(0)) await request.delete(`/api/tours/${id}`);
  for (const id of created.splice(0)) await request.delete(`/api/waypoints/${id}`);
});

async function addWaypoint(request: APIRequestContext) {
  const id = `w-float-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const label = `Float ${id.slice(-6)}`;
  const res = await request.post('/api/waypoints', {
    data: {
      id,
      label,
      type: 'Feature',
      description: 'A floating-panel test waypoint.',
      position: { x: -3000 - created.length * 300, y: -3000 },
    },
  });
  expect(res.ok()).toBeTruthy();
  created.push(id);
  return { id, label };
}

async function addTour(request: APIRequestContext, stops: { id: string }[]) {
  const id = `t-float-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const name = `Float Tour ${id.slice(-6)}`;
  const res = await request.post('/api/tours', {
    data: { id, name, description: '', stops: stops.map(s => ({ waypointId: s.id })) },
  });
  expect(res.ok()).toBeTruthy();
  tours.push(id);
  return { id, name };
}

const canvasOf = (page: Page) => page.locator('.react-flow').first();

/** Wait until the camera has stopped moving (a click during a pan reads as a drag, not a click). */
async function mapSettled(page: Page) {
  const style = () => page.locator('.react-flow__viewport').getAttribute('style');
  let last = await style();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const now = await style();
    if (now === last) return;
    last = now;
  }
}

async function widthOf(page: Page) {
  const box = await canvasOf(page).boundingBox();
  expect(box).not.toBeNull();
  return box!.width;
}

/** The locator's box lies entirely left of the panel's left edge. */
async function leftOfPanel(page: Page, locator: ReturnType<Page['locator']>) {
  const panel = (await page.getByTestId('about-this-waypoint').boundingBox())!;
  const box = (await locator.boundingBox())!;
  return box.x + box.width <= panel.x + 0.5;
}

test('the canvas keeps its width when the panel opens, collapses and expands', async ({ page, request }) => {
  const { label } = await addWaypoint(request);
  await page.goto('/');
  const canvas = canvasOf(page);
  await expect(canvas).toBeVisible();
  const panel = page.getByTestId('about-this-waypoint');
  await expect(panel).toBeVisible();
  const before = await widthOf(page);

  // The panel lies over the canvas, not beside it.
  const canvasBox = (await canvas.boundingBox())!;
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.x).toBeLessThan(canvasBox.x + canvasBox.width - 100);
  expect(panelBox.x + panelBox.width).toBeCloseTo(canvasBox.x + canvasBox.width, 0);

  // Select a waypoint: the panel shows it, the canvas is the same width.
  await page.getByPlaceholder('Search…').fill(label);
  await expect(panel.getByRole('heading', { name: label })).toBeVisible();
  expect(await widthOf(page)).toBe(before);

  // Collapse: the tab floats where the panel was; the canvas is unchanged.
  await panel.getByTitle('Collapse waypoint panel').click();
  const tab = page.getByRole('button', { name: 'Waypoints «' });
  await expect(tab).toBeVisible();
  expect(await widthOf(page)).toBe(before);
  const tabBox = (await tab.boundingBox())!;
  expect(tabBox.x).toBeGreaterThan(canvasBox.x + canvasBox.width - 40);

  // Expand again.
  await tab.click();
  await expect(panel).toBeVisible();
  expect(await widthOf(page)).toBe(before);
});

test('clicking away from a waypoint leaves the panel closed, not on the introductory text', async ({ page, request }) => {
  const { label } = await addWaypoint(request);
  await page.goto('/');
  const panel = page.getByTestId('about-this-waypoint');
  await page.getByPlaceholder('Search…').fill(label);
  await expect(panel.getByRole('heading', { name: label })).toBeVisible();

  // Empty canvas: the selection clears and the panel collapses to its tab.
  await mapSettled(page);
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });
  await expect(panel).toHaveCount(0);
  const tab = page.getByRole('button', { name: 'Waypoints «' });
  await expect(tab).toBeVisible();

  // The introductory text is still there behind the tab.
  await tab.click();
  await expect(panel.getByRole('heading', { name: 'Waypoint panel' })).toBeVisible();

  // Escape with a waypoint selected and no tour does the same (Escape in the
  // search box itself only clears the search, so focus the map first by
  // clicking the selected waypoint).
  await page.getByPlaceholder('Search…').fill(label);
  await expect(panel.getByRole('heading', { name: label })).toBeVisible();
  await mapSettled(page);
  await page.locator('.react-flow__node', { hasText: label }).click();
  await expect(panel.getByRole('heading', { name: label })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(tab).toBeVisible();
});

test('stepping a tour keeps the canvas width and the current stop out from under the panel', async ({ page, request }) => {
  const a = await addWaypoint(request);
  const b = await addWaypoint(request);
  const { name } = await addTour(request, [a, b]);
  await page.goto('/');
  await expect(canvasOf(page)).toBeVisible();
  const before = await widthOf(page);

  await page.getByLabel('Tour:').selectOption({ label: name });
  const panel = page.getByTestId('about-this-waypoint');
  await expect(panel.getByRole('heading', { name: a.label })).toBeVisible();
  expect(await widthOf(page)).toBe(before);

  const stop = page.locator('[data-current-stop="true"]');
  await expect(stop).toContainText(a.label);
  // The camera takes 400 ms to settle on the stop.
  await expect.poll(() => leftOfPanel(page, stop)).toBe(true);

  await page.getByTestId('tour-bubble').getByRole('button', { name: `Next: ${b.label} →` }).click();
  await expect(panel.getByRole('heading', { name: b.label })).toBeVisible();
  expect(await widthOf(page)).toBe(before);
  await expect(stop).toContainText(b.label);
  await expect.poll(() => leftOfPanel(page, stop)).toBe(true);
});

test('with the panel open, + Add Waypoint and the search box are left of it', async ({ page, request }) => {
  await addWaypoint(request);
  await page.goto('/');
  await expect(page.getByTestId('about-this-waypoint')).toBeVisible();

  const add = page.getByTestId('canvas-add-waypoint');
  const search = page.getByPlaceholder('Search…');
  await expect(add).toBeVisible();
  await expect(search).toBeVisible();
  expect(await leftOfPanel(page, add)).toBe(true);
  expect(await leftOfPanel(page, search)).toBe(true);

  // Collapsed, they move right but stay clear of the tab.
  await page.getByTitle('Collapse waypoint panel').click();
  const tab = page.getByRole('button', { name: 'Waypoints «' });
  await expect(tab).toBeVisible();
  const tabBox = (await tab.boundingBox())!;
  const searchBox = (await search.boundingBox())!;
  expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(tabBox.x + 0.5);
});
