import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

// A tour is read by clicking (tour-read-by-click, Dec 10): selecting a tour
// opens no stop; the map stays whole and legible, the stops are numbered and
// bordered in amber, and a Start here arrow points at stop 1. Clicking any
// waypoint opens its dialog; for a stop the dialog has Stop N of M, Prev and
// Next. Closing it leaves the tour active and marks the stop you left off.
// Since the same day the dialog is a compact card docked in the map area's
// bottom-right corner with no backdrop: the narrative first, then Description,
// Notes and More as expanders whose open state this browser remembers
// (localStorage cognitiveTours.cardSections); a click on empty canvas closes it.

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

/** Waypoints in a column of their own, well right of everything (tests run in parallel). */
async function addWaypoints(request: APIRequestContext, labels: string[], offsets?: { x: number; y: number }[]) {
  const { waypoints } = (await (await request.get('/api/data')).json()) as {
    waypoints: { position: { x: number; y: number } }[];
  };
  const x = waypoints.length === 0 ? 100 : Math.max(...waypoints.map(w => w.position.x)) + 1500;
  const y = waypoints.length > 0 ? Math.min(...waypoints.map(w => w.position.y)) : 100;
  const ids: string[] = [];
  for (const [i, label] of labels.entries()) {
    const id = `w-dlg-${Date.now()}-${rand()}`;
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
  const id = `e-dlg-${Date.now()}-${rand()}`;
  expect((await request.post('/api/edges', { data: { id, source, target, label } })).ok()).toBeTruthy();
  made.edges.push(id);
  return id;
}

async function addTour(request: APIRequestContext, stops: { waypointId: string; narrative?: string }[]) {
  const id = `t-dlg-${Date.now()}-${rand()}`;
  const name = `Dialog Tour ${id.slice(-6)}`;
  const res = await request.post('/api/tours', { data: { id, name, description: '', stops } });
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

const node = (page: Page, label: string) => page.locator('.react-flow__node', { hasText: label }).first();
const edgeClass = (page: Page, edgeId: string) => page.getByTestId(`rf__edge-${edgeId}`).getAttribute('class');

test('selecting a tour opens no stop; the map stays whole, stops are numbered, stop 1 glows', async ({ page, request }) => {
  const labels = [`Dlg A ${rand()}`, `Dlg B ${rand()}`, `Dlg C ${rand()}`, `Dlg Other ${rand()}`];
  // Three stops in a column, and a waypoint that isn't in the tour just below them.
  const [a, b, c, other] = await addWaypoints(request, labels, [
    { x: 0, y: 0 },
    { x: 0, y: 250 },
    { x: 0, y: 500 },
    { x: 0, y: 660 },
  ]);
  const ab = await addEdge(request, a, b, 'follows');
  const name = await addTour(request, [
    { waypointId: a, narrative: 'Words for the first stop.' },
    { waypointId: b },
    { waypointId: c, narrative: 'Closing words.' },
  ]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const dialog = page.getByTestId('waypoint-dialog');
  const start = page.locator('[data-start-stop="true"]');

  // No stop is open; stop 1 glows as the way in, and nothing else is on the map.
  await expect(dialog).toHaveCount(0);
  await expect(start).toBeVisible();
  await expect(start).toHaveAttribute('data-tour-stop', '1');
  await expect(page.locator('[data-current-stop="true"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exit tour' })).toHaveCount(0);

  // Every stop carries its number and an amber border; nothing is faded.
  for (const [i, label] of labels.slice(0, 3).entries()) {
    const box = node(page, label).locator('[data-tour-stop]');
    await expect(box).toHaveAttribute('data-tour-stop', String(i + 1));
    await expect(box.getByTestId('stop-badge')).toHaveText(String(i + 1));
    await expect(box.getByTestId('stop-badge')).toHaveAttribute('aria-label', `Stop ${i + 1}`);
    await expect(box).toHaveClass(/ring-amber-500/);
    await expect(node(page, label)).not.toHaveAttribute('style', /opacity/);
  }
  await expect(node(page, labels[3]).getByTestId('stop-badge')).toHaveCount(0);
  await expect(node(page, labels[3])).not.toHaveAttribute('style', /opacity/);
  // The glow is stop 1 itself: a heavier amber ring and the pulse, no arrow.
  await settled(page);
  await expect(node(page, labels[0]).locator('[data-start-stop="true"]')).toHaveCount(1);
  await expect(start).toHaveClass(/ring-4/);
  await expect(start).toHaveClass(/ct-start-pulse/);
  await expect(page.getByTestId('start-here-arrow')).toHaveCount(0);

  // Clicking it opens stop 1: Stop 1 of 3, Prev greyed, Next titled with stop 2's name, the narrative in amber.
  await start.click();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog', { name: labels[0] })).toBeVisible();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 3');
  await expect(page.getByTestId('dialog-prev')).toBeDisabled();
  await expect(page.getByTestId('dialog-next')).toBeEnabled();
  await expect(page.getByTestId('dialog-next')).toHaveAttribute('title', labels[1]);
  await expect(page.getByTestId('dialog-next')).toHaveAccessibleName('Next');
  await expect(page.getByTestId('dialog-prev')).toHaveAccessibleName('Prev');
  await expect(dialog.getByTestId('docent-narrative-bar')).toHaveText('Words for the first stop.');
  // With a narrative to show, Description starts closed; nothing is stored yet.
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByTestId('waypoint-description')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('cognitiveTours.cardSections'))).toBeNull();
  // A compact card docked in the map area's bottom-right corner, no backdrop.
  await expect(page.getByTestId('waypoint-dialog-backdrop')).toHaveCount(0);
  const map = (await page.locator('[data-start-here="map"]').boundingBox())!;
  const card = (await dialog.boundingBox())!;
  expect(card.width).toBeLessThanOrEqual(380);
  expect(card.x).toBeGreaterThan(map.x + map.width / 2);
  expect(Math.abs(card.x + card.width - (map.x + map.width - 16))).toBeLessThan(2);
  expect(Math.abs(card.y + card.height - (map.y + map.height - 16))).toBeLessThan(2);
  expect(card.height).toBeLessThanOrEqual(map.height * 0.85 + 1);
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[0]);
  await expect(start).toHaveCount(0);
  expect(await edgeClass(page, ab)).toContain('ct-bridge');

  // Next: the dialog moves to stop 2, the map holds still (the stop is in view).
  const before = await camera(page);
  await page.getByTestId('dialog-next').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 3');
  await expect(page.getByRole('dialog', { name: labels[1] })).toBeVisible();
  await expect(dialog.getByTestId('docent-narrative-bar')).toHaveCount(0);
  // No narrative: Description is open by default.
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByTestId('waypoint-description')).toHaveText(`About ${labels[1]}.`);
  await expect(page.getByTestId('dialog-prev')).toHaveAttribute('title', labels[0]);
  await expect(page.getByTestId('dialog-next')).toHaveAttribute('title', labels[2]);
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[1]);
  await page.waitForTimeout(700);
  expect(await camera(page)).toEqual(before);

  // Escape closes the dialog only: the tour is still selected, stop 2 is
  // marked as where you left off, the trail to it is drawn, the arrow is gone.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#tour-select')).not.toHaveValue('');
  await expect(page.getByTestId('tour-header')).toContainText(name);
  await expect(page.locator('[data-current-stop="true"]')).toHaveCount(0);
  const left = node(page, labels[1]).locator('[data-last-read="true"]');
  await expect(left).toHaveCount(1);
  await expect(left).toHaveAttribute('style', /dashed/);
  await expect(node(page, labels[0]).locator('[data-last-read]')).toHaveCount(0);
  expect(await edgeClass(page, ab)).toContain('ct-trail');
  // No dotted guide where consecutive stops have no link (removed Dec 11).
  await expect(page.locator('[data-testid^="rf__edge-tour-guide-"]')).toHaveCount(0);
  await expect(start).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await camera(page)).toEqual(before);

  // Any stop is a click away: stop 3 directly.
  await node(page, labels[2]).click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 3 of 3');
  await expect(page.getByTestId('dialog-next')).toBeDisabled();
  await expect(page.getByTestId('dialog-prev')).toHaveAttribute('title', labels[1]);
  await expect(dialog.getByTestId('docent-narrative-bar')).toHaveText('Closing words.');
  await expect(page.locator('[data-current-stop="true"]')).toContainText(labels[2]);
  // Opening Description is remembered for this browser.
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'false');
  await dialog.getByTestId('section-description').click();
  await expect(dialog.getByTestId('waypoint-description')).toHaveText(`About ${labels[2]}.`);
  expect(await page.evaluate(() => localStorage.getItem('cognitiveTours.cardSections'))).toBe('{"description":true}');
  // Close moves the mark to stop 3.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(node(page, labels[2]).locator('[data-last-read="true"]')).toHaveCount(1);
  await expect(node(page, labels[1]).locator('[data-last-read]')).toHaveCount(0);

  // Stop 1 again: the stored choice overrides the narrative default; closing
  // Description is stored too and carries across Next.
  await node(page, labels[0]).click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 3');
  await expect(dialog.getByTestId('docent-narrative-bar')).toHaveText('Words for the first stop.');
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'true');
  await dialog.getByTestId('section-description').click();
  await expect(dialog.getByTestId('waypoint-description')).toHaveCount(0);
  await page.getByTestId('dialog-next').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 3');
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'false');
  // A click on empty canvas closes the card (there is no backdrop): stop 2 is where you left off.
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });
  await expect(dialog).toHaveCount(0);
  await expect(node(page, labels[1]).locator('[data-last-read="true"]')).toHaveCount(1);
  await expect(node(page, labels[2]).locator('[data-last-read]')).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);

  // A waypoint outside the tour: a dialog with no stepping row; the tour is untouched.
  await node(page, labels[3]).click();
  await expect(page.getByRole('dialog', { name: labels[3] })).toBeVisible();
  await expect(page.getByTestId('dialog-stop-count')).toHaveCount(0);
  await expect(page.getByTestId('dialog-next')).toHaveCount(0);
  await expect(page.locator('#tour-select')).not.toHaveValue('');
  // Empty canvas closes it too; the mark stays on stop 2.
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });
  await expect(dialog).toHaveCount(0);
  await expect(node(page, labels[1]).locator('[data-last-read="true"]')).toHaveCount(1);

  // The section choice survives a reload.
  await page.reload();
  await page.getByLabel('Tour:').selectOption({ label: name });
  await settled(page);
  await node(page, labels[1]).click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 3');
  await expect(dialog.getByTestId('section-description')).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => localStorage.getItem('cognitiveTours.cardSections'))).toBe('{"description":false}');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // The selector's None ends the tour: no badges, no header. (Since
  // doors-and-tours-per-diagram it reads "show this diagram": the selector
  // lists the diagram's tours, and None shows the diagram without one.)
  await expect(page.locator('#tour-select option').first()).toHaveText('None (show this diagram)');
  await page.getByLabel('Tour:').selectOption({ value: '' });
  await expect(page.locator('#tour-select')).toHaveValue('');
  // The tour's name leaves the row above the map (the row itself stays when
  // the site has other diagrams: it holds the breadcrumb).
  await expect(page.locator('#tour-header-name')).toHaveCount(0);
  await expect(page.getByTestId('stop-badge')).toHaveCount(0);
  await expect(page.locator('[data-last-read]')).toHaveCount(0);
});

test('switching tours forgets where you left off and glows stop 1 again', async ({ page, request }) => {
  const labels = [`Dlg S1 ${rand()}`, `Dlg S2 ${rand()}`];
  const [a, b] = await addWaypoints(request, labels);
  const first = await addTour(request, [{ waypointId: a }, { waypointId: b }]);
  const second = await addTour(request, [{ waypointId: b }, { waypointId: a }]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: first });
  await page.locator('[data-start-stop="true"]').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
  await page.keyboard.press('Escape');
  await expect(node(page, labels[0]).locator('[data-last-read="true"]')).toHaveCount(1);

  // The second tour starts afresh: its stop 1 is the other waypoint.
  await page.getByLabel('Tour:').selectOption({ label: second });
  await expect(page.locator('[data-last-read]')).toHaveCount(0);
  await expect(node(page, labels[1]).locator('[data-tour-stop]')).toHaveAttribute('data-tour-stop', '1');
  const start = page.locator('[data-start-stop="true"]');
  await expect(start).toBeVisible();
  await start.click();
  await expect(page.getByRole('dialog', { name: labels[1] })).toBeVisible();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
});

test('the Intro\'s "Step through a tour" rings the glowing first stop', async ({ page, request }) => {
  const ids = await addWaypoints(request, [`Dlg I1 ${rand()}`, `Dlg I2 ${rand()}`]);
  await addTour(request, [{ waypointId: ids[0] }, { waypointId: ids[1] }]);
  await page.goto('/');
  await page.getByRole('button', { name: 'Intro', exact: true }).click();
  const card = page.getByRole('dialog', { name: 'Intro', exact: true });
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Next' }).click();
  await expect(card).toContainText('Step through a tour');
  await expect(card).toContainText('The first stop glows');
  const start = page.locator('[data-start-stop="true"]');
  await expect(start).toBeVisible();
  // The highlight ring sits around the glowing first stop (its box plus 4 px each way).
  await expect.poll(async () => {
    const ring = (await page.getByTestId('start-here-highlight').boundingBox())!;
    const box = (await start.boundingBox())!;
    return Math.abs(ring.x + 4 - box.x) < 3 && Math.abs(ring.y + 4 - box.y) < 3;
  }).toBe(true);
  // Since strip-plugin-skills (Dec 11) this is the Intro's last step.
  await card.getByRole('button', { name: 'Done' }).click();
  await expect(card).toHaveCount(0);
  // The tour it selected (the map's first, or the site's Start here tour) is
  // still there to read, and no stop has been opened for the reader.
  await expect(start).toBeVisible();
  await expect(page.locator('#tour-select')).not.toHaveValue('');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
});

test('the glow on stop 1 goes once any stop is opened, and the usual marks remain', async ({ page, request }) => {
  const labels = [`TD G1 ${rand()}`, `TD G2 ${rand()}`];
  const ids = await addWaypoints(request, labels);
  const name = await addTour(request, [{ waypointId: ids[0] }, { waypointId: ids[1] }]);
  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  const start = page.locator('[data-start-stop="true"]');
  await expect(start).toHaveAttribute('data-tour-stop', '1');
  await expect(start).toHaveClass(/ct-start-pulse/);

  // Opening stop 2 (not stop 1) is enough: the way in has been found.
  await node(page, labels[1]).click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 2');
  await expect(page.locator('[data-start-stop]')).toHaveCount(0);
  const stop1 = node(page, labels[0]).locator('[data-tour-stop="1"]');
  await expect(stop1).not.toHaveClass(/ct-start-pulse/);
  await expect(stop1).toHaveClass(/ring-2/);
  await expect(stop1.getByTestId('stop-badge')).toHaveText('1');

  // Closing keeps it gone; the stop just read gets its dashed mark.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-start-stop]')).toHaveCount(0);
  await expect(node(page, labels[1]).locator('[data-last-read="true"]')).toHaveCount(1);
});

// Dec 11 (new-diagram-and-close-refit, Part A): stepping with Prev or Next,
// or adding the open waypoint to the tour, changes the open waypoint without
// a click on the map, so React Flow never heard that the earlier one was
// deselected: it stayed in the box selection and a phantom "2 waypoints
// selected" bar appeared. Now the previous waypoint leaves the box selection
// whenever the open one changes; a real multi-selection (a ⌘/Ctrl-click, a
// shift-drag, which never change the open waypoint) still shows the bar.
test('Prev, Next and Add to tour leave one waypoint selected: no selection bar; a ⌘-click still shows it', async ({ page, request }) => {
  const labels = [`Bar A ${rand()}`, `Bar B ${rand()}`, `Bar C ${rand()}`, `Bar Other ${rand()}`];
  const [a, b, c] = await addWaypoints(request, labels, [
    { x: 0, y: 0 },
    { x: 0, y: 250 },
    { x: 0, y: 500 },
    { x: 0, y: 660 },
  ]);
  const name = await addTour(request, [{ waypointId: a }, { waypointId: b }, { waypointId: c }]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: name });
  await settled(page);
  const dialog = page.getByTestId('waypoint-dialog');
  const bar = page.getByTestId('selection-bar');
  const selected = page.locator('.react-flow__node.selected');

  // Click stop 1: it is the one selected node, no bar.
  await node(page, labels[0]).click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 3');
  await expect(selected).toHaveCount(1);
  await expect(bar).toHaveCount(0);

  // Next: stop 2 is open and the only selected node; still no bar.
  await page.getByTestId('dialog-next').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 3');
  await expect(bar).toHaveCount(0);
  await expect(selected).toHaveCount(1);
  await expect(selected).toContainText(labels[1]);

  // Next again, then Prev: the same.
  await page.getByTestId('dialog-next').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 3 of 3');
  await expect(bar).toHaveCount(0);
  await page.getByTestId('dialog-prev').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 3');
  await expect(bar).toHaveCount(0);
  await expect(selected).toHaveCount(1);
  await expect(selected).toContainText(labels[1]);

  // Add to tour on a waypoint outside the tour (its card, More → Add to
  // tour): it becomes stop 4 and the open waypoint; no bar either.
  await node(page, labels[3]).click();
  await expect(page.getByRole('dialog', { name: labels[3] })).toBeVisible();
  const more = dialog.getByTestId('section-more');
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await dialog.getByTestId('add-to-tour').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 4 of 4');
  await expect(bar).toHaveCount(0);
  await expect(selected).toHaveCount(1);
  await page.getByTestId('dialog-prev').click();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 3 of 4');
  await expect(bar).toHaveCount(0);

  // A ⌘/Ctrl-click adds to the batch without changing the open waypoint: the bar shows.
  await node(page, labels[0]).click({ modifiers: ['ControlOrMeta'] });
  await expect(bar).toBeVisible();
  await expect(bar).toContainText('2 waypoints selected');
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 3 of 4');
  await expect(selected).toHaveCount(2);
  // Clear empties it; the card and the tour stay.
  await bar.getByRole('button', { name: 'Clear' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 3 of 4');
  await expect(page.locator('#tour-select')).not.toHaveValue('');
});
