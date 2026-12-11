import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { diagramIdFromSearch, diagramPathTo, diagramSearch } from '../app/lib/project';
import { keepPositions } from './keep-positions';

// Diagram navigation (diagram-navigation, Dec 10): a site is a tree of
// diagrams and the app shows one at a time. A door (a waypoint whose
// opensDiagramId names a child diagram) carries a corner marker; its card has
// a door row ("Opens: <name>" and Open) that descends, and so does a
// double-click on the door (minimal-map Part A, Dec 10; a double-click on any
// other waypoint does nothing); a breadcrumb row above the map names the path,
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
// tour never changes diagram; a door that is a stop offers Continue in
// <diagram>, which descends and starts the child's one tour.

keepPositions(test);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);
const made: { waypoints: string[]; diagrams: string[]; tours: string[] } = { waypoints: [], diagrams: [], tours: [] };

test.afterEach(async ({ request }) => {
  for (const id of made.tours.splice(0)) await request.delete(`/api/tours/${id}`);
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

test('a door shows its marker; Open descends; the breadcrumb names both; the ancestor link returns with the door selected', async ({ page, request }) => {
  const { diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // The root: the door with its marker, nothing from the child; the
  // breadcrumb shows the root alone, no ancestor link and no Up control.
  const door = node(page, doorLabel);
  await expect(door).toBeVisible();
  await expect(door.getByTestId('door-marker')).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(page.getByTestId('breadcrumb-item')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb-up')).toHaveCount(0);
  expect(diagramInUrl(page)).toBeNull();

  // Its card: a door row saying what it opens, with Open; a plain waypoint's card has no such row.
  const dialog = await open(page, doorLabel);
  await expect(dialog.getByTestId('dialog-opens')).toHaveText(`Opens: ${diagramName}`);
  const openButton = dialog.getByTestId('dialog-open-diagram');
  await expect(openButton).toHaveText('Open');
  // Not a stop of a tour: nothing to continue in.
  await expect(dialog.getByTestId('dialog-continue-in')).toHaveCount(0);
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
  // The ancestor is a link; the current diagram is not.
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveAttribute('title', 'Go to Map');
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveAttribute('aria-current', 'page');
  expect(await breadcrumb.getByTestId('breadcrumb-current').evaluate(el => el.tagName)).toBe('SPAN');
  await expect(page.getByTestId('breadcrumb-up')).toHaveCount(0);

  // A waypoint that isn't a door has no door row, and no marker.
  const inside = await open(page, insideLabel);
  await expect(inside.getByTestId('dialog-door-row')).toHaveCount(0);
  await expect(inside.getByTestId('dialog-open-diagram')).toHaveCount(0);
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
  await expect(node(page, doorLabel)).toHaveCount(0);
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

test('the form makes a door and a new diagram named after it; the card says what it opens', async ({ page, request }) => {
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

  // The door appears with its marker, and the server has the diagram and the door into it.
  await expect(node(page, label)).toBeVisible();
  await expect(node(page, label).getByTestId('door-marker')).toBeVisible();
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

  // The card's door row: Opens: <name>, Open (no Continue in: not a stop).
  const dialog = await open(page, label);
  await expect(dialog.getByTestId('dialog-opens')).toHaveText(`Opens: ${label}`);
  await expect(dialog.getByTestId('dialog-continue-in')).toHaveCount(0);
  await dialog.getByTestId('dialog-open-diagram').click();

  // Open lands on the empty new diagram, named after the waypoint.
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

  // On the child: its one tour, and the rest counted.
  const dialog = await open(page, doorLabel);
  await dialog.getByTestId('dialog-open-diagram').click();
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

  // + New Tour here: the stop picker offers only this diagram's waypoints.
  await page.getByRole('button', { name: '+ New Tour' }).click();
  const editor = page.locator('.fixed.inset-0.z-50');
  await expect(editor.locator('select option')).toHaveText(['Add a waypoint…', insideLabel]);
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor).toHaveCount(0);

  // Going up (the breadcrumb's ancestor link) ends the tour; the root's selector is back to None.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(select).toHaveValue('');
  await expect(page.getByTestId('stop-badge')).toHaveCount(0);
  await expect(select.locator(`option[value="${childTour.id}"]`)).toHaveCount(0);
});

test('Continue in <diagram> from a door stop descends and starts the child\'s one tour at stop 1', async ({ page, request }) => {
  const { diagramId, diagramName, doorId, doorLabel, insideId, insideLabel } = await makeChild(request);
  const rootTour = await makeTour(request, 'd-map', [{ waypointId: doorId, narrative: 'Through the door.' }]);
  const childTour = await makeTour(request, diagramId, [{ waypointId: insideId }]);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: rootTour.name });
  await page.locator('[data-start-stop="true"]').click();
  const dialog = page.getByTestId('waypoint-dialog');
  await expect(page.getByRole('dialog', { name: doorLabel })).toBeVisible();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 1');
  await expect(dialog.getByTestId('docent-narrative-bar')).toHaveText('Through the door.');
  await expect(dialog.getByTestId('dialog-opens')).toHaveText(`Opens: ${diagramName}`);
  const cont = dialog.getByTestId('dialog-continue-in');
  await expect(cont).toContainText(`Continue in ${diagramName}`);
  await cont.click();

  // On the child, in its one tour, with stop 1 open.
  await expect(node(page, insideLabel)).toBeVisible();
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await expect(page.locator('#tour-select')).toHaveValue(childTour.id);
  await expect(page.getByRole('dialog', { name: insideLabel })).toBeVisible();
  await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 1');
  await expect(page.locator('[data-current-stop="true"]')).toContainText(insideLabel);
  await expect(page.locator('[data-start-stop="true"]')).toHaveCount(0);

  // Going up afterwards doesn't resume the parent's tour.
  await page.keyboard.press('Escape');
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('#tour-select')).toHaveValue('');

  // With two tours on the child, Continue in just descends.
  const second = await makeTour(request, diagramId, [{ waypointId: insideId }]);
  await page.reload();
  await page.getByLabel('Tour:').selectOption({ label: rootTour.name });
  await page.locator('[data-start-stop="true"]').click();
  await dialog.getByTestId('dialog-continue-in').click();
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(page.locator('#tour-select')).toHaveValue('');
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.locator('#tour-select').locator('option[value]:not([value=""])')).toHaveText([childTour.name, second.name].sort());
});
