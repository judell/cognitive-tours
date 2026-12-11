import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

// The waypoint card on the full map (WaypointDialog.tsx; Dec 10, in place of
// the right-hand panel, and since the same day a compact card docked in the
// map area's bottom-right corner with no backdrop, not a centred modal):
// clicking a waypoint opens it over the map, which never resizes; a click on
// empty canvas, Close and Escape close it; Description, Notes and More are
// expanders whose open state the browser remembers; Edit and Delete live under
// More; a link opens About this link in the same shell.

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);
const made: { waypoints: string[]; edges: string[] } = { waypoints: [], edges: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.edges.splice(0)) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
});

async function addWaypoint(request: APIRequestContext, fields: { description?: string; notes?: string } = {}) {
  const id = `w-wdlg-${Date.now()}-${rand()}`;
  const label = `Dialog ${id.slice(-6)}`;
  const res = await request.post('/api/waypoints', {
    data: {
      id,
      label,
      type: 'Feature',
      description: 'A dialog test waypoint.',
      ...fields,
      // A row of its own (edit-in-place uses y -3000), so parallel runs never stack waypoints.
      position: { x: -3000 - made.waypoints.length * 300, y: -3600 },
    },
  });
  expect(res.ok()).toBeTruthy();
  made.waypoints.push(id);
  return { id, label };
}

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

/** Bring the waypoint into view with the search box, then click it: its card opens. */
async function open(page: Page, label: string) {
  const search = page.getByPlaceholder('Search…');
  await search.fill(label);
  await expect(page.locator('[data-current-match="true"]')).toContainText(label);
  // The search spotlights without opening a card.
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await mapSettled(page);
  await page.locator('.react-flow__node', { hasText: label }).first().click();
  const dialog = page.getByTestId('waypoint-dialog');
  await expect(dialog.getByRole('heading', { name: label })).toBeVisible();
  return dialog;
}

const canvasWidth = async (page: Page) => (await page.locator('.react-flow').first().boundingBox())!.width;
/** Empty canvas, top-left of the pane: away from the card (bottom-right) and the controls (top-right). */
const clickEmptyCanvas = (page: Page) => page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });

test('clicking a waypoint opens a card in the map\'s bottom-right over an unchanged map; empty canvas, Close and Escape close it', async ({ page, request }) => {
  const { label } = await addWaypoint(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  const before = await canvasWidth(page);
  // Nothing sits beside or over the map until something is clicked.
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByText('Getting oriented')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Waypoints «' })).toHaveCount(0);

  const dialog = await open(page, label);
  await expect(page.getByRole('dialog', { name: label })).toBeVisible();
  await expect(dialog.getByText('Feature', { exact: true })).toBeVisible();
  await expect(dialog.getByTestId('dialog-stop-count')).toHaveCount(0);
  // No narrative to show: Description is open by default.
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByTestId('waypoint-description')).toHaveText('A dialog test waypoint.');
  expect(await canvasWidth(page)).toBe(before);
  // A compact card in the map area's bottom-right corner, no wider than 380, no backdrop.
  await expect(page.getByTestId('waypoint-dialog-backdrop')).toHaveCount(0);
  const map = (await page.locator('[data-start-here="map"]').boundingBox())!;
  const box = (await dialog.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(380);
  expect(box.x).toBeGreaterThan(map.x + map.width / 2);
  expect(Math.abs(box.x + box.width - (map.x + map.width - 16))).toBeLessThan(2);
  expect(Math.abs(box.y + box.height - (map.y + map.height - 16))).toBeLessThan(2);
  expect(box.height).toBeLessThanOrEqual(map.height * 0.85 + 1);
  // Focus starts on Close.
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();

  // A click on empty canvas closes it; nothing stays selected on the map.
  await clickEmptyCanvas(page);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);
  expect(await canvasWidth(page)).toBe(before);

  // Close.
  await page.locator('.react-flow__node', { hasText: label }).first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);

  // Escape.
  await page.locator('.react-flow__node', { hasText: label }).first().click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // A double-click on a waypoint without a door does nothing (Dec 10,
  // minimal-map Part A; until then it opened the edit form): no form, and no
  // card either, since the double-click cancels the single click's pause.
  await page.locator('.react-flow__node', { hasText: label }).first().dblclick();
  const title = page.getByPlaceholder('Short descriptive title');
  await page.waitForTimeout(400);
  await expect(title).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  // Edit lives under the card's More.
  await page.locator('.react-flow__node', { hasText: label }).first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('section-more').click();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(title).toHaveValue(label);
  await page.keyboard.press('Escape');
  await expect(title).toHaveCount(0);
});

test('Notes and More are folded until opened and stay open across a reload; More holds Edit and Delete', async ({ page, request }) => {
  const { label } = await addWaypoint(request, { notes: 'A long working aside.' });
  await page.goto('/');
  let dialog = await open(page, label);

  // Notes: closed, then open.
  const notesSection = dialog.getByTestId('section-notes');
  await expect(notesSection).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByTestId('waypoint-notes')).toHaveCount(0);
  await notesSection.click();
  await expect(dialog.getByTestId('waypoint-notes')).toHaveText('A long working aside.');

  // More: closed, and Edit and Delete are inside it.
  const moreSection = dialog.getByTestId('section-more');
  await expect(moreSection).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await moreSection.click();
  await expect(dialog.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cognitiveTours.cardSections') ?? 'null'))).toEqual({
    notes: true,
    more: true,
  });

  // Edit: the form opens on top; Escape closes the form, not the card.
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  const title = page.getByPlaceholder('Short descriptive title');
  await expect(title).toHaveValue(label);
  await page.keyboard.press('Escape');
  await expect(title).toHaveCount(0);
  await expect(dialog).toBeVisible();

  // After a reload the browser remembers both sections open; Description's default is untouched.
  await page.reload();
  dialog = await open(page, label);
  await expect(dialog.getByTestId('section-notes')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByTestId('section-more')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByTestId('waypoint-notes')).toHaveText('A long working aside.');

  // Delete: the waypoint goes, the card with it, Undo is offered.
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.react-flow__node', { hasText: label })).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('undo-toast')).toContainText(`Deleted ${label}.`);
});

test('a link opens About this link in the same card', async ({ page, request }) => {
  const a = await addWaypoint(request);
  const b = await addWaypoint(request);
  const edgeId = `e-wdlg-${Date.now()}-${rand()}`;
  expect((await request.post('/api/edges', { data: { id: edgeId, source: a.id, target: b.id, label: 'joins' } })).ok()).toBeTruthy();
  made.edges.push(edgeId);

  await page.goto('/');
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);
  await edge.locator('path').first().dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'About this link' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('link-detail').getByTestId('link-label')).toHaveText('joins');
  // The header holds only Close: no stepping row, no sections.
  await expect(dialog.getByTestId('dialog-stop-count')).toHaveCount(0);
  await expect(dialog.getByTestId('section-description')).toHaveCount(0);
  await expect(page.getByTestId('about-this-waypoint')).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog-backdrop')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.react-flow__edge.selected')).toHaveCount(0);
  await expect(edge).toHaveCount(1);
});
