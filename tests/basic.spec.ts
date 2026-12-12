import { test, expect } from '@playwright/test';
import { pickOpeningTourId } from '../app/lib/project';
import { keepPositions } from './keep-positions';

keepPositions(test);

/**
 * A point on screen in map coordinates, from the map's current pan and zoom.
 * Placement tests compare in map coordinates because the map zooms to a new
 * waypoint as it's saved, so its position on screen moves.
 */
async function toMap(page: import('@playwright/test').Page, p: { x: number; y: number }) {
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  const style = (await page.locator('.react-flow__viewport').getAttribute('style'))!;
  const [, tx, ty, k] = style.match(/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/)!.map(Number);
  return { x: (p.x - pane.x - tx) / k, y: (p.y - pane.y - ty) / k, zoom: k };
}

/** Wait until the map has stopped moving (it pans to a waypoint you just saved). */
async function mapSettled(page: import('@playwright/test').Page) {
  const style = () => page.locator('.react-flow__viewport').getAttribute('style');
  let last = await style();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const now = await style();
    if (now === last) return;
    last = now;
  }
}

/** The saved centre of a waypoint, by label (nodes are up to 180 x 60). */
async function savedCentre(request: import('@playwright/test').APIRequestContext, label: string) {
  const { waypoints } = await (await request.get('/api/data')).json();
  const w = waypoints.find((x: { label: string }) => x.label === label);
  return { x: w.position.x + 90, y: w.position.y + 30 };
}

test.describe('create a waypoint', () => {
  let waypointLabel: string;

  test.afterEach(async ({ request }) => {
    const { waypoints } = await (await request.get('/api/data')).json();
    const wp = waypoints.find((w: { label: string }) => w.label === waypointLabel);
    if (wp) await request.delete(`/api/waypoints/${wp.id}`);
  });

  test('create a waypoint', async ({ page }) => {
    waypointLabel = `Playwright Test Waypoint ${Date.now()}`;
    await page.goto('/');
    await page.getByTestId('create-waypoint').click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(waypointLabel);
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(waypointLabel)).toBeVisible();
  });

  test('the New waypoint icon above the bottom-left stack opens the form and the waypoint lands on the map', async ({ page }) => {
    waypointLabel = `Playwright Icon Waypoint ${Date.now()}`;
    await page.goto('/');
    const icon = page.getByTestId('create-waypoint');
    await expect(icon).toHaveAttribute('title', 'New waypoint');
    // Above React Flow's zoom controls, at the same left edge.
    const iconBox = (await icon.boundingBox())!;
    const aaBox = (await page.locator('.react-flow__controls').boundingBox())!;
    expect(iconBox.y + iconBox.height).toBeLessThanOrEqual(aaBox.y);
    expect(Math.abs(iconBox.x - aaBox.x)).toBeLessThan(8);
    await icon.click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(waypointLabel);
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toHaveCount(0);
    await expect(page.locator('.react-flow__node', { hasText: waypointLabel })).toBeVisible();
  });

  test('a new waypoint appears where the cursor was on the map', async ({ page, request }) => {
    waypointLabel = `Playwright Cursor Waypoint ${Date.now()}`;
    await page.goto('/');
    const pane = (await page.locator('.react-flow__pane').boundingBox())!;
    // A spot with room for a node around it: next to an existing waypoint
    // the app (rightly) stacks the new one below it instead.
    const nodeBoxes = await Promise.all((await page.locator('.react-flow__node').all()).map(n => n.boundingBox()));
    const clear = (c: { x: number; y: number }) =>
      nodeBoxes.every(b => !b || c.x < b.x - 240 || c.x > b.x + b.width + 240 || c.y < b.y - 110 || c.y > b.y + b.height + 110);
    let cursor = { x: pane.x + pane.width * 0.4, y: pane.y + pane.height * 0.6 };
    // From the lower left: other tests running alongside add waypoints
    // mid-map.
    search: for (let fy = 0.85; fy > 0.2; fy -= 0.05) {
      for (let fx = 0.1; fx < 0.85; fx += 0.05) {
        const c = { x: pane.x + pane.width * fx, y: pane.y + pane.height * fy };
        if (clear(c)) { cursor = c; break search; }
      }
    }
    await page.mouse.move(cursor.x, cursor.y);
    const expected = await toMap(page, cursor);
    // Press the New waypoint icon from the keyboard, so the mouse never moves
    // over the stack and the last position the map saw is the one above.
    await page.getByTestId('create-waypoint').focus();
    await page.keyboard.press('Enter');
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(waypointLabel);
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();

    await expect(page.locator('.react-flow__node', { hasText: waypointLabel })).toBeVisible();
    const got = await savedCentre(request, waypointLabel);
    expect(Math.abs(got.x - expected.x)).toBeLessThan(180);
    expect(Math.abs(got.y - expected.y)).toBeLessThan(60);
  });

  test('a waypoint you create is centred', async ({ page }) => {
    waypointLabel = `Playwright Centred Waypoint ${Date.now()}`;
    await page.goto('/');
    await page.getByTestId('create-waypoint').click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(waypointLabel);
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();

    const node = page.locator('.react-flow__node', { hasText: waypointLabel });
    // Centred: the map zooms to it (animated, so poll).
    const pane = (await page.locator('.react-flow__pane').boundingBox())!;
    const centreX = pane.x + pane.width / 2;
    await expect.poll(async () => {
      const b = (await node.boundingBox())!;
      return Math.abs(b.x + b.width / 2 - centreX) + Math.abs(b.y + b.height / 2 - (pane.y + pane.height / 2));
    }, { timeout: 5000 }).toBeLessThan(40);
  });

  test('a new waypoint from the New waypoint icon goes where you last clicked on the map', async ({ page, request }) => {
    waypointLabel = `Playwright Click Waypoint ${Date.now()}`;
    await page.goto('/');
    const pane = (await page.locator('.react-flow__pane').boundingBox())!;
    // An empty spot on the map with room around it (next to a waypoint the
    // app stacks the new one below it instead), away from the bottom-left stack.
    const nodeBoxes = await Promise.all((await page.locator('.react-flow__node').all()).map(n => n.boundingBox()));
    const clear = (c: { x: number; y: number }) =>
      nodeBoxes.every(b => !b || c.x < b.x - 240 || c.x > b.x + b.width + 240 || c.y < b.y - 110 || c.y > b.y + b.height + 110);
    let click: { x: number; y: number } | null = null;
    found: for (let fy = 0.2; fy < 0.85; fy += 0.05) {
      for (let fx = 0.25; fx < 0.9; fx += 0.05) {
        const c = { x: pane.x + pane.width * fx, y: pane.y + pane.height * fy };
        if (clear(c)) { click = c; break found; }
      }
    }
    if (!click) throw new Error('no empty canvas point found');
    await page.mouse.click(click.x, click.y);
    const expected = await toMap(page, click);
    // The New waypoint icon, bottom left: the cursor ends up there, not at the click.
    await page.getByTestId('create-waypoint').click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(waypointLabel);
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();

    await expect(page.locator('.react-flow__node', { hasText: waypointLabel })).toBeVisible();
    const got = await savedCentre(request, waypointLabel);
    expect(Math.abs(got.x - expected.x)).toBeLessThan(180);
    expect(Math.abs(got.y - expected.y)).toBeLessThan(90);
  });
});

test.describe('double-click a waypoint', () => {
  let label: string;

  test.afterEach(async ({ request }) => {
    const { waypoints } = await (await request.get('/api/data')).json();
    const wp = waypoints.find((w: { label: string }) => w.label === label);
    if (wp) await request.delete(`/api/waypoints/${wp.id}`);
  });

  test('double-click on a waypoint without a door does nothing; a single click opens its card', async ({ page }) => {
    label = `Waypoint To Double-Click ${Date.now()}`;
    await page.goto('/');
    await page.getByTestId('create-waypoint').click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill(label);
    await form.locator('select').selectOption('Feature');
    const saved = page.waitForResponse(r => r.url().endsWith('/api/waypoints') && r.request().method() === 'POST');
    await form.getByRole('button', { name: 'Save' }).click();
    await saved;
    await expect(form).not.toBeVisible();

    // A double-click zoom doubles the scale; the map's own re-fit after a
    // save changes it far less.
    const scale = async () => Number((await page.locator('.react-flow__viewport').getAttribute('style'))!.match(/scale\(([\d.]+)\)/)![1]);
    const node = page.locator('.react-flow__node', { hasText: label });
    await expect(node).toBeVisible();
    await mapSettled(page);
    const before = await scale();
    // Clicked like a person: Playwright's own dblclick() sends the second
    // click at once, and selecting a node makes React Flow hide it for one
    // frame while it re-measures, so that second click would miss.
    const box = (await node.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(120);
    await page.mouse.click(x, y, { clickCount: 2 });
    // Not a door (Dec 10, minimal-map Part A): no edit form (it opened one
    // from Nov 4 to Dec 10), no card (the double-click cancels the single
    // click's pause), and no zoom (nodes carry nopan).
    await page.waitForTimeout(400);
    await expect(form).not.toBeVisible();
    await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
    expect(Math.abs(await scale() / before - 1)).toBeLessThan(0.5);

    // A single click opens the card, which is the editor.
    await page.mouse.click(x, y);
    const dialog = page.getByTestId('waypoint-dialog');
    await expect(dialog.getByRole('heading', { name: label })).toBeVisible();
    await expect(dialog.getByTestId('card-type')).toHaveValue('Feature');
  });
});

test.describe('delete a waypoint', () => {
  test.afterEach(async ({ request }) => {
    const { waypoints } = await (await request.get('/api/data')).json();
    const wp = waypoints.find((w: { label: string }) => w.label === 'Waypoint To Delete');
    if (wp) await request.delete(`/api/waypoints/${wp.id}`);
  });

  test('delete a waypoint', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('create-waypoint').click();
    const form = page.locator('.fixed.inset-0.z-50');
    await form.getByPlaceholder('Short descriptive title').fill('Waypoint To Delete');
    await form.locator('select').selectOption('Feature');
    await form.getByRole('button', { name: 'Save' }).click();
    await page.locator('.react-flow__node', { hasText: 'Waypoint To Delete' }).click();
    await page.getByTestId('waypoint-dialog').getByRole('button', { name: 'Delete' }).click();
    // Gone from the map (the Undo toast still names it).
    await expect(page.locator('.react-flow__node', { hasText: 'Waypoint To Delete' })).toHaveCount(0);
  });
});

test('the app opens on the first tour; stepping increments the stop counter', async ({ page }) => {
  await page.goto('/');
  // The root's first tour is selected on load, with no stop open; clicking
  // the glowing stop 1 opens it (Dec 10).
  await expect(page.getByTestId('tour-header')).toContainText('New Developer Orientation');
  await expect(page.getByText(/Stop 1 of/)).toHaveCount(0);
  await page.locator('[data-start-stop="true"]').click();
  await expect(page.getByText(/Stop 1 of/)).toBeVisible();
  await page.getByTestId('dialog-next').click();
  await expect(page.getByText(/Stop 2 of/)).toBeVisible();
});

test('each graph node shows its type icon beside the type name', async ({ page }) => {
  await page.goto('/');
  const nodes = page.locator('.react-flow__node');
  await expect(nodes.first()).toBeVisible();
  const count = Math.min(await nodes.count(), 5);
  for (let i = 0; i < count; i++) {
    const node = nodes.nth(i);
    const icon = node.locator('svg[data-waypoint-icon]');
    await expect(icon).toHaveCount(1);
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    // The icon matches the type name the node shows as text.
    const type = await icon.getAttribute('data-waypoint-icon');
    await expect(node.getByText(type!, { exact: true })).toBeVisible();
  }
});

test.describe('the Tours menu', () => {
  const rand = () => Math.random().toString(36).slice(2, 8);
  const made: { waypoints: string[]; tours: string[] } = { waypoints: [], tours: [] };

  test.afterEach(async ({ request }) => {
    for (const id of made.tours.splice(0)) await request.delete(`/api/tours/${id}`);
    for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
  });

  /** Waypoints in a column of their own, well below everything (tests run in parallel). */
  async function addWaypoints(request: import('@playwright/test').APIRequestContext, labels: string[]) {
    const { waypoints } = (await (await request.get('/api/data')).json()) as { waypoints: { position: { x: number; y: number } }[] };
    const x = waypoints.length === 0 ? 100 : Math.min(...waypoints.map(w => w.position.x));
    const y = waypoints.length === 0 ? 100 : Math.max(...waypoints.map(w => w.position.y)) + 1500;
    const ids: string[] = [];
    for (const [i, label] of labels.entries()) {
      const id = `w-menu-${Date.now()}-${rand()}`;
      const res = await request.post('/api/waypoints', {
        data: { id, label, type: 'Feature', description: `About ${label}.`, position: { x: x + i * 260, y } },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
      made.waypoints.push(id);
      ids.push(id);
    }
    return ids;
  }

  async function addTour(request: import('@playwright/test').APIRequestContext, stops: { waypointId: string; narrative?: string }[]) {
    const id = `t-menu-${Date.now()}-${rand()}`;
    const name = `Menu Tour ${id.slice(-6)}`;
    const res = await request.post('/api/tours', { data: { id, name, description: '', stops } });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.tours.push(id);
    return { id, name };
  }

  const node = (page: import('@playwright/test').Page, label: string) => page.locator('.react-flow__node', { hasText: label }).first();

  /** Click a waypoint (the whole diagram is in view): its card opens. */
  async function open(page: import('@playwright/test').Page, label: string) {
    await mapSettled(page);
    await node(page, label).click();
    const dialog = page.getByTestId('waypoint-dialog');
    await expect(dialog.getByRole('heading', { name: label })).toBeVisible();
    return dialog;
  }

  test('the Tours icon sits under New waypoint; its menu lists this diagram\'s tours and selects one; Escape and a click away close it', async ({ page, request }) => {
    const ids = await addWaypoints(request, [`Menu Stop A ${rand()}`, `Menu Stop B ${rand()}`]);
    const tour = await addTour(request, [{ waypointId: ids[0] }, { waypointId: ids[1] }]);

    await page.goto('/');
    const icon = page.getByTestId('tour-menu');
    await expect(icon).toHaveAttribute('title', 'Tours');
    // Under New waypoint, above React Flow's controls, at the same left edge.
    const createBox = (await page.getByTestId('create-waypoint').boundingBox())!;
    const iconBox = (await icon.boundingBox())!;
    const aaBox = (await page.locator('.react-flow__controls').boundingBox())!;
    expect(createBox.y + createBox.height).toBeLessThanOrEqual(iconBox.y);
    expect(iconBox.y + iconBox.height).toBeLessThanOrEqual(aaBox.y);
    expect(Math.abs(iconBox.x - createBox.x)).toBeLessThan(8);
    expect(Math.abs(iconBox.x - aaBox.x)).toBeLessThan(8);

    // The app opens on the root's first tour. The menu lists the tours after
    // None, with the active one checked; ours among them.
    await expect(page.getByTestId('tour-header')).toContainText('New Developer Orientation');
    await icon.click();
    const menu = page.getByTestId('tour-menu-popover');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveRole('menu');
    const items = menu.getByTestId('tour-menu-item');
    await expect(items.first()).toHaveText('None (show this diagram)');
    await expect(items.first()).toHaveAttribute('aria-checked', 'false');
    await expect(menu.locator('[data-tour-id="t01"]')).toHaveAttribute('aria-checked', 'true');
    const listed = (await items.allTextContents()).slice(1);
    expect(listed).toContain(tour.name);
    await expect(menu.getByTestId('tour-menu-delete')).toBeVisible();
    await expect(menu.getByTestId('tour-menu-new')).toBeVisible();

    // Selecting one: the menu closes, the tour is on with no stop open and stop 1 glowing.
    await menu.locator(`[data-tour-id="${tour.id}"]`).click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tour.name);
    await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
    await expect(page.locator('[data-start-stop="true"]')).toBeVisible();

    // The active one is checked; Delete tour is offered; Escape closes the menu and never the tour.
    await icon.click();
    await expect(menu.locator(`[data-tour-id="${tour.id}"]`)).toHaveAttribute('aria-checked', 'true');
    await expect(items.first()).toHaveAttribute('aria-checked', 'false');
    await expect(menu.getByTestId('tour-menu-delete')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tour.name);

    // A click on the canvas closes it too.
    await icon.click();
    await expect(menu).toBeVisible();
    const pane = (await page.locator('.react-flow__pane').boundingBox())!;
    await page.mouse.click(pane.x + pane.width / 2, pane.y + 40);
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tour.name);

    // None ends the tour.
    await icon.click();
    await items.first().click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('stop-badge')).toHaveCount(0);
    await icon.click();
    await expect(items.first()).toHaveAttribute('aria-checked', 'true');
    await expect(menu.getByTestId('tour-menu-delete')).toHaveCount(0);
  });

  test('New tour with a name creates and selects an empty tour; Add to tour numbers stops in the clicked order; Remove from tour drops one', async ({ page, request }) => {
    const suffix = rand();
    const [idA, idB] = await addWaypoints(request, [`Menu First ${suffix}`, `Menu Second ${suffix}`]);
    const labelA = `Menu First ${suffix}`;
    const labelB = `Menu Second ${suffix}`;
    const tourName = `Menu Made Tour ${suffix}`;

    await page.goto('/');
    const icon = page.getByTestId('tour-menu');
    const menu = page.getByTestId('tour-menu-popover');
    await icon.click();
    await menu.getByTestId('tour-menu-new').click();
    const nameBox = menu.getByTestId('tour-menu-name');
    await expect(nameBox).toBeFocused();
    // Escape in the name box cancels the name only; the menu stays.
    await page.keyboard.press('Escape');
    await expect(nameBox).toHaveCount(0);
    await expect(menu).toBeVisible();
    await expect(menu.getByTestId('tour-menu-new')).toBeVisible();
    // A blank name cancels too.
    await menu.getByTestId('tour-menu-new').click();
    await page.keyboard.press('Enter');
    await expect(menu.getByTestId('tour-menu-name')).toHaveCount(0);
    await expect(menu).toBeVisible();

    await menu.getByTestId('tour-menu-new').click();
    await menu.getByTestId('tour-menu-name').fill(tourName);
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tourName);
    await expect(page.getByTestId('stop-badge')).toHaveCount(0);
    let tourId = '';
    await expect.poll(async () => {
      const { tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string; name: string; diagramId?: string; stops: unknown[] }[] };
      const t = tours.find(x => x.name === tourName);
      if (t) {
        tourId = t.id;
        made.tours.push(t.id);
      }
      return t && { diagram: t.diagramId ?? 'd-map', stops: t.stops.length };
    }).toEqual({ diagram: 'd-map', stops: 0 });
    expect(tourId).not.toBe('');

    // Add B first, then A: stops in the order clicked.
    let dialog = await open(page, labelB);
    await expect(dialog.getByTestId('remove-from-tour')).toHaveCount(0);
    await dialog.getByTestId('add-to-tour').click();
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 1');
    await expect(dialog.getByTestId('add-to-tour')).toHaveCount(0);
    await expect(dialog.getByTestId('remove-from-tour')).toBeVisible();
    await expect(node(page, labelB).getByTestId('stop-badge')).toHaveText('1');
    await expect(page.locator('[data-start-stop]')).toHaveCount(0);

    dialog = await open(page, labelA);
    await dialog.getByTestId('add-to-tour').click();
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 2');
    await expect(node(page, labelA).getByTestId('stop-badge')).toHaveText('2');
    await expect(node(page, labelB).getByTestId('stop-badge')).toHaveText('1');
    await expect(dialog.getByTestId('dialog-prev')).toHaveAttribute('title', labelB);
    await expect.poll(async () => {
      const { tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string; stops: { waypointId: string }[] }[] };
      return tours.find(t => t.id === tourId)?.stops.map(s => s.waypointId);
    }).toEqual([idB, idA]);

    // Remove B (no narrative, so no question): the tour stays, A is stop 1,
    // the card stays open on B, now not a stop, with Add to tour back.
    await dialog.getByTestId('dialog-prev').click();
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
    await expect(dialog.getByRole('heading', { name: labelB })).toBeVisible();
    await dialog.getByTestId('remove-from-tour').click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(dialog.getByRole('heading', { name: labelB })).toBeVisible();
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveCount(0);
    await expect(dialog.getByTestId('add-to-tour')).toBeVisible();
    await expect(node(page, labelA).getByTestId('stop-badge')).toHaveText('1');
    await expect(node(page, labelB).getByTestId('stop-badge')).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tourName);
    await expect.poll(async () => {
      const { tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string; stops: { waypointId: string }[] }[] };
      return tours.find(t => t.id === tourId)?.stops.map(s => s.waypointId);
    }).toEqual([idA]);
  });

  test('Remove from tour asks when the stop has a narrative; Delete tour asks first, Keep tour keeps it, Delete deletes it', async ({ page, request }) => {
    const suffix = rand();
    const ids = await addWaypoints(request, [`Menu Told A ${suffix}`, `Menu Told B ${suffix}`]);
    const tour = await addTour(request, [
      { waypointId: ids[0], narrative: 'First words' },
      { waypointId: ids[1], narrative: 'Second words' },
    ]);

    await page.goto('/');
    const icon = page.getByTestId('tour-menu');
    const menu = page.getByTestId('tour-menu-popover');
    await icon.click();
    await menu.locator(`[data-tour-id="${tour.id}"]`).click();
    await expect(page.getByTestId('tour-header')).toContainText(tour.name);

    // A narrated stop: Remove asks; Keep keeps it; Remove removes it.
    const dialog = await open(page, `Menu Told A ${suffix}`);
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
    await dialog.getByTestId('remove-from-tour').click();
    const removeQuestion = page.getByTestId('remove-stop-question');
    await expect(removeQuestion).toHaveText(/Remove this stop and its narrative\?/);
    await removeQuestion.getByRole('button', { name: 'Keep' }).click();
    await expect(removeQuestion).toHaveCount(0);
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
    await dialog.getByTestId('remove-from-tour').click();
    await removeQuestion.getByRole('button', { name: 'Remove' }).click();
    await expect(removeQuestion).toHaveCount(0);
    await expect(dialog.getByTestId('dialog-stop-count')).toHaveCount(0);
    await expect(page.getByTestId('stop-badge')).toHaveCount(1);
    await expect.poll(async () => {
      const { tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string; stops: { waypointId: string; narrative?: string }[] }[] };
      return tours.find(t => t.id === tour.id)?.stops;
    }).toEqual([{ waypointId: ids[1], narrative: 'Second words' }]);

    // Delete tour: the editor's question, Keep tour first.
    await icon.click();
    await menu.getByTestId('tour-menu-delete').click();
    await expect(menu).toHaveCount(0);
    const question = page.getByTestId('tour-delete-question');
    await expect(question).toHaveRole('alertdialog');
    await expect(question).toContainText(`Delete the tour “${tour.name}” and its 1 stop narrative? This can't be undone.`);
    await question.getByRole('button', { name: 'Keep tour' }).click();
    await expect(question).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tour.name);
    let { tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string }[] };
    expect(tours.some(t => t.id === tour.id)).toBe(true);

    await icon.click();
    await menu.getByTestId('tour-menu-delete').click();
    await question.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(question).toHaveCount(0);
    await expect(page.getByTestId('stop-badge')).toHaveCount(0);
    await expect.poll(async () => {
      ({ tours } = (await (await request.get('/api/data')).json()) as { tours: { id: string }[] });
      return tours.some(t => t.id === tour.id);
    }).toBe(false);
    await icon.click();
    await expect(menu.locator(`[data-tour-id="${tour.id}"]`)).toHaveCount(0);
    await expect(menu.getByTestId('tour-menu-delete')).toHaveCount(0);
  });
});

test('the app opens on the first tour of the diagram it lands on, else none', () => {
  const tours = [
    { id: 't-a', diagramId: 'd-map' },
    { id: 't-b', diagramId: 'd-child' },
    { id: 't-c' },
  ];
  expect(pickOpeningTourId(tours, 'd-map')).toBe('t-a');
  expect(pickOpeningTourId(tours, 'd-child')).toBe('t-b');
  expect(pickOpeningTourId([{ id: 't-c' }], 'd-map')).toBe('t-c');
  expect(pickOpeningTourId(tours, 'd-other')).toBeNull();
});

test.describe('zooming out on a large map', () => {
  const made: string[] = [];
  test.afterEach(async ({ request }) => {
    for (const id of made) await request.delete(`/api/waypoints/${id}`);
    made.length = 0;
  });

  test('the fit view control shows waypoints 6,000 units apart (below React Flow\'s default 0.5 zoom)', async ({ page, request }) => {
    const rand = () => Math.random().toString(36).slice(2, 8);
    const labels = [`Zoom Far West ${rand()}`, `Zoom Far East ${rand()}`];
    const spots = [{ x: -3000, y: -2000 }, { x: 3000, y: 2000 }];
    for (let i = 0; i < 2; i++) {
      const id = `w-${Date.now()}-${rand()}`;
      const res = await request.post('/api/waypoints', {
        data: { id, label: labels[i], type: 'Feature', description: 'Far away.', notes: null, filePath: null, position: spots[i] },
      });
      expect(res.ok()).toBeTruthy();
      made.push(id);
    }

    await page.goto('/');
    // In dev mode the Next.js indicator ("N", bottom left) sits over this
    // control, so send the click to it directly.
    await page.locator('.react-flow__controls-fitview').dispatchEvent('click');
    const pane = (await page.locator('.react-flow__pane').boundingBox())!;
    for (const label of labels) {
      const node = page.locator('.react-flow__node', { hasText: label });
      await expect.poll(async () => {
        const b = await node.boundingBox();
        return !!b && b.x >= pane.x && b.y >= pane.y && b.x + b.width <= pane.x + pane.width && b.y + b.height <= pane.y + pane.height;
      }, { timeout: 5000 }).toBe(true);
    }
  });
});
