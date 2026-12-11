import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { diagramIdFromSearch, diagramPathTo, diagramSearch } from '../app/lib/project';
import { keepPositions } from './keep-positions';

// Diagram navigation (diagram-navigation, Dec 10): a site is a tree of
// diagrams and the app shows one at a time. A door (a waypoint whose
// opensDiagramId names a child diagram) is told by what a double-click does:
// it descends (minimal-map Part A, Dec 10; a double-click on any other
// waypoint does nothing). Its corner marker and its card's door row ("Opens:
// <name>" with Open) both went later on Dec 10 (feature-diagrams feedback), so
// the card of a door is a plain waypoint's card; a breadcrumb row above the map names the path,
// each ancestor a link that goes back, landing with the door selected and its
// card closed (the ↑ Up control went Dec 10). The URL carries the diagram as ?d=<id>, pushed
// on every move, so Back goes up and a deep link or reload lands on the
// diagram; an unknown id falls back to the root.
//
// Doors and tours per diagram (doors-and-tours-per-diagram, Dec 10): the
// waypoint form's "Opens a diagram" makes a door, to an existing diagram or a
// new one named after the waypoint; the breadcrumb's current diagram renames
// in place and has a menu with Delete diagram (refused while it holds
// anything); the Tour: selector lists the current diagram's tours only and a
// tour never changes diagram. (Continue in <diagram>, from a door that is a
// stop, went with the door row on Dec 10.)

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);
const made: { waypoints: string[]; diagrams: string[]; tours: string[]; edges: string[] } = {
  waypoints: [],
  diagrams: [],
  tours: [],
  edges: [],
};

test.afterEach(async ({ request }) => {
  for (const id of made.tours.splice(0)) await request.delete(`/api/tours/${id}`);
  for (const id of made.edges.splice(0)) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
  for (const id of made.diagrams.splice(0)) await request.delete(`/api/diagrams/${id}`);
  // The rename test renames the root; make sure it reads "Map" again.
  await request.put('/api/diagrams/d-map', { data: { name: 'Map' } });
});

type Data = {
  diagrams: { id: string; name: string }[];
  waypoints: { id: string; label: string; diagramId?: string; opensDiagramId?: string | null }[];
  tours: { id: string; name: string; diagramId?: string }[];
};
const data = async (request: APIRequestContext) => (await (await request.get('/api/data')).json()) as Data;

/** A child diagram, a door to it on the root, and (unless `empty`) one waypoint inside it. */
async function makeChild(request: APIRequestContext, { empty = false } = {}) {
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
  if (!empty) {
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
  }

  return { diagramId, diagramName, doorId, doorLabel, insideId, insideLabel };
}

/** A tour on a diagram, with the given stops. */
async function makeTour(request: APIRequestContext, diagramId: string, stops: { waypointId: string; narrative?: string }[]) {
  const id = `t-nav-${Date.now()}-${rand()}`;
  const name = `Diagram Tour ${id.slice(-6)}`;
  const res = await request.post('/api/tours', { data: { id, name, description: '', diagramId, stops } });
  expect(res.ok(), await res.text()).toBeTruthy();
  made.tours.push(id);
  return { id, name };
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

test('a door has no marker and its card no door row (Dec 10); a double-click descends; the breadcrumb names both; the ancestor link returns with the door selected', async ({ page, request }) => {
  const { diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // The root: the door (no badge since Dec 10, feature-diagrams: a door is
  // told by what a double-click does), nothing from the child; the breadcrumb shows the root alone, no ancestor link and no Up control.
  const door = node(page, doorLabel);
  await expect(door).toBeVisible();
  await expect(door.getByTestId('door-marker')).toHaveCount(0);
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(page.getByTestId('breadcrumb-item')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-up')).toHaveCount(0);
  expect(diagramInUrl(page)).toBeNull();

  // Its card is a plain waypoint's: no door row (gone Dec 10, feature-diagrams
  // third round); the way down is a double-click on the door.
  const dialog = await open(page, doorLabel);
  await expect(dialog.getByTestId('dialog-door-row')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await doubleClick(page, doorLabel);

  // The child: its waypoint, not the door; both names in the breadcrumb, the
  // current one last and bold; the URL names it; no card is open.
  await expect(node(page, insideLabel)).toBeVisible();
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), without its marker.
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  const breadcrumb = page.getByTestId('breadcrumb');
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveText(['Map']);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveCSS('font-weight', '700');
  await expect.poll(() => diagramInUrl(page)).not.toBeNull();
  // The ancestor is a link; the current diagram is not.
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveAttribute('title', 'Go to Map');
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveAttribute('aria-current', 'page');
  expect(await breadcrumb.getByTestId('breadcrumb-current').evaluate(el => el.tagName)).toBe('SPAN');
  await expect(page.getByTestId('breadcrumb-up')).toHaveCount(0);

  // A waypoint that isn't a door: the same card, no door row, and no marker.
  const inside = await open(page, insideLabel);
  await expect(inside.getByTestId('dialog-door-row')).toHaveCount(0);
  await expect(node(page, insideLabel).getByTestId('door-marker')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);

  // The ancestor's link: back on the root with the door selected and its card closed.
  await breadcrumb.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  expect(diagramInUrl(page)).toBeNull();
  await expect(page.getByTestId('breadcrumb-item')).toHaveCount(0);
});

/** Double-click like a person (as tests/basic.spec.ts does): Playwright's own
 *  dblclick() sends the second click at once, and selecting a node makes React
 *  Flow hide it for one frame while it re-measures, so that click would miss. */
async function doubleClick(page: Page, label: string) {
  await mapSettled(page);
  const box = (await node(page, label).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  await page.mouse.click(x, y, { clickCount: 2 });
}

test('double-click on a door descends; on any other waypoint it does nothing', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(node(page, doorLabel)).toBeVisible();

  // Down through the door, as the card's Open does: the child, the
  // breadcrumb's two names, the URL; and no card opened on the way (the
  // single click's pause was cancelled by the second click).
  await doubleClick(page, doorLabel);
  await expect(node(page, insideLabel)).toBeVisible();
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), without its marker.
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb').getByTestId('breadcrumb-item')).toHaveText(['Map']);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByPlaceholder('Short descriptive title')).toHaveCount(0);

  // A waypoint that isn't a door: no descent, no edit form, no card.
  await doubleClick(page, insideLabel);
  await page.waitForTimeout(400);
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await expect(page.getByPlaceholder('Short descriptive title')).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  expect(diagramInUrl(page)).toBe(diagramId);

  // Back up by the breadcrumb: the door is selected, as after Open.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  expect(diagramInUrl(page)).toBeNull();
});

test('?d= deep-links to a diagram; the breadcrumb is computed from the door; the browser\'s Back goes up', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideLabel } = await makeChild(request);

  // A deep link lands on the child, with the path worked out from the door.
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), without its marker.
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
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

  // Descend by a double-click on the door, then Back goes up.
  await page.goForward();
  await expect(node(page, doorLabel)).toBeVisible();
  await doubleClick(page, doorLabel);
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
  // "Opens a diagram" offers None, every other diagram (not this one) and New diagram…; None is the default.
  await expect(form.getByTestId('opens-diagram-value')).toHaveText('None');
  await form.getByTestId('opens-diagram-select').click();
  const listbox = form.getByRole('listbox');
  const options = listbox.getByRole('option');
  await expect(options.first()).toHaveText('None');
  await expect(options.last()).toHaveText('New diagram…');
  await expect(listbox.getByRole('option', { name: diagramName })).toHaveCount(0);
  await expect(listbox.getByRole('option', { name: 'Map', exact: true })).toHaveCount(1);
  await listbox.getByRole('option', { name: 'None' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(node(page, label)).toBeVisible();
  await expect.poll(async () => {
    const { waypoints } = await data(request);
    const w = waypoints.find(x => x.label === label);
    if (w && !made.waypoints.includes(w.id)) made.waypoints.push(w.id);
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
  const { waypoints } = await data(request);
  const rootLabel = waypoints.find(w => (w.diagramId ?? 'd-map') === 'd-map')?.label;
  if (rootLabel) expect(text).not.toContain(`### ${rootLabel}`);
});

test('the form makes a door and a new diagram named after it; a double-click opens it', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  const label = `Door form ${rand()}`;
  await page.getByTestId('canvas-add-waypoint').click();
  const form = page.locator('.fixed.inset-0.z-50');
  await form.getByPlaceholder('Short descriptive title').fill(label);
  await form.locator('select').selectOption('Operation');
  await form.getByTestId('opens-diagram-select').click();
  await form.getByRole('listbox').getByRole('option', { name: 'New diagram…' }).click();
  // The new diagram's name follows the title until edited.
  const nameBox = form.getByTestId('new-diagram-name');
  await expect(nameBox).toHaveValue(label);
  await expect(form.getByTestId('opens-diagram-value')).toHaveText('New diagram…');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toHaveCount(0);

  // The door appears, unbadged (a door is told by what a double-click does),
  // and the server has the diagram and the door into it.
  await expect(node(page, label)).toBeVisible();
  await expect(node(page, label).getByTestId('door-marker')).toHaveCount(0);
  const ids = { diagram: '', waypoint: '' };
  await expect.poll(async () => {
    const { diagrams, waypoints } = await data(request);
    const d = diagrams.find(x => x.name === label);
    const w = waypoints.find(x => x.label === label);
    if (w && !made.waypoints.includes(w.id)) made.waypoints.push(w.id);
    if (d && !made.diagrams.includes(d.id)) made.diagrams.push(d.id);
    ids.diagram = d?.id ?? '';
    ids.waypoint = w?.id ?? '';
    return !!d && w?.opensDiagramId === d.id;
  }).toBe(true);

  // The card has no door row (gone Dec 10, feature-diagrams third round); a
  // double-click on the new door is the way down.
  const dialog = await open(page, label);
  await expect(dialog.getByTestId('dialog-door-row')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await doubleClick(page, label);

  // It lands on the empty new diagram, named after the waypoint.
  await expect(page.getByText('Nothing on this diagram yet.')).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(label);
  await expect.poll(() => diagramInUrl(page)).toBe(ids.diagram);

  // Up by the breadcrumb, then edit the door from its card (a double-click
  // would descend): "Opens a diagram" shows the diagram; None clears the door, the diagram stays.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, label)).toBeVisible();
  const doorCard = await open(page, label);
  await doorCard.getByTestId('section-more').click();
  await doorCard.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(form.getByPlaceholder('Short descriptive title')).toHaveValue(label);
  await expect(form.getByTestId('opens-diagram-value')).toHaveText(label);
  await form.getByTestId('opens-diagram-select').click();
  await form.getByRole('listbox').getByRole('option', { name: 'None' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(node(page, label).getByTestId('door-marker')).toHaveCount(0);
  await expect.poll(async () => {
    const { diagrams, waypoints } = await data(request);
    return { diagram: diagrams.some(d => d.id === ids.diagram), opens: waypoints.find(w => w.id === ids.waypoint)?.opensDiagramId ?? null };
  }).toEqual({ diagram: true, opens: null });
});

test('the breadcrumb renames the current diagram in place (Enter saves, Escape cancels), the root too', async ({ page, request }) => {
  const { diagramId, diagramName, insideLabel } = await makeChild(request);
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();

  // A click on the name opens the text box with the name; Escape cancels.
  await page.getByTestId('breadcrumb-current').click();
  const input = page.getByTestId('diagram-name-input');
  await expect(input).toHaveValue(diagramName);
  await input.fill('Not this');
  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);

  // The menu's Rename diagram, then Enter saves.
  await page.getByTestId('diagram-menu-button').click();
  await page.getByTestId('diagram-rename').click();
  const renamed = `Renamed ${rand()}`;
  await page.getByTestId('diagram-name-input').fill(renamed);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('diagram-name-input')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(renamed);
  await expect.poll(async () => (await data(request)).diagrams.find(d => d.id === diagramId)?.name).toBe(renamed);

  // The root too (so "Map" can become "Overview"), with the Save button.
  await page.getByTestId('breadcrumb-item').click();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await page.getByTestId('breadcrumb-current').click();
  await page.getByTestId('diagram-name-input').fill('Overview');
  await page.getByTestId('diagram-rename-save').click();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Overview');
  await expect.poll(async () => (await data(request)).diagrams.find(d => d.id === 'd-map')?.name).toBe('Overview');
  // And back (the afterEach does this too).
  await page.getByTestId('breadcrumb-current').click();
  await page.getByTestId('diagram-name-input').fill('Map');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect.poll(async () => (await data(request)).diagrams.find(d => d.id === 'd-map')?.name).toBe('Map');
});

test('Delete diagram is refused while the diagram holds anything, and once empty lands on the parent with the door selected', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideId, insideLabel } = await makeChild(request);
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();

  // With a waypoint on it: the server's reason in the red banner, nothing changes.
  await page.getByTestId('diagram-menu-button').click();
  await page.getByTestId('diagram-delete').click();
  await expect(page.getByText(/still holds 1 waypoint/)).toBeVisible();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  expect((await data(request)).diagrams.some(d => d.id === diagramId)).toBe(true);

  // Empty it (through the API, then reload where we were), and delete it.
  expect((await request.delete(`/api/waypoints/${insideId}`)).ok()).toBeTruthy();
  made.waypoints.splice(made.waypoints.indexOf(insideId), 1);
  await page.reload();
  await expect(page.getByText('Nothing on this diagram yet.')).toBeVisible();
  await page.getByTestId('diagram-menu-button').click();
  await page.getByTestId('diagram-delete').click();

  // On the root, with the door that opened it selected and no longer a door.
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBeNull();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect.poll(async () => {
    const { diagrams, waypoints } = await data(request);
    return { gone: !diagrams.some(d => d.id === diagramId), opens: waypoints.find(w => w.label === doorLabel)?.opensDiagramId ?? null };
  }).toEqual({ gone: true, opens: null });
  // (The root's refusal is the server's, covered by tests/diagrams-api.spec.ts;
  // with the child gone this may be a one-diagram site again, with no breadcrumb row.)
});

test('the Tour: selector lists the current diagram\'s tours only; a tour never changes diagram; leaving the diagram ends it', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideId, insideLabel } = await makeChild(request);
  const childTour = await makeTour(request, diagramId, [{ waypointId: insideId }]);
  const plural = (n: number) => `${n} tour${n === 1 ? '' : 's'} on other diagrams`;
  // What the selector lists, and what the site holds, read together (other
  // suites add and delete tours meanwhile, so this is compared under a poll).
  const select = page.locator('#tour-select');
  const listed = async () => (await select.locator('option[value]:not([value=""])').allTextContents()).sort();
  const expected = async (diagram: string) => {
    const { tours } = await data(request);
    const here = tours.filter(t => (t.diagramId ?? 'd-map') === diagram);
    return { names: here.map(t => t.name).sort(), elsewhere: plural(tours.length - here.length) };
  };

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  // On the root: its tours, not the child's; the rest counted in a greyed line.
  await expect(select.locator('option').first()).toHaveText('None (show this diagram)');
  await expect(select.locator(`option[value="${childTour.id}"]`)).toHaveCount(0);
  const elsewhere = select.getByTestId('tours-elsewhere');
  await expect(elsewhere).toBeDisabled();
  await expect.poll(async () => ({ names: await listed(), elsewhere: await elsewhere.textContent() })).toEqual(await expected('d-map'));

  // On the child (down by a double-click on the door): its one tour, and the rest counted.
  await doubleClick(page, doorLabel);
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(select.locator('option[value]:not([value=""])')).toHaveText([childTour.name]);
  await expect.poll(async () => ({ names: await listed(), elsewhere: await elsewhere.textContent() })).toEqual(await expected(diagramId));

  // Selecting it stays on the child.
  await select.selectOption({ label: childTour.name });
  await expect(page.getByTestId('tour-header')).toContainText(childTour.name);
  await expect(node(page, insideLabel)).toBeVisible();
  expect(diagramInUrl(page)).toBe(diagramId);
  await expect(node(page, insideLabel).locator('[data-tour-stop]')).toHaveAttribute('data-tour-stop', '1');

  // The markdown view and the export title the tour with its diagram's name.
  await page.getByRole('button', { name: 'Markdown View' }).click();
  await expect(page.locator('[data-start-here="map"] h1')).toHaveText(`${diagramName}: ${childTour.name}`);
  await page.getByRole('button', { name: 'Graph View' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export tour ↓' }).click()]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text.split('\n')[0]).toBe(`# ${diagramName}: ${childTour.name}`);

  // + New Tour here: the stop picker offers only this diagram's waypoints,
  // the door that opens it first (Dec 11, frame-box-as-stop).
  await page.getByRole('button', { name: '+ New Tour' }).click();
  const editor = page.locator('.fixed.inset-0.z-50');
  await expect(editor.locator('select option')).toHaveText(['Add a waypoint…', `${doorLabel} (opens this diagram)`, insideLabel]);
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor).toHaveCount(0);

  // Going up (the breadcrumb's ancestor link) ends the tour; the root's selector is back to None.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(select).toHaveValue('');
  await expect(page.getByTestId('stop-badge')).toHaveCount(0);
  await expect(select.locator(`option[value="${childTour.id}"]`)).toHaveCount(0);
});

test('the Tours menu lists only the current diagram\'s tours, and selecting one stays on the diagram', async ({ page, request }) => {
  const { diagramId, doorLabel, insideId, insideLabel } = await makeChild(request);
  const childTour = await makeTour(request, diagramId, [{ waypointId: insideId }]);
  const icon = page.getByTestId('tour-menu');
  const menu = page.getByTestId('tour-menu-popover');
  const items = menu.getByTestId('tour-menu-item');

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  // On the root: its tours, not the child's: the same list as the header's
  // selector (one state, read at one moment, so other suites' tours can't
  // make this flaky).
  await icon.click();
  await expect(menu).toBeVisible();
  await expect(menu.locator(`[data-tour-id="${childTour.id}"]`)).toHaveCount(0);
  expect((await items.allTextContents()).slice(1)).toEqual(
    await page.locator('#tour-select option[value]:not([value=""]):not([disabled])').allTextContents(),
  );
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // On the child: its one tour; selecting it stays on the child, with its stop numbered.
  await doubleClick(page, doorLabel);
  await expect(node(page, insideLabel)).toBeVisible();
  await icon.click();
  await expect(items).toHaveText(['None (show this diagram)', childTour.name]);
  await menu.locator(`[data-tour-id="${childTour.id}"]`).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('tour-header')).toContainText(childTour.name);
  expect(diagramInUrl(page)).toBe(diagramId);
  await expect(node(page, insideLabel).getByTestId('stop-badge')).toHaveText('1');
});

// The "Continue in <diagram>" test went with the card's door row (Dec 10, feature-diagrams third round: "get rid of the second row that begins with--Opens:").

// The frame box and the stubs (feature-diagrams, Dec 10; ADR 009 rules 2 and
// 3). The door that opens a diagram is drawn in it as its frame, the same
// waypoint, centred above the diagram's waypoints, with its links to them; a
// double-click on it goes up. A link with one end on another diagram is drawn
// to a stub naming that waypoint and its diagram; a double-click on the stub
// travels there with the waypoint selected. Neither is in Export full map,
// and a drag on the frame saves nothing. Since Dec 11 (frame-box-as-stop) the
// door is a member of the diagram it opens: the stop picker lists it first,
// its card offers Add to tour (it goes in as stop 1), and its links to the
// diagram's waypoints can be reattached and reversed.

/**
 * A child diagram with a door on the root and two waypoints inside; a root
 * waypoint that is not the door; a link from one inside waypoint to the door
 * and one from the other to the root waypoint. The server refuses a new link
 * across diagrams, so the links are made while everything is on the root and
 * the two waypoints are then moved to the child (the stranded-link rule).
 */
async function makeFramedChild(request: APIRequestContext) {
  const child = await makeChild(request, { empty: true });
  const suffix = `${Date.now()}-${rand()}`;
  const row = -5000 - made.waypoints.length * 300;
  const post = async (data: Record<string, unknown>) => {
    const res = await request.post('/api/waypoints', { data });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.waypoints.push(data.id as string);
  };
  const firstId = `w-nav-first-${suffix}`;
  const firstLabel = `First ${suffix.slice(-6)}`;
  const secondId = `w-nav-second-${suffix}`;
  const secondLabel = `Second ${suffix.slice(-6)}`;
  const rootsideId = `w-nav-rootside-${suffix}`;
  const rootsideLabel = `Rootside ${suffix.slice(-6)}`;
  await post({ id: firstId, label: firstLabel, type: 'User Need', description: 'Inside.', position: { x: 100, y: 100 } });
  await post({ id: secondId, label: secondLabel, type: 'User Need', description: 'Inside too.', position: { x: 400, y: 100 } });
  await post({ id: rootsideId, label: rootsideLabel, type: 'Operation', description: 'On the root, not a door.', position: { x: row, y: -3900 } });

  const link = async (id: string, source: string, target: string, label: string) => {
    const res = await request.post('/api/edges', { data: { id, source, target, label } });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.edges.push(id);
  };
  const toDoorId = `e-nav-door-${suffix}`;
  const crossId = `e-nav-cross-${suffix}`;
  await link(toDoorId, firstId, child.doorId, 'reached through');
  await link(crossId, secondId, rootsideId, 'crosses over');

  for (const id of [firstId, secondId]) {
    const moved = await request.put(`/api/waypoints/${id}`, { data: { diagramId: child.diagramId } });
    expect(moved.ok(), await moved.text()).toBeTruthy();
  }
  return { ...child, firstId, firstLabel, secondId, secondLabel, rootsideId, rootsideLabel, toDoorId, crossId };
}

test('the child shows its door as the frame box with the link to it, and a link that leaves it as a stub; double-clicks go up and across; the picker lists the door first, the stub not at all; neither is in the export; a drag on the frame saves nothing', async ({ page, request }) => {
  const { diagramId, diagramName, doorId, doorLabel, firstLabel, secondLabel, rootsideLabel, toDoorId, crossId } =
    await makeFramedChild(request);

  // Every PUT to the door's waypoint while on the child: a drag on the frame must make none.
  const doorPuts: string[] = [];
  page.on('request', r => {
    if (r.method() === 'PUT' && r.url().includes(`/api/waypoints/${doorId}`)) doorPuts.push(r.postData() ?? '');
  });

  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, firstLabel)).toBeVisible();
  await expect(node(page, secondLabel)).toBeVisible();

  // The frame box: the door itself, once, with its type and label, no door
  // marker, above the diagram's waypoints; its link to the first waypoint is
  // drawn, label and all.
  const frame = page.getByTestId('frame-box');
  await expect(frame).toBeVisible();
  await expect(frame).toContainText(doorLabel);
  await expect(frame).toContainText('Feature');
  await expect(frame).toHaveAttribute('data-frame-box', 'true');
  await expect(frame.getByTestId('door-marker')).toHaveCount(0);
  await expect(page.locator('.react-flow__node', { hasText: doorLabel })).toHaveCount(1);
  const frameBox = (await frame.boundingBox())!;
  const firstBox = (await node(page, firstLabel).boundingBox())!;
  expect(frameBox.y + frameBox.height).toBeLessThan(firstBox.y);
  const toDoor = page.getByTestId(`rf__edge-${toDoorId}`);
  await expect(toDoor).toBeVisible();
  await expect(toDoor).toContainText('reached through');
  await expect(toDoor).not.toHaveClass(/ct-dimmed/);

  // The link that leaves the diagram ends on one stub naming the root
  // waypoint and the root diagram, below the diagram's waypoints; the link
  // is drawn dimmed with its label.
  const stub = page.getByTestId('external-stub');
  await expect(stub).toHaveCount(1);
  await expect(stub.getByTestId('external-stub-label')).toHaveText(rootsideLabel);
  await expect(stub.getByTestId('external-stub-diagram')).toHaveText('On Map');
  const stubBox = (await stub.boundingBox())!;
  expect(stubBox.y).toBeGreaterThan(firstBox.y + firstBox.height);
  const cross = page.getByTestId(`rf__edge-${crossId}`);
  await expect(cross).toBeVisible();
  await expect(cross).toHaveClass(/ct-dimmed/);
  await expect(cross).toContainText('crosses over');
  // The root waypoint itself is not on this diagram.
  await expect(page.locator('.react-flow__node:not([data-id^="stub-"])', { hasText: rootsideLabel })).toHaveCount(0);

  // The stop picker (+ New Tour) offers the door first, as the diagram's own
  // (Dec 11), then this diagram's two waypoints; never the stub's waypoint...
  await page.getByRole('button', { name: '+ New Tour' }).click();
  const editor = page.locator('.fixed.inset-0.z-50');
  await expect(editor.locator('select option')).toHaveText([
    'Add a waypoint…',
    `${doorLabel} (opens this diagram)`,
    firstLabel,
    secondLabel,
  ]);
  // ...and a stop row names the door as such.
  await editor.locator('select').selectOption(doorId);
  await expect(editor.getByTestId('tour-editor-stop')).toHaveCount(1);
  await expect(editor.getByTestId('tour-editor-door')).toContainText('(opens this diagram)');
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(editor).toHaveCount(0);
  // ...nor in Export full map.
  const exportButton = page.getByRole('button', { name: 'Export full map ↓' });
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text).toContain(firstLabel);
  expect(text).toContain(secondLabel);
  expect(text).not.toContain(doorLabel);
  expect(text).not.toContain(rootsideLabel);

  // A drag on the frame box moves nothing and saves nothing.
  await mapSettled(page);
  const before = (await frame.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 40, before.y + before.height / 2 + 40, { steps: 5 });
  await page.mouse.move(before.x + before.width / 2 + 80, before.y + before.height / 2 + 80, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const after = (await frame.boundingBox())!;
  expect(Math.round(after.x)).toBe(Math.round(before.x));
  expect(Math.round(after.y)).toBe(Math.round(before.y));
  expect(doorPuts).toEqual([]);

  // A click on the stub: a small card saying where the waypoint is, with Go; nothing editable.
  await mapSettled(page);
  await stub.click();
  const card = page.getByTestId('stub-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText(rootsideLabel);
  await expect(card).toContainText('On Map');
  await expect(card.getByTestId('stub-go')).toBeVisible();
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);

  // A double-click on the frame box goes up: the root, with the door (a door
  // again, still unbadged) and no frame box; the URL and breadcrumb follow.
  // Seen from the root, the second waypoint's link to the root waypoint
  // leaves the root, so it gets a stub naming the child; the first's link to
  // the door does not (it is the child's own, drawn there to the frame box).
  await doubleClick(page, doorLabel);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(page.getByTestId('frame-box')).toHaveCount(0);
  const rootStub = page.getByTestId('external-stub');
  await expect(rootStub).toHaveCount(1);
  await expect(rootStub.getByTestId('external-stub-label')).toHaveText(secondLabel);
  await expect(rootStub.getByTestId('external-stub-diagram')).toHaveText(`On ${diagramName}`);
  await expect(page.locator('.react-flow__node:not([data-id^="stub-"])', { hasText: firstLabel })).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBeNull();

  // Back down, then a double-click on the stub travels to the root with that
  // waypoint selected and no card open.
  await doubleClick(page, doorLabel);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await expect(page.getByTestId('external-stub')).toHaveCount(1);
  await doubleClick(page, rootsideLabel);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(node(page, rootsideLabel)).toBeVisible();
  await expect(page.locator('.react-flow__node.selected')).toContainText(rootsideLabel);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByTestId('external-stub').getByTestId('external-stub-label')).toHaveText([secondLabel]);
  await expect.poll(() => diagramInUrl(page)).toBeNull();
});

test('the frame box takes Add to tour and goes in as stop 1, with the bridge from it; Remove from tour clears it; a tour that opens with it glows it', async ({ page, request }) => {
  const { diagramId, doorId, doorLabel, firstId, firstLabel, secondLabel, toDoorId } = await makeFramedChild(request);
  const tour = await makeTour(request, diagramId, [{ waypointId: firstId }]);

  await page.goto(`/?d=${diagramId}`);
  await expect(page.getByTestId('frame-box')).toBeVisible();
  await page.getByTestId('tour-menu').click();
  await page.getByTestId('tour-menu-popover').locator(`[data-tour-id="${tour.id}"]`).click();
  await expect(page.getByTestId('tour-header')).toContainText(tour.name);
  await expect(node(page, firstLabel).getByTestId('stop-badge')).toHaveText('1');

  // The frame box is the diagram's own door (Dec 11): its card offers Add to
  // tour, and the door goes in first, as the open stop.
  await page.locator('.react-flow__controls-fitview').click();
  await mapSettled(page);
  await page.getByTestId('frame-box').click();
  const dialog = page.getByTestId('waypoint-dialog');
  await expect(dialog.getByRole('heading', { name: doorLabel })).toBeVisible();
  await expect(dialog.getByTestId('dialog-stop-count')).toHaveCount(0);
  const more = dialog.getByTestId('section-more');
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await expect(dialog.getByTestId('remove-from-tour')).toHaveCount(0);
  await dialog.getByTestId('add-to-tour').click();
  await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
  const frame = page.getByTestId('frame-box');
  await expect(frame.getByTestId('stop-badge')).toHaveText('1');
  await expect(frame).toHaveAttribute('data-current-stop', 'true');
  await expect(node(page, firstLabel).getByTestId('stop-badge')).toHaveText('2');
  await expect.poll(async () => (await data(request)).tours.find(t => t.id === tour.id) as unknown as { stops: { waypointId: string }[] })
    .toMatchObject({ stops: [{ waypointId: doorId }, { waypointId: firstId }] });
  // The link from stop 1 (the frame) to stop 2 is the amber bridge.
  await expect(page.getByTestId(`rf__edge-${toDoorId}`)).toHaveClass(/ct-bridge/);

  // Remove from tour on the frame: no badge on it, the inside stop is 1 again, Add to tour is back.
  await dialog.getByTestId('remove-from-tour').click();
  await expect(frame.getByTestId('stop-badge')).toHaveCount(0);
  await expect(node(page, firstLabel).getByTestId('stop-badge')).toHaveText('1');
  await expect(dialog.getByTestId('add-to-tour')).toBeVisible();

  // A waypoint of the diagram that is not a stop: Add to tour appends it.
  await mapSettled(page);
  await node(page, secondLabel).click();
  await expect(dialog.getByRole('heading', { name: secondLabel })).toBeVisible();
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await dialog.getByTestId('add-to-tour').click();
  await expect(dialog.getByTestId('dialog-stop-count')).toHaveText('Stop 2 of 2');
  await expect(node(page, secondLabel).getByTestId('stop-badge')).toHaveText('2');

  // A tour that opens with the door: selected, the frame is stop 1 and glows before it is opened.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const opening = await makeTour(request, diagramId, [{ waypointId: doorId }, { waypointId: firstId }]);
  await page.reload();
  await expect(page.getByTestId('frame-box')).toBeVisible();
  await page.getByTestId('tour-menu').click();
  await page.getByTestId('tour-menu-popover').locator(`[data-tour-id="${opening.id}"]`).click();
  await expect(page.getByTestId('tour-header')).toContainText(opening.name);
  await expect(page.getByTestId('frame-box')).toHaveAttribute('data-start-stop', 'true');
  await expect(page.getByTestId('frame-box').getByTestId('stop-badge')).toHaveText('1');
});

/** Drag from one point on screen to another, as a person would. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + (to.x - from.x) / 2, from.y + (to.y - from.y) / 2, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}
const centreOf = async (locator: import('@playwright/test').Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('a link to the frame box: its inner end reattaches to another point and saves; Reverse saves', async ({ page, request }) => {
  const { diagramId, doorId, firstId, firstLabel, toDoorId } = await makeFramedChild(request);
  type EdgeRow = { id: string; source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null };
  const edgeOf = async () => ((await (await request.get('/api/data')).json()) as { edges: EdgeRow[] }).edges.find(e => e.id === toDoorId);

  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, firstLabel)).toBeVisible();
  const edge = page.getByTestId(`rf__edge-${toDoorId}`);
  await expect(edge).toHaveCount(1);
  await mapSettled(page);

  // The link runs first → door; drag its source grip (at the first waypoint) to the first's bottom point.
  const grip = await centreOf(edge.locator('.react-flow__edgeupdater-source'));
  const drop = await centreOf(page.locator(`.react-flow__node[data-id="${firstId}"] .react-flow__handle.source[data-handleid="bottom"]`));
  await drag(page, grip, drop);
  await expect.poll(async () => {
    const e = await edgeOf();
    return e && `${e.source === firstId}/${e.target === doorId}/${e.sourceHandle}`;
  }).toBe('true/true/bottom');
  await expect(page.getByText('Failed to update link.')).toHaveCount(0);

  // Reverse in the link's card: the ends swap on the server, no banner.
  await edge.locator('path').first().dispatchEvent('click');
  await page.getByTestId('link-detail').getByRole('button', { name: 'Reverse' }).click();
  await expect.poll(async () => {
    const e = await edgeOf();
    return e && `${e.source === doorId}/${e.target === firstId}`;
  }).toBe('true/true');
  await expect(page.getByText('Failed to update link.')).toHaveCount(0);
});

// The New diagram icon (new-diagram-and-close-refit Part B, Dec 11): between
// New waypoint and Tours in the bottom-left stack; its popover takes a name
// and a type, and Create makes the diagram, a door to it of that type on the
// diagram shown, and descends into the new, empty diagram, which shows its
// frame box.
test('the New diagram icon sits between New waypoint and Tours; Create makes the diagram and its door and lands on the empty diagram with the frame box; Back lands on the parent with the door selected', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // Between New waypoint and Tours, at the same left edge.
  const icon = page.getByTestId('create-diagram');
  await expect(icon).toHaveAttribute('title', 'New diagram');
  const createBox = (await page.getByTestId('create-waypoint').boundingBox())!;
  const iconBox = (await icon.boundingBox())!;
  const toursBox = (await page.getByTestId('tour-menu').boundingBox())!;
  expect(createBox.y + createBox.height).toBeLessThanOrEqual(iconBox.y);
  expect(iconBox.y + iconBox.height).toBeLessThanOrEqual(toursBox.y);
  expect(Math.abs(iconBox.x - createBox.x)).toBeLessThan(8);
  expect(Math.abs(iconBox.x - toursBox.x)).toBeLessThan(8);

  // The popover: the name box focused, the type defaulting to Feature, Create offered.
  const name = `Frame precision ${rand()}`;
  await icon.click();
  const popover = page.getByTestId('create-diagram-popover');
  await expect(popover).toBeVisible();
  await expect(popover).toHaveRole('dialog');
  const nameBox = popover.getByTestId('diagram-name');
  await expect(nameBox).toBeFocused();
  await expect(popover.getByTestId('diagram-door-type')).toHaveValue('Feature');
  await expect(popover.getByTestId('diagram-create')).toBeVisible();
  await nameBox.fill(name);
  await popover.getByTestId('diagram-door-type').selectOption('Operation');
  await nameBox.press('Enter');
  await expect(popover).toHaveCount(0);

  // The server has the diagram and, on the root, a door into it with the name as its label.
  const ids = { diagram: '', door: '' };
  await expect.poll(async () => {
    const { diagrams, waypoints } = await data(request);
    const d = diagrams.find(x => x.name === name);
    const w = waypoints.find(x => x.label === name);
    if (w && !made.waypoints.includes(w.id)) made.waypoints.push(w.id);
    if (d && !made.diagrams.includes(d.id)) made.diagrams.push(d.id);
    ids.diagram = d?.id ?? '';
    ids.door = w?.id ?? '';
    return !!d && w?.opensDiagramId === d.id && (w.diagramId ?? 'd-map') === 'd-map';
  }).toBe(true);

  // It lands on the new diagram: ?d= names it, the breadcrumb reads both names,
  // the frame box is the door (name and type), the only node; the hint and the
  // New waypoint icon are there; no card is open.
  await expect.poll(() => diagramInUrl(page)).toBe(ids.diagram);
  const breadcrumb = page.getByTestId('breadcrumb');
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveText(['Map']);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveText(name);
  const frame = page.getByTestId('frame-box');
  await expect(frame).toBeVisible();
  await expect(frame).toContainText(name);
  await expect(frame).toContainText('Operation');
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await expect(page.getByText('Nothing on this diagram yet.')).toBeVisible();
  await expect(page.getByTestId('create-waypoint')).toBeVisible();
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);

  // Back goes up to the root with the new door selected, glowing red until it has a description.
  await page.goBack();
  await expect.poll(() => diagramInUrl(page)).toBeNull();
  await expect(node(page, name)).toBeVisible();
  await expect(page.locator('.react-flow__node.selected')).toContainText(name);
  await expect(node(page, name).locator('[data-new]')).toHaveAttribute('data-new', 'true');
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(page.getByTestId('frame-box')).toHaveCount(0);
});

test('the New diagram popover: Escape, a blank name and a click away cancel and make nothing; Escape never ends a tour', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  const icon = page.getByTestId('create-diagram');
  const popover = page.getByTestId('create-diagram-popover');

  // Escape.
  await icon.click();
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);

  // A blank name, by Enter and by Create.
  await icon.click();
  await popover.getByTestId('diagram-name').press('Enter');
  await expect(popover).toHaveCount(0);
  await icon.click();
  await popover.getByTestId('diagram-name').fill('   ');
  await popover.getByTestId('diagram-create').click();
  await expect(popover).toHaveCount(0);

  // A click on the canvas.
  await icon.click();
  await expect(popover).toBeVisible();
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  await page.mouse.click(pane.x + pane.width / 2, pane.y + 40);
  await expect(popover).toHaveCount(0);

  // During a tour, Escape closes the popover and the tour stays.
  const select = page.getByLabel('Tour:');
  const tourIds = await select.locator('option[value]:not([value=""]):not([disabled])').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value));
  expect(tourIds.length).toBeGreaterThan(0);
  await select.selectOption(tourIds[0]);
  await expect(select).toHaveValue(tourIds[0]);
  await icon.click();
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await expect(select).toHaveValue(tourIds[0]);

  // Nothing blank was made (other suites make diagrams of their own meanwhile, so no count).
  const { diagrams, waypoints } = await data(request);
  expect(diagrams.filter(d => d.name.trim() === '')).toEqual([]);
  expect(waypoints.filter(w => w.label.trim() === '')).toEqual([]);
});
