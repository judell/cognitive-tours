import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { diagramIdFromSearch, diagramPathTo, diagramSearch } from '../app/lib/project';
import { keepPositions } from './keep-positions';

// Diagram navigation (diagram-navigation, Dec 10): a site is a tree of
// diagrams and the app shows one at a time. A door (a waypoint whose
// opensDiagramId names a child diagram) carries a corner marker; its card has
// an Open <name> button that descends; a breadcrumb row above the map names
// the path and an Up control goes back, landing with the door selected and
// its card closed. The URL carries the diagram as ?d=<id>, pushed on every
// move, so Back goes up and a deep link or reload lands on the diagram; an
// unknown id falls back to the root. The child diagram and the door are made
// through the API here (the UI for that is door-authoring).

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);
const made: { waypoints: string[]; diagrams: string[] } = { waypoints: [], diagrams: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
  for (const id of made.diagrams.splice(0)) await request.delete(`/api/diagrams/${id}`);
});

/** A child diagram, a door to it on the root, and one waypoint inside it. */
async function makeChild(request: APIRequestContext) {
  const suffix = `${Date.now()}-${rand()}`;
  const diagramId = `d-nav-${suffix}`;
  const diagramName = `Child ${suffix.slice(-6)}`;
  const created = await request.post('/api/diagrams', { data: { id: diagramId, name: diagramName } });
  expect(created.ok(), await created.text()).toBeTruthy();
  made.diagrams.push(diagramId);

  const doorId = `w-nav-door-${suffix}`;
  const doorLabel = `Door ${suffix.slice(-6)}`;
  const door = await request.post('/api/waypoints', {
    data: {
      id: doorId,
      label: doorLabel,
      type: 'Feature',
      description: 'Opens the child diagram.',
      opensDiagramId: diagramId,
      // A row of its own, well away from the other suites' rows (tests run in parallel).
      position: { x: -5000 - made.waypoints.length * 300, y: -4200 },
    },
  });
  expect(door.ok(), await door.text()).toBeTruthy();
  made.waypoints.push(doorId);

  const insideId = `w-nav-in-${suffix}`;
  const insideLabel = `Inside ${suffix.slice(-6)}`;
  const inside = await request.post('/api/waypoints', {
    data: {
      id: insideId,
      label: insideLabel,
      type: 'Code Component',
      description: 'Lives on the child diagram.',
      diagramId,
      position: { x: 100, y: 100 },
    },
  });
  expect(inside.ok(), await inside.text()).toBeTruthy();
  made.waypoints.push(insideId);

  return { diagramId, diagramName, doorId, doorLabel, insideId, insideLabel };
}

const node = (page: Page, label: string) => page.locator('.react-flow__node', { hasText: label }).first();

/** Wait until the camera has stopped moving (a click during a pan reads as a drag). */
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

/** Bring a waypoint into view with the search box, then click it: its card opens. */
async function open(page: Page, label: string) {
  await page.getByPlaceholder('Search…').fill(label);
  await expect(page.locator('[data-current-match="true"]')).toContainText(label);
  await mapSettled(page);
  await node(page, label).click();
  const dialog = page.getByTestId('waypoint-dialog');
  await expect(dialog.getByRole('heading', { name: label })).toBeVisible();
  return dialog;
}

const diagramInUrl = (page: Page) => diagramIdFromSearch(new URL(page.url()).search);

test('the URL helpers', () => {
  expect(diagramSearch('d-map')).toBe('');
  expect(diagramSearch('d-child')).toBe('?d=d-child');
  expect(diagramIdFromSearch('')).toBeNull();
  expect(diagramIdFromSearch('?d=d-child')).toBe('d-child');
  expect(diagramIdFromSearch('?d=')).toBeNull();
  // The path from the root follows the first door that opens each diagram.
  const waypoints = [
    { diagramId: 'd-map', opensDiagramId: 'd-a' },
    { diagramId: 'd-a', opensDiagramId: 'd-b' },
    { diagramId: 'd-map', opensDiagramId: 'd-b' }, // a second door into d-b: not the first
  ];
  expect(diagramPathTo('d-map', waypoints)).toEqual(['d-map']);
  expect(diagramPathTo('d-b', waypoints)).toEqual(['d-map', 'd-a', 'd-b']);
  // A diagram no door opens still sits under the root, so Up has somewhere to go.
  expect(diagramPathTo('d-orphan', waypoints)).toEqual(['d-map', 'd-orphan']);
  // A cycle of doors ends at the root too.
  expect(diagramPathTo('d-x', [{ diagramId: 'd-y', opensDiagramId: 'd-x' }, { diagramId: 'd-x', opensDiagramId: 'd-y' }])).toEqual([
    'd-map', 'd-y', 'd-x',
  ]);
});

test('a door shows its marker; Open descends; the breadcrumb names both; Up returns with the door selected', async ({ page, request }) => {
  const { diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // The root: the door with its marker, nothing from the child; the
  // breadcrumb shows the root alone, with Up disabled.
  const door = node(page, doorLabel);
  await expect(door).toBeVisible();
  await expect(door.getByTestId('door-marker')).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(page.getByTestId('breadcrumb-up')).toBeDisabled();
  expect(diagramInUrl(page)).toBeNull();

  // Its card: Open <name> in the header; a plain waypoint's card has no such button.
  const dialog = await open(page, doorLabel);
  const openButton = dialog.getByTestId('dialog-open-diagram');
  await expect(openButton).toHaveText(`Open ${diagramName}`);
  await openButton.click();

  // The child: its waypoint, not the door; both names in the breadcrumb, the
  // current one last and bold; the URL names it; no card is open.
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(node(page, doorLabel)).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  const breadcrumb = page.getByTestId('breadcrumb');
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveText(['Map']);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveCSS('font-weight', '700');
  await expect.poll(() => diagramInUrl(page)).not.toBeNull();
  await expect(page.getByTestId('breadcrumb-up')).toBeEnabled();

  // A waypoint that isn't a door has no Open button, and no marker.
  const inside = await open(page, insideLabel);
  await expect(inside.getByTestId('dialog-open-diagram')).toHaveCount(0);
  await expect(node(page, insideLabel).getByTestId('door-marker')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);

  // Up: back on the root with the door selected and its card closed.
  await page.getByTestId('breadcrumb-up').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  expect(diagramInUrl(page)).toBeNull();
  await expect(page.getByTestId('breadcrumb-up')).toBeDisabled();
});

test('?d= deep-links to a diagram; the breadcrumb is computed from the door; the browser\'s Back goes up', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideLabel } = await makeChild(request);

  // A deep link lands on the child, with the path worked out from the door.
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(node(page, doorLabel)).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb').getByTestId('breadcrumb-item')).toHaveText(['Map']);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  expect(diagramInUrl(page)).toBe(diagramId);

  // A reload stays there.
  await page.reload();
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);

  // The breadcrumb's root goes up; Back then returns to the child (Forward
  // in effect) and Back again goes up, each with the door selected.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  expect(diagramInUrl(page)).toBeNull();

  await page.goBack();
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  expect(diagramInUrl(page)).toBe(diagramId);

  // Descend through the door's card, then Back goes up.
  await page.goForward();
  await expect(node(page, doorLabel)).toBeVisible();
  const dialog = await open(page, doorLabel);
  await dialog.getByTestId('dialog-open-diagram').click();
  await expect(node(page, insideLabel)).toBeVisible();
  await page.goBack();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  expect(diagramInUrl(page)).toBeNull();
});

test('an unknown diagram id falls back to the root and leaves the URL', async ({ page, request }) => {
  const { doorLabel } = await makeChild(request);
  await page.goto('/?d=d-no-such-diagram');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect.poll(() => diagramInUrl(page)).toBeNull();
});

test('+ Add Waypoint creates on the diagram shown, and Export full map is titled with its name', async ({ page, request }) => {
  const { diagramId, diagramName, insideLabel } = await makeChild(request);
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();

  const label = `Made here ${rand()}`;
  await page.getByTestId('canvas-add-waypoint').click();
  const form = page.locator('.fixed.inset-0.z-50');
  await form.getByPlaceholder('Short descriptive title').fill(label);
  await form.locator('select').selectOption('Feature');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(node(page, label)).toBeVisible();
  await expect.poll(async () => {
    const { waypoints } = (await (await request.get('/api/data')).json()) as { waypoints: { id: string; label: string; diagramId?: string }[] };
    const w = waypoints.find(x => x.label === label);
    if (w) made.waypoints.push(w.id);
    return w?.diagramId;
  }).toBe(diagramId);
  // What you just made glows (the red halo), here as anywhere.
  await expect(node(page, label).locator('[data-new="true"]')).toHaveCount(1);

  // Export full map on a child exports that diagram, headed with its name.
  const exportButton = page.getByRole('button', { name: 'Export full map ↓' });
  await expect(exportButton).toHaveAttribute('title', `Export the diagram "${diagramName}" as markdown`);
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text.split('\n')[0]).toContain(`# ${diagramName}`);
  expect(text).toContain(insideLabel);
  expect(text).toContain(label);
  // Nothing from the root.
  const { waypoints } = (await (await request.get('/api/data')).json()) as { waypoints: { label: string; diagramId?: string }[] };
  const rootLabel = waypoints.find(w => (w.diagramId ?? 'd-map') === 'd-map')?.label;
  if (rootLabel) expect(text).not.toContain(`### ${rootLabel}`);
});
