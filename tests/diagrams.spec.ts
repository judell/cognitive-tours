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

test('a door has a soft down glyph and its card no door row; a double-click descends; the breadcrumb names both; the ancestor link returns with the door selected', async ({ page, request }) => {
  const { diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // The root: the door with its soft down glyph (the loud badge went Dec 10, came back softer Dec 11), nothing from the child; the breadcrumb shows the root alone, no ancestor link and no Up control.
  const door = node(page, doorLabel);
  await expect(door).toBeVisible();
  await expect(door.getByTestId('door-marker')).toHaveCount(1);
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
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), with no down glyph, only the soft up glyph (Dec 11, soft-door-arrows).
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(node(page, doorLabel).getByTestId('frame-up-marker')).toHaveCount(1);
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

  // A waypoint that isn't a door: the same card, no door row, and no glyph.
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

test('the soft glyphs: a click on a door\'s down glyph descends with no card; a click on the frame box\'s up glyph goes up with the door selected; a plain waypoint has neither', async ({ page, request }) => {
  const { diagramName, doorLabel, insideLabel } = await makeChild(request);
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  await mapSettled(page);

  const down = node(page, doorLabel).getByTestId('door-marker');
  await expect(down).toHaveCount(1);
  await expect(down).toHaveAttribute('aria-label', `Opens ${diagramName}`);
  await expect(down).toHaveAttribute('title', `Opens ${diagramName}`);
  // Soft: about 45 % until the node is hovered, then full.
  await expect(down).toHaveCSS('opacity', /^0\.6/);
  await node(page, doorLabel).hover();
  await expect(down).toHaveCSS('opacity', '1');

  await down.click();
  await expect(node(page, insideLabel)).toBeVisible();
  await expect.poll(() => diagramInUrl(page)).not.toBeNull();
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);

  // The child: the frame box has the up glyph, the plain waypoint neither.
  await expect(node(page, insideLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(node(page, insideLabel).getByTestId('frame-up-marker')).toHaveCount(0);
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  const up = node(page, doorLabel).getByTestId('frame-up-marker');
  await expect(up).toHaveAttribute('aria-label', 'Back up to Map');
  await expect(up).toHaveAttribute('title', 'Back up to Map');
  await mapSettled(page);
  await up.click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(node(page, insideLabel)).toHaveCount(0);
  await expect(page.locator('.react-flow__node.selected')).toContainText(doorLabel);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  expect(diagramInUrl(page)).toBeNull();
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
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), with no down glyph, only the soft up glyph (Dec 11, soft-door-arrows).
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(node(page, doorLabel).getByTestId('frame-up-marker')).toHaveCount(1);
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
  // The door is on the child only as its frame box (feature-diagrams, Dec 10), with no down glyph, only the soft up glyph (Dec 11, soft-door-arrows).
  await expect(node(page, doorLabel).getByTestId('frame-box')).toBeVisible();
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect(node(page, doorLabel).getByTestId('frame-up-marker')).toHaveCount(1);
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
  await expect(node(page, label).getByTestId('door-marker')).toHaveCount(1);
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
  // The diagram is gone, so the door stops being one: no glyph.
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(0);
  await expect.poll(async () => {
    const { diagrams, waypoints } = await data(request);
    return { gone: !diagrams.some(d => d.id === diagramId), opens: waypoints.find(w => w.label === doorLabel)?.opensDiagramId ?? null };
  }).toEqual({ gone: true, opens: null });
  // (The root's refusal is the server's, covered by tests/diagrams-api.spec.ts;
  // with the child gone this may be a one-diagram site again, with no breadcrumb row.)
});

test('the Tour: selector lists every tour under its diagram; selecting one of the diagram shown stays; leaving the diagram keeps it', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideId, insideLabel } = await makeChild(request);
  const childTour = await makeTour(request, diagramId, [{ waypointId: insideId }]);
  const select = page.locator('#tour-select');

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  // On the root: every tour of the site, the child's too, under an optgroup named for its diagram; no "elsewhere" line.
  await expect(select.locator('option').first()).toHaveText('None (show this diagram)');
  await expect(select.locator(`optgroup[data-diagram-id="${diagramId}"]`)).toHaveAttribute('label', diagramName);
  await expect(select.locator(`optgroup[data-diagram-id="${diagramId}"] option`)).toHaveText([childTour.name]);
  await expect(select.getByTestId('tours-elsewhere')).toHaveCount(0);

  // On the child (down by a double-click on the door): the same list.
  await doubleClick(page, doorLabel);
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(select.locator(`optgroup[data-diagram-id="${diagramId}"] option`)).toHaveText([childTour.name]);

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

  // Going up (the breadcrumb's ancestor link) keeps the tour (Dec 11,
  // tour-across-diagrams): the root's selector lists it, selected, and its
  // title stays; its one stop isn't on the root, so no badge. None ends it.
  await page.getByTestId('breadcrumb-item').click();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(select).toHaveValue(childTour.id);
  await expect(page.locator('#tour-header-name')).toHaveText(childTour.name);
  await expect(page.getByTestId('stop-badge')).toHaveCount(0);
  await select.selectOption('');
  await expect(page.locator('#tour-header-name')).toHaveCount(0);
  await expect(select.locator(`option[value="${childTour.id}"]`)).toHaveCount(1);
});

test('the Tours menu lists every tour under its diagram; selecting one of another diagram goes there with the tour active', async ({ page, request }) => {
  const { diagramId, diagramName, doorLabel, insideId, insideLabel } = await makeChild(request);
  const childTour = await makeTour(request, diagramId, [{ waypointId: insideId }]);
  const icon = page.getByTestId('tour-menu');
  const menu = page.getByTestId('tour-menu-popover');
  const items = menu.getByTestId('tour-menu-item');

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  // On the root: the child's tour is listed too, under a heading naming its diagram,
  // and the whole list reads as the header's selector does.
  await icon.click();
  await expect(menu).toBeVisible();
  await expect(menu.locator(`[data-tour-id="${childTour.id}"]`)).toHaveCount(1);
  await expect(menu.locator(`[data-testid="tour-menu-group"][data-diagram-id="${diagramId}"]`)).toHaveText(diagramName);
  await expect(menu.getByTestId('tour-menu-group').first()).toBeVisible();
  expect((await items.allTextContents()).slice(1)).toEqual(
    await page.locator('#tour-select option[value]:not([value=""]):not([disabled])').allTextContents(),
  );
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // On the child: its tour is listed under its heading; selecting it stays, with its stop numbered.
  await doubleClick(page, doorLabel);
  await expect(node(page, insideLabel)).toBeVisible();
  await icon.click();
  await expect(items.first()).toHaveText('None (show this diagram)');
  await expect(menu.locator(`[data-tour-id="${childTour.id}"]`)).toHaveText(childTour.name);
  await menu.locator(`[data-tour-id="${childTour.id}"]`).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('tour-header')).toContainText(childTour.name);
  expect(diagramInUrl(page)).toBe(diagramId);
  await expect(node(page, insideLabel).getByTestId('stop-badge')).toHaveText('1');
});

test('selecting a tour of another diagram, from the Tours menu or the selector, goes to its diagram with the tour active', async ({ page, request }) => {
  const { diagramId, doorId, doorLabel, insideLabel } = await makeChild(request);
  const rootTour = await makeTour(request, 'd-map', [{ waypointId: doorId }]);
  const icon = page.getByTestId('tour-menu');
  const menu = page.getByTestId('tour-menu-popover');
  const select = page.locator('#tour-select');

  // From the Tours menu: down on the child, the root's tour is listed under its heading.
  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, insideLabel)).toBeVisible();
  await icon.click();
  await expect(menu.locator(`[data-testid="tour-menu-group"][data-diagram-id="d-map"]`)).toBeVisible();
  await menu.locator(`[data-tour-id="${rootTour.id}"]`).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBeNull();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('#tour-header-name')).toHaveText(rootTour.name);
  await expect(select).toHaveValue(rootTour.id);
  await expect(page.locator('[data-start-stop="true"]')).toBeVisible();
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);

  // Back returns to the child (the tour stays active there).
  await page.goBack();
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await expect(node(page, insideLabel)).toBeVisible();

  // From the header's selector: the same.
  await select.selectOption('');
  await expect(page.locator('#tour-header-name')).toHaveCount(0);
  await select.selectOption(rootTour.id);
  await expect.poll(() => diagramInUrl(page)).toBeNull();
  await expect(node(page, doorLabel)).toBeVisible();
  await expect(page.locator('#tour-header-name')).toHaveText(rootTour.name);
  await expect(page.locator('[data-start-stop="true"]')).toBeVisible();
});

// A tour runs across diagrams (Dec 11, tour-across-diagrams): its stops may
// be on any diagram; Prev and Next onto a stop on another diagram go there
// with its card open; a diagram change keeps the tour; Add to tour on another
// diagram appends; the Tours menu lists the running tour checked.
test('a tour runs across diagrams: Next goes down to the next stop and Prev back up; descending keeps the tour; Add to tour there appends; the Tours menu lists it; None ends it', async ({ page, request }) => {
  const { diagramId, doorId, doorLabel, insideId, insideLabel } = await makeChild(request);
  const extraId = `w-nav-extra-${Date.now()}-${rand()}`;
  const extraLabel = `Extra ${extraId.slice(-6)}`;
  const extra = await request.post('/api/waypoints', {
    data: { id: extraId, label: extraLabel, type: 'Feature', description: 'Also on the child.', diagramId, position: { x: 400, y: 100 } },
  });
  expect(extra.ok(), await extra.text()).toBeTruthy();
  made.waypoints.push(extraId);
  const tour = await makeTour(request, 'd-map', [{ waypointId: doorId }, { waypointId: insideId }]);
  const dialog = page.getByTestId('waypoint-dialog');
  const stopCount = dialog.getByTestId('dialog-stop-count');
  const tourName = page.locator('#tour-header-name');

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  await page.getByTestId('tour-menu').click();
  await page.getByTestId('tour-menu-popover').locator(`[data-tour-id="${tour.id}"]`).click();
  await expect(tourName).toHaveText(tour.name);

  // Stop 1, the door, on the root; Next goes down to stop 2 with its card open.
  await open(page, doorLabel);
  await expect(stopCount).toHaveText('Stop 1 of 2');
  await dialog.getByTestId('dialog-next').click();
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await expect(dialog.getByRole('heading', { name: insideLabel })).toBeVisible();
  await expect(stopCount).toHaveText('Stop 2 of 2');
  await expect(tourName).toHaveText(tour.name);
  await expect(node(page, insideLabel).getByTestId('stop-badge')).toHaveText('2');
  await expect(node(page, insideLabel).locator('[data-current-stop="true"]')).toHaveCount(1);

  // Prev goes back up to the door, where it lives.
  await dialog.getByTestId('dialog-prev').click();
  await expect.poll(() => diagramInUrl(page)).toBeNull();
  await expect(dialog.getByRole('heading', { name: doorLabel })).toBeVisible();
  await expect(stopCount).toHaveText('Stop 1 of 2');
  await expect(tourName).toHaveText(tour.name);

  // A double-click on the door descends and keeps the tour, its title still shown.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await doubleClick(page, doorLabel);
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await expect(node(page, insideLabel)).toBeVisible();
  await expect(tourName).toHaveText(tour.name);
  await expect(node(page, insideLabel).getByTestId('stop-badge')).toHaveText('2');

  // Add to tour on a waypoint of the child appends it to the root's tour.
  await mapSettled(page);
  await node(page, extraLabel).click();
  await expect(dialog.getByRole('heading', { name: extraLabel })).toBeVisible();
  const more = dialog.getByTestId('section-more');
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await dialog.getByTestId('add-to-tour').click();
  await expect(stopCount).toHaveText('Stop 3 of 3');
  await expect(node(page, extraLabel).getByTestId('stop-badge')).toHaveText('3');
  await expect.poll(async () => (await data(request)).tours.find(t => t.id === tour.id) as unknown as { stops: { waypointId: string }[] })
    .toMatchObject({ stops: [{ waypointId: doorId }, { waypointId: insideId }, { waypointId: extraId }] });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // The Tours menu on the child lists the running tour, checked, under its home diagram's heading; None ends it.
  await page.getByTestId('tour-menu').click();
  const menu = page.getByTestId('tour-menu-popover');
  const running = menu.locator(`[data-tour-id="${tour.id}"]`);
  await expect(running).toHaveText(tour.name);
  await expect(menu.locator('[data-testid="tour-menu-group"][data-diagram-id="d-map"]')).toBeVisible();
  await expect(running).toHaveAttribute('aria-checked', 'true');
  await menu.locator('[data-tour-id=""]').click();
  await expect(tourName).toHaveCount(0);
  await expect(page.getByTestId('stop-badge')).toHaveCount(0);
  expect(diagramInUrl(page)).toBe(diagramId);
});

// The "Continue in <diagram>" test went with the card's door row (Dec 10, feature-diagrams third round: "get rid of the second row that begins with--Opens:").

// The frame box (feature-diagrams, Dec 10; ADR 009
// rules 2 and 3). The door that opens a diagram is drawn in it as its frame,
// the same waypoint, centred above the diagram's waypoints, with its links to
// them; a double-click on it goes up. A link with one end on another diagram
// is not drawn on that diagram (no stub, no chip). Neither the
// frame nor the other waypoint is in Export full map,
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

test('the child shows its door as the frame box with the link to it, and a link that leaves it is not drawn; a double-click goes up; the picker lists the door first, the other waypoint not at all; neither is in the export; a drag on the frame saves nothing', async ({ page, request }) => {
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
  await expect(frame.getByTestId('frame-up-marker')).toHaveCount(1);
  await expect(page.locator('.react-flow__node', { hasText: doorLabel })).toHaveCount(1);
  const frameBox = (await frame.boundingBox())!;
  const firstBox = (await node(page, firstLabel).boundingBox())!;
  expect(frameBox.y + frameBox.height).toBeLessThan(firstBox.y);
  const toDoor = page.getByTestId(`rf__edge-${toDoorId}`);
  await expect(toDoor).toBeVisible();
  await expect(toDoor).toContainText('reached through');
  await expect(toDoor).not.toHaveClass(/ct-dimmed/);

  // The link that leaves the diagram is not drawn: no line, no stub, no chip.
  await expect(page.getByTestId('external-stub')).toHaveCount(0);
  await expect(page.getByTestId(`rf__edge-${crossId}`)).toHaveCount(0);
  await expect(page.getByTestId('external-chip')).toHaveCount(0);
  // The root waypoint itself is not on this diagram.
  await expect(page.locator('.react-flow__node', { hasText: rootsideLabel })).toHaveCount(0);

  // The stop picker (+ New Tour) offers the door first, as the diagram's own
  // (Dec 11), then this diagram's two waypoints; never the other diagram's waypoint...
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

  await mapSettled(page);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(diagramName);

  // A double-click on the frame box goes up: the root, with the door (a door
  // again, still unbadged) and no frame box; the URL and breadcrumb follow.
  // Seen from the root, the link to the second waypoint (on the child) is
  // not drawn there either: no line, no chip.
  await doubleClick(page, doorLabel);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText('Map');
  await expect(node(page, doorLabel).getByTestId('door-marker')).toHaveCount(1);
  await expect(page.getByTestId('frame-box')).toHaveCount(0);
  await expect(page.getByTestId('external-chip')).toHaveCount(0);
  await expect(page.getByTestId(`rf__edge-${crossId}`)).toHaveCount(0);
  await expect(page.locator('.react-flow__node', { hasText: firstLabel })).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBeNull();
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

// The frame box takes links like any waypoint (Dec 11, frame-box-links): a
// new link can be drawn to it, and an existing link's end dragged onto it.
test('a new link can be drawn to the frame box, and a link\'s end dragged onto it', async ({ page, request }) => {
  const { diagramId, doorId, firstId, secondId, secondLabel } = await makeFramedChild(request);
  type EdgeRow = { id: string; source: string; target: string; label?: string | null; sourceHandle?: string | null };
  const edgesNow = async () => ((await (await request.get('/api/data')).json()) as { edges: EdgeRow[] }).edges;
  const handleOf = (id: string, h: string) =>
    page.locator(`.react-flow__node[data-id="${id}"] .react-flow__handle.source[data-handleid="${h}"]`);

  // An inner link to reattach later: second → first (its source grip sits
  // alone at second's right side).
  const innerId = `e-frame-inner-${Date.now()}-${rand()}`;
  const res = await request.post('/api/edges', { data: { id: innerId, source: secondId, target: firstId, label: 'inner' } });
  expect(res.ok(), await res.text()).toBeTruthy();
  made.edges.push(innerId);

  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, secondLabel)).toBeVisible();
  await mapSettled(page);

  // Draw second → door.
  const before = new Set((await edgesNow()).map(e => e.id));
  await page.locator(`.react-flow__node[data-id="${secondId}"]`).hover();
  await drag(page, await centreOf(handleOf(secondId, 'top')), await centreOf(handleOf(doorId, 'bottom-right')));
  await expect(page.getByText('Add a label to this connection')).toBeVisible();
  await page.getByPlaceholder(/depends on/).fill('drawn to the door');
  await page.getByRole('button', { name: 'Add Connection' }).click();
  let created: EdgeRow | undefined;
  await expect.poll(async () => {
    created = (await edgesNow()).find(e => !before.has(e.id) && e.source === secondId && e.target === doorId);
    return created?.label;
  }).toBe('drawn to the door');
  if (created) made.edges.push(created.id);
  await expect(page.getByTestId(`rf__edge-${created!.id}`)).toHaveCount(1);
  await expect(page.getByText('Failed to save connection.')).toHaveCount(0);

  // Drag the inner link's source end (at second) onto the door.
  const edge = page.getByTestId(`rf__edge-${innerId}`);
  const grip = await centreOf(edge.locator('.react-flow__edgeupdater-source'));
  await drag(page, grip, await centreOf(handleOf(doorId, 'bottom-left')));
  await expect.poll(async () => {
    const e = (await edgesNow()).find(x => x.id === innerId);
    return e && `${e.source === doorId}/${e.sourceHandle}`;
  }).toBe('true/bottom-left');
  await expect(page.getByText('Failed to update link.')).toHaveCount(0);
});

// New diagram (new-diagram-and-close-refit Part B, Dec 11; in the Diagrams
// menu since diagrams-menu Part A, Dec 11): a name and a type, and Create
// makes the diagram, a door to it of that type on the diagram shown, and
// descends into the new, empty diagram, which shows its frame box.
/** Open the Diagrams menu and its New diagram box. */
async function openNewDiagram(page: Page) {
  await page.getByTestId('diagram-menu-icon').click();
  const popover = page.getByTestId('diagrams-menu-popover');
  await expect(popover).toBeVisible();
  await popover.getByTestId('diagrams-menu-new').click();
  return popover;
}

test('New diagram in the Diagrams menu makes the diagram and its door and lands on the empty diagram with the frame box; Back lands on the parent with the door selected', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // The box: the name box focused, the type defaulting to Feature, Create offered.
  const name = `Frame precision ${rand()}`;
  const popover = await openNewDiagram(page);
  await expect(popover).toHaveRole('menu');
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

test('New diagram in the Diagrams menu: Escape and a blank name cancel the box and the menu stays; a second Escape and a click away close it; nothing is made; Escape never ends a tour', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  const popover = page.getByTestId('diagrams-menu-popover');
  const nameBox = popover.getByTestId('diagram-name');

  // Escape cancels the box, the menu stays; a second Escape closes it.
  await openNewDiagram(page);
  await expect(nameBox).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nameBox).toHaveCount(0);
  await expect(popover).toBeVisible();
  await expect(popover.getByTestId('diagrams-menu-new')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);

  // A blank name, by Enter and by Create: the box goes, the menu stays.
  await openNewDiagram(page);
  await nameBox.press('Enter');
  await expect(nameBox).toHaveCount(0);
  await expect(popover).toBeVisible();
  await popover.getByTestId('diagrams-menu-new').click();
  await nameBox.fill('   ');
  await popover.getByTestId('diagram-create').click();
  await expect(nameBox).toHaveCount(0);
  await expect(popover).toBeVisible();

  // A click on the canvas closes the menu.
  const pane0 = (await page.locator('.react-flow__pane').boundingBox())!;
  await page.mouse.click(pane0.x + pane0.width / 2, pane0.y + 40);
  await expect(popover).toHaveCount(0);

  // With the box open, a click on the canvas closes it all.
  await openNewDiagram(page);
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  await page.mouse.click(pane.x + pane.width / 2, pane.y + 40);
  await expect(popover).toHaveCount(0);

  // During a tour, Escape cancels the box, then closes the menu, and the tour stays.
  const select = page.getByLabel('Tour:');
  const tourIds = await select.locator('option[value]:not([value=""]):not([disabled])').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value));
  expect(tourIds.length).toBeGreaterThan(0);
  await select.selectOption(tourIds[0]);
  await expect(select).toHaveValue(tourIds[0]);
  await openNewDiagram(page);
  await page.keyboard.press('Escape');
  await expect(nameBox).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await expect(select).toHaveValue(tourIds[0]);

  // Nothing blank was made (other suites make diagrams of their own meanwhile, so no count).
  const { diagrams, waypoints } = await data(request);
  expect(diagrams.filter(d => d.name.trim() === '')).toEqual([]);
  expect(waypoints.filter(w => w.label.trim() === '')).toEqual([]);
});

// The Diagrams menu (diagrams-menu Part A, Dec 11): the Boxes icon between New
// waypoint and Tours lists every diagram of the site as a tree, each under the
// diagram holding the first door that opens it, the shown one checked; a row
// goes there as a breadcrumb link does.
test('the Diagrams icon sits between New waypoint and Tours; its menu lists the diagrams as a tree with the current one checked; a row travels there', async ({ page, request }) => {
  // A child of the root, and a grandchild under it (its door inside the child).
  const child = await makeChild(request);
  const suffix = `${Date.now()}-${rand()}`;
  const grandId = `d-nav-grand-${suffix}`;
  const grandName = `Grandchild ${suffix.slice(-6)}`;
  const created = await request.post('/api/diagrams', { data: { id: grandId, name: grandName } });
  expect(created.ok(), await created.text()).toBeTruthy();
  made.diagrams.push(grandId);
  const doorId = `w-nav-gdoor-${suffix}`;
  const door = await request.post('/api/waypoints', {
    data: { id: doorId, label: `GDoor ${suffix.slice(-6)}`, type: 'Feature', diagramId: child.diagramId, opensDiagramId: grandId, position: { x: 400, y: 100 } },
  });
  expect(door.ok(), await door.text()).toBeTruthy();
  made.waypoints.push(doorId);

  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();

  // Between New waypoint and Tours, at the same left edge.
  const icon = page.getByTestId('diagram-menu-icon');
  await expect(icon).toHaveAttribute('title', 'Diagrams');
  await expect(icon).toHaveAttribute('aria-label', 'Diagrams');
  const createBox = (await page.getByTestId('create-waypoint').boundingBox())!;
  const iconBox = (await icon.boundingBox())!;
  const toursBox = (await page.getByTestId('tour-menu').boundingBox())!;
  expect(createBox.y + createBox.height).toBeLessThanOrEqual(iconBox.y);
  expect(iconBox.y + iconBox.height).toBeLessThanOrEqual(toursBox.y);
  expect(Math.abs(iconBox.x - createBox.x)).toBeLessThan(8);
  expect(Math.abs(iconBox.x - toursBox.x)).toBeLessThan(8);

  // The tree: the root first and checked; the child under it; the grandchild
  // right under the child, indented one step further.
  await icon.click();
  const menu = page.getByTestId('diagrams-menu-popover');
  await expect(menu).toHaveRole('menu');
  const items = menu.getByTestId('diagrams-menu-item');
  await expect(items.first()).toHaveAttribute('data-diagram-id', 'd-map');
  await expect(items.first()).toHaveAttribute('aria-checked', 'true');
  await expect(menu.locator('[aria-checked="true"]')).toHaveCount(1);
  const ids = await items.evaluateAll(els => els.map(e => e.getAttribute('data-diagram-id')));
  const ci = ids.indexOf(child.diagramId);
  expect(ci).toBeGreaterThan(0);
  expect(ids[ci + 1]).toBe(grandId);
  const rowOf = (id: string) => menu.locator(`[data-diagram-id="${id}"]`);
  await expect(rowOf(child.diagramId)).toHaveAttribute('data-depth', '1');
  await expect(rowOf(grandId)).toHaveAttribute('data-depth', '2');
  const childText = (await rowOf(child.diagramId).locator('span').last().boundingBox())!;
  const grandText = (await rowOf(grandId).locator('span').last().boundingBox())!;
  const rootText = (await items.first().locator('span').last().boundingBox())!;
  expect(childText.x).toBeGreaterThan(rootText.x);
  expect(grandText.x).toBeGreaterThan(childText.x);
  await expect(rowOf(grandId)).toHaveRole('menuitemradio');

  // A click on the grandchild travels there: ?d=, the breadcrumb's three names.
  await rowOf(grandId).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBe(grandId);
  await expect(page.getByTestId('breadcrumb-item')).toHaveText(['Map', child.diagramName]);
  await expect(page.getByTestId('breadcrumb-current')).toHaveText(grandName);

  // There, the grandchild is checked; a click on it just closes the menu.
  await icon.click();
  await expect(rowOf(grandId)).toHaveAttribute('aria-checked', 'true');
  await rowOf(grandId).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => diagramInUrl(page)).toBe(grandId);

  // Back goes to the root.
  await page.goBack();
  await expect.poll(() => diagramInUrl(page)).toBeNull();
});

test('the Diagrams menu: Escape and a click away close it without ending an active tour', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.react-flow').first()).toBeVisible();
  const select = page.getByLabel('Tour:');
  const tourIds = await select.locator('option[value]:not([value=""]):not([disabled])').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value));
  expect(tourIds.length).toBeGreaterThan(0);
  await select.selectOption(tourIds[0]);
  await expect(select).toHaveValue(tourIds[0]);

  const icon = page.getByTestId('diagram-menu-icon');
  const menu = page.getByTestId('diagrams-menu-popover');
  await icon.click();
  await expect(menu).toBeVisible();
  await expect(icon).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(select).toHaveValue(tourIds[0]);

  await icon.click();
  await expect(menu).toBeVisible();
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  await page.mouse.click(pane.x + pane.width / 2, pane.y + 40);
  await expect(menu).toHaveCount(0);
  await expect(select).toHaveValue(tourIds[0]);

  // With a stop's card open, one Escape closes the menu and leaves the card.
  await page.locator('[data-start-stop="true"]').click();
  const card = page.getByTestId('waypoint-dialog');
  await expect(card).toBeVisible();
  await icon.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(select).toHaveValue(tourIds[0]);
});

// Make a diagram from a selection (Dec 11, diagrams-menu Part B): the
// selection bar's Make a diagram takes a name and a door type, makes the
// diagram and a door to it at the selection's centre, moves the selected
// waypoints into it and descends. Links stay: one between two moved
// waypoints is inside the child, one to a waypoint left behind is drawn on
// neither side. Refused while a selected waypoint is a stop of a tour here.

/** A diagram P (with its door on the root) holding A, B, C in a row and D below; links A→B and C→D. */
async function makeSelectionParent(request: APIRequestContext) {
  const { diagramId, diagramName } = await makeChild(request, { empty: true });
  const suffix = rand();
  const spots = { A: { x: 0, y: 100 }, B: { x: 260, y: 100 }, C: { x: 520, y: 100 }, D: { x: 260, y: 420 } };
  const ids: Record<string, string> = {};
  const labels: Record<string, string> = {};
  for (const [key, position] of Object.entries(spots)) {
    ids[key] = `w-sel-${key}-${Date.now()}-${suffix}`;
    labels[key] = `Sel ${key} ${suffix}`;
    const res = await request.post('/api/waypoints', {
      data: { id: ids[key], label: labels[key], type: 'Code Component', description: `About ${key}.`, diagramId, position },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.waypoints.push(ids[key]);
  }
  const edge = async (source: string, target: string, label: string) => {
    const id = `e-sel-${Date.now()}-${rand()}`;
    const res = await request.post('/api/edges', { data: { id, source, target, label } });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.edges.push(id);
    return id;
  };
  const insideEdge = await edge(ids.A, ids.B, 'stays inside');
  const crossEdge = await edge(ids.C, ids.D, 'leaves the box');
  return { diagramId, diagramName, ids, labels, insideEdge, crossEdge };
}

/** Shift+drag a box around these waypoints' nodes (as in batch-delete.spec). */
async function boxSelect(page: Page, labels: string[]) {
  await mapSettled(page);
  const boxes = [];
  for (const label of labels) {
    const n = node(page, label);
    await expect(n).toBeVisible();
    boxes.push((await n.boundingBox())!);
  }
  const left = Math.min(...boxes.map(b => b.x)) - 20;
  const top = Math.min(...boxes.map(b => b.y)) - 20;
  const right = Math.max(...boxes.map(b => b.x + b.width)) + 20;
  const bottom = Math.max(...boxes.map(b => b.y + b.height)) + 20;
  await page.keyboard.down('Shift');
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, bottom, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
}

type PositionedData = {
  diagrams: { id: string; name: string }[];
  waypoints: { id: string; label: string; diagramId?: string; opensDiagramId?: string | null; position: { x: number; y: number } }[];
};

test('Make a diagram: three selected waypoints become a child behind a door at their centre; links inside stay, a link out is drawn on neither side; Back lands with the door selected', async ({ page, request }) => {
  const { diagramId, diagramName, ids, labels, insideEdge, crossEdge } = await makeSelectionParent(request);
  await page.goto(`/?d=${diagramId}`);
  await boxSelect(page, [labels.A, labels.B, labels.C]);
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toContainText('3 waypoints selected');
  await expect(bar.getByRole('button')).toHaveText(['Make a diagram', 'Show on…', 'Delete', 'Clear']);

  await bar.getByTestId('selection-make-diagram').click();
  const popover = page.getByTestId('make-diagram-popover');
  await expect(popover).toHaveRole('dialog');
  await expect(popover).toHaveAttribute('aria-label', 'Make a diagram');
  const nameBox = popover.getByTestId('make-diagram-name');
  await expect(nameBox).toBeFocused();
  await expect(popover.getByTestId('make-diagram-type')).toHaveValue('Feature');
  const name = `Made ${rand()}`;
  await nameBox.fill(name);
  await popover.getByTestId('make-diagram-type').selectOption('Operation');
  await popover.getByTestId('make-diagram-create').click();

  // The server: the diagram, its door on P, A B C moved in, D left behind.
  const found = { diagram: '', door: '' };
  await expect.poll(async () => {
    const { diagrams, waypoints } = (await (await request.get('/api/data')).json()) as PositionedData;
    const d = diagrams.find(x => x.name === name);
    const w = waypoints.find(x => x.label === name);
    if (w && !made.waypoints.includes(w.id)) made.waypoints.unshift(w.id);
    if (d && !made.diagrams.includes(d.id)) made.diagrams.unshift(d.id);
    found.diagram = d?.id ?? '';
    found.door = w?.id ?? '';
    if (!d || !w || w.opensDiagramId !== d.id || w.diagramId !== diagramId) return false;
    const on = (id: string) => waypoints.find(x => x.id === id)?.diagramId;
    return on(ids.A) === d.id && on(ids.B) === d.id && on(ids.C) === d.id && on(ids.D) === diagramId;
  }).toBe(true);
  const { waypoints } = (await (await request.get('/api/data')).json()) as PositionedData;
  const door = waypoints.find(w => w.id === found.door)!;
  // At the centre of A..C (x 0–520 plus a node, y 100): within their bounding box.
  expect(door.position.x).toBeGreaterThan(0);
  expect(door.position.x).toBeLessThan(520);
  expect(Math.abs(door.position.y - 100)).toBeLessThan(60);
  // Positions unchanged.
  expect(waypoints.find(w => w.id === ids.B)!.position).toEqual({ x: 260, y: 100 });

  // On the child: ?d=, the breadcrumb, the frame box with name and type, the
  // three waypoints, the inside link drawn, the link out not drawn
  // (no line, no chip, no stub); no card.
  await expect.poll(() => diagramInUrl(page)).toBe(found.diagram);
  const breadcrumb = page.getByTestId('breadcrumb');
  await expect(breadcrumb.getByTestId('breadcrumb-item')).toHaveText(['Map', diagramName]);
  await expect(breadcrumb.getByTestId('breadcrumb-current')).toHaveText(name);
  const frame = page.getByTestId('frame-box');
  await expect(frame).toContainText(name);
  await expect(frame).toContainText('Operation');
  for (const key of ['A', 'B', 'C']) await expect(node(page, labels[key])).toBeVisible();
  const inside = page.getByTestId(`rf__edge-${insideEdge}`);
  await expect(inside).toBeVisible();
  await expect(inside).not.toHaveClass(/ct-dimmed/);
  await expect(page.getByTestId('external-stub')).toHaveCount(0);
  await expect(page.getByTestId(`rf__edge-${crossEdge}`)).toHaveCount(0);
  await expect(page.getByTestId('external-chip')).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);

  // Back: P with the door selected, A B C gone, D's link out not drawn either.
  await page.goBack();
  await expect.poll(() => diagramInUrl(page)).toBe(diagramId);
  await expect(page.locator('.react-flow__node.selected')).toContainText(name);
  for (const key of ['A', 'B', 'C'])
    await expect(page.locator('.react-flow__node', { hasText: labels[key] })).toHaveCount(0);
  await expect(node(page, labels.D)).toBeVisible();
  await expect(page.getByTestId('external-stub')).toHaveCount(0);
  await expect(page.getByTestId('external-chip')).toHaveCount(0);
  await expect(page.getByTestId(`rf__edge-${crossEdge}`)).toHaveCount(0);
});

test('Make a diagram is refused while a selected waypoint is a tour stop here; Escape and a click away cancel it', async ({ page, request }) => {
  const { diagramId, ids, labels } = await makeSelectionParent(request);
  const tour = await makeTour(request, diagramId, [{ waypointId: ids.D }, { waypointId: ids.B }]);
  await page.goto(`/?d=${diagramId}`);
  await boxSelect(page, [labels.A, labels.B, labels.C]);
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toContainText('3 waypoints selected');
  const popover = page.getByTestId('make-diagram-popover');

  // Escape closes the popover and keeps the selection.
  await bar.getByTestId('selection-make-diagram').click();
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await expect(bar).toContainText('3 waypoints selected');

  // A blank name makes nothing.
  await bar.getByTestId('selection-make-diagram').click();
  await popover.getByTestId('make-diagram-name').press('Enter');
  await expect(popover).toHaveCount(0);

  // The refusal: B is stop 2 of the tour.
  const name = `Refused ${rand()}`;
  await bar.getByTestId('selection-make-diagram').click();
  await popover.getByTestId('make-diagram-name').fill(name);
  await popover.getByTestId('make-diagram-name').press('Enter');
  await expect(page.getByText(`${labels.B} is stop 2 of “${tour.name}”. Remove it from the tour first.`)).toBeVisible();
  expect(diagramInUrl(page)).toBe(diagramId);
  const { diagrams, waypoints } = await data(request);
  expect(diagrams.some(d => d.name === name)).toBe(false);
  expect(waypoints.some(w => w.label === name)).toBe(false);
  for (const key of ['A', 'B', 'C', 'D']) expect(waypoints.find(w => w.id === ids[key])!.diagramId).toBe(diagramId);

  // A click away (empty canvas) cancels too.
  await expect(bar).toContainText('3 waypoints selected');
  await bar.getByTestId('selection-make-diagram').click();
  await expect(popover).toBeVisible();
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  await page.mouse.click(pane.x + pane.width / 2, pane.y + 40);
  await expect(popover).toHaveCount(0);
});

// A waypoint on several diagrams (Dec 11, waypoint-on-several-diagrams): an
// appearance places the same waypoint on another diagram at that diagram's
// own position. It draws there like a waypoint that lives there; its links to
// waypoints there are lines, not chips; a drag there saves the appearance,
// never the home position; the card lists the other diagrams (Also on), adds
// it elsewhere (Show on another diagram…) and, on an appearance, Remove from
// this diagram replaces Delete. Deleting it at home removes its appearances;
// undo brings them back.

type AppearanceData = PositionedData & {
  appearances?: { waypointId: string; diagramId: string; position: { x: number; y: number } }[];
  edges: { id: string; source: string; target: string }[];
};
const appearanceData = async (request: APIRequestContext) =>
  (await (await request.get('/api/data')).json()) as AppearanceData;

/**
 * Two child diagrams (doors on the root): Home holds Visitor, Away holds
 * Local; Visitor appears on Away, linked to Local there.
 */
async function makeAppearance(request: APIRequestContext) {
  const home = await makeChild(request, { empty: true });
  const away = await makeChild(request, { empty: true });
  const suffix = `${Date.now()}-${rand()}`;
  const visitorId = `w-app-visitor-${suffix}`;
  const visitorLabel = `Visitor ${suffix.slice(-6)}`;
  const localId = `w-app-local-${suffix}`;
  const localLabel = `Local ${suffix.slice(-6)}`;
  for (const [id, label, diagramId] of [
    [visitorId, visitorLabel, home.diagramId],
    [localId, localLabel, away.diagramId],
  ]) {
    const res = await request.post('/api/waypoints', {
      data: { id, label, type: 'Operation', description: `About ${label}.`, diagramId, position: { x: 100, y: 100 } },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.waypoints.push(id);
  }
  const appeared = await request.post('/api/appearances', {
    data: { waypointId: visitorId, diagramId: away.diagramId, position: { x: 400, y: 100 } },
  });
  expect(appeared.ok(), await appeared.text()).toBeTruthy();
  const edgeId = `e-app-${suffix}`;
  const linked = await request.post('/api/edges', { data: { id: edgeId, source: visitorId, target: localId, label: 'uses' } });
  expect(linked.ok(), await linked.text()).toBeTruthy();
  made.edges.push(edgeId);
  return { home, away, visitorId, visitorLabel, localId, localLabel, edgeId };
}

/** Open the card's More section unless it is open already (its state is remembered). */
async function openMore(dialog: import('@playwright/test').Locator) {
  const more = dialog.getByTestId('section-more');
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
}

test('a waypoint shown on a second diagram draws there with its link as a line, no chip; a drag there saves the appearance, not home; a title edit shows at home; Also on goes home with it selected', async ({ page, request }) => {
  const { home, away, visitorId, visitorLabel, localLabel, edgeId } = await makeAppearance(request);

  await page.goto(`/?d=${away.diagramId}`);
  const visitor = node(page, visitorLabel);
  await expect(visitor).toBeVisible();
  await expect(visitor.locator('[data-appears-here="true"]')).toHaveCount(1);
  await expect(node(page, localLabel)).toBeVisible();
  const line = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(line).toBeVisible();
  await expect(line).toContainText('uses');
  await expect(page.getByTestId('external-chip')).toHaveCount(0);

  // A drag moves the appearance; the home position stays.
  await mapSettled(page);
  const from = await centreOf(visitor);
  await drag(page, from, { x: from.x + 120, y: from.y + 90 });
  await expect
    .poll(async () => (await appearanceData(request)).appearances?.find(a => a.waypointId === visitorId && a.diagramId === away.diagramId)?.position)
    .not.toEqual({ x: 400, y: 100 });
  const after = await appearanceData(request);
  expect(after.waypoints.find(w => w.id === visitorId)!.position).toEqual({ x: 100, y: 100 });

  // A title edit here is the waypoint's own: it shows at home too.
  const dialog = await open(page, visitorLabel);
  const renamed = `${visitorLabel} renamed`;
  await dialog.getByTestId('waypoint-label').click();
  await dialog.getByTestId('label-input').fill(renamed);
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('heading', { name: renamed })).toBeVisible();

  // Also on names its home; a click goes there with it selected, no card.
  const alsoOn = dialog.getByTestId('also-on');
  await expect(alsoOn.getByTestId('also-on-item')).toHaveText([home.diagramName]);
  await expect(alsoOn.getByTestId('also-on-item')).toHaveAttribute('data-diagram-id', home.diagramId);
  await expect(alsoOn.getByTestId('also-on-item')).toHaveAttribute('title', `Go to ${home.diagramName}`);
  await alsoOn.getByTestId('also-on-item').click();
  await expect.poll(() => diagramInUrl(page)).toBe(home.diagramId);
  await expect(page.locator('.react-flow__node.selected')).toContainText(renamed);
  await expect(page.locator('[data-appears-here="true"]')).toHaveCount(0);
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
});

test('Remove from this diagram keeps the waypoint at home; Show on another diagram from the card puts it back', async ({ page, request }) => {
  const { home, away, visitorId, visitorLabel } = await makeAppearance(request);

  await page.goto(`/?d=${away.diagramId}`);
  let dialog = await open(page, visitorLabel);
  await openMore(dialog);
  // On an appearance, Delete is Remove from this diagram.
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await dialog.getByTestId('remove-appearance').click();
  await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
  await expect(page.locator('.react-flow__node', { hasText: visitorLabel })).toHaveCount(0);
  await expect
    .poll(async () => (await appearanceData(request)).appearances?.some(a => a.waypointId === visitorId) ?? false)
    .toBe(false);
  const still = (await appearanceData(request)).waypoints.find(w => w.id === visitorId);
  expect(still?.diagramId).toBe(home.diagramId);

  // At home: Show on another diagram… lists Away (not Home), and picking it
  // adds the appearance and stays put.
  await page.goto(`/?d=${home.diagramId}`);
  dialog = await open(page, visitorLabel);
  await openMore(dialog);
  await expect(dialog.getByTestId('remove-appearance')).toHaveCount(0);
  await dialog.getByTestId('show-on-diagram').click();
  const list = dialog.getByTestId('show-on-diagram-list');
  await expect(list).toBeVisible();
  await expect(list.locator(`[data-diagram-id="${home.diagramId}"]`)).toHaveCount(0);
  await list.locator(`[data-testid="show-on-diagram-option"][data-diagram-id="${away.diagramId}"]`).click();
  await expect(list).toHaveCount(0);
  await expect
    .poll(async () => (await appearanceData(request)).appearances?.some(a => a.waypointId === visitorId && a.diagramId === away.diagramId) ?? false)
    .toBe(true);
  expect(diagramInUrl(page)).toBe(home.diagramId);
  await expect(dialog.getByTestId('also-on').getByTestId('also-on-item')).toHaveText([away.diagramName]);
});

test('deleting a waypoint at home removes its appearance; undo puts back the waypoint, the appearance and its link there', async ({ page, request }) => {
  const { home, away, visitorId, visitorLabel, edgeId } = await makeAppearance(request);

  await page.goto(`/?d=${home.diagramId}`);
  const dialog = await open(page, visitorLabel);
  await openMore(dialog);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.react-flow__node', { hasText: visitorLabel })).toHaveCount(0);
  await expect
    .poll(async () => {
      const d = await appearanceData(request);
      return d.waypoints.some(w => w.id === visitorId) || (d.appearances ?? []).some(a => a.waypointId === visitorId);
    })
    .toBe(false);

  await page.keyboard.press('ControlOrMeta+z');
  await expect(node(page, visitorLabel)).toBeVisible();
  await expect
    .poll(async () => {
      const d = await appearanceData(request);
      return (
        d.waypoints.some(w => w.id === visitorId) &&
        (d.appearances ?? []).some(a => a.waypointId === visitorId && a.diagramId === away.diagramId) &&
        d.edges.some(e => e.id === edgeId)
      );
    })
    .toBe(true);

  await page.goto(`/?d=${away.diagramId}`);
  await expect(node(page, visitorLabel)).toBeVisible();
  await expect(page.getByTestId(`rf__edge-${edgeId}`)).toBeVisible();
});

// Arrange around frame (Dec 11, labels-sides-arrange Part C): a diagram's
// ⋯ menu lays the boxes out under the frame: boxes whose links point into
// the frame at the left, outputs below, "runs on" (socket end) at the right,
// the rest as a block below. One undo step puts every box back.

test('Arrange around frame (⋯ menu): inputs left, output below, runs on right, the rest below; undo restores every position', async ({ page, request }) => {
  const { diagramId, diagramName, doorId } = await makeChild(request, { empty: true });
  const suffix = rand();
  const spots: Record<string, { x: number; y: number }> = {
    In: { x: 700, y: 600 },
    Out: { x: 100, y: 100 },
    Run: { x: 400, y: 900 },
    Free: { x: 0, y: 300 },
  };
  const ids: Record<string, string> = {};
  const labels: Record<string, string> = {};
  for (const [key, position] of Object.entries(spots)) {
    ids[key] = `w-arr-${key}-${Date.now()}-${suffix}`;
    labels[key] = `Arr ${key} ${suffix}`;
    const res = await request.post('/api/waypoints', {
      data: { id: ids[key], label: labels[key], type: 'Code Component', description: `About ${key}.`, diagramId, position },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.waypoints.push(ids[key]);
  }
  const edge = async (source: string, target: string, label: string, extra: Record<string, string> = {}) => {
    const id = `e-arr-${Date.now()}-${rand()}`;
    const res = await request.post('/api/edges', { data: { id, source, target, label, ...extra } });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.edges.push(id);
  };
  await edge(ids.In, doorId, 'goes in');
  await edge(doorId, ids.Out, 'comes out');
  await edge(ids.Run, doorId, 'host', { startMarker: 'socket' });

  const positions = async () => {
    const d = (await (await request.get('/api/data')).json()) as PositionedData;
    return Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, d.waypoints.find(w => w.id === id)!.position]));
  };
  const before = await positions();

  await page.goto(`/?d=${diagramId}`);
  await expect(node(page, labels.In)).toBeVisible();
  await page.getByTestId('diagram-menu-button').click();
  await page.getByTestId('diagram-arrange').click();

  await expect.poll(async () => (await positions()).In.x).not.toBe(before.In.x);
  const after = await positions();
  expect(after.In.x).toBeLessThan(after.Out.x);
  expect(after.Out.x).toBeLessThan(after.Run.x);
  expect(after.In.y).toBe(after.Out.y);
  expect(after.Run.y).toBe(after.Out.y);
  expect(after.Free.y).toBeGreaterThan(after.Out.y);
  await expect(page.getByTestId('undo-toast')).toContainText('Arranged');

  // The frame is drawn above the band.
  const frame = await page.getByTestId('frame-box').boundingBox();
  const outBox = await node(page, labels.Out).boundingBox();
  expect(frame!.y + frame!.height).toBeLessThan(outBox!.y);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => await positions()).toEqual(before);
});

test('Arrange around frame is not offered on the root, which has no frame', async ({ page, request }) => {
  await makeChild(request, { empty: true });
  await page.goto('/');
  await page.getByTestId('diagram-menu-button').click();
  await expect(page.getByTestId('diagram-menu')).toBeVisible();
  await expect(page.getByTestId('diagram-arrange')).toHaveCount(0);
});

// Link sides per diagram (Dec 11, link-sides-per-diagram): a link drawn on
// two diagrams uses its stored points only on the diagram they were pinned
// on; on the other it attaches where its two boxes face each other there.
test('a link pinned on one diagram faces on another', async ({ page, request }) => {
  const suffix = `${Date.now()}-${rand()}`;
  const homeId = `d-pin-home-${suffix}`;
  const awayId = `d-pin-away-${suffix}`;
  for (const [id, name] of [[homeId, `Pin home ${suffix.slice(-6)}`], [awayId, `Pin away ${suffix.slice(-6)}`]]) {
    const res = await request.post('/api/diagrams', { data: { id, name } });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.diagrams.push(id);
  }
  // At home A sits above B; away they appear side by side, A on the left.
  const aId = `w-pin-a-${suffix}`;
  const bId = `w-pin-b-${suffix}`;
  const aLabel = `Pin A ${suffix.slice(-6)}`;
  const bLabel = `Pin B ${suffix.slice(-6)}`;
  for (const [id, label, y] of [[aId, aLabel, 0], [bId, bLabel, 240]] as const) {
    const res = await request.post('/api/waypoints', {
      data: { id, label, type: 'Feature', description: `About ${label}.`, diagramId: homeId, position: { x: 0, y } },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    made.waypoints.push(id);
  }
  for (const [id, x] of [[aId, 0], [bId, 420]] as const) {
    const res = await request.post('/api/appearances', { data: { waypointId: id, diagramId: awayId, position: { x, y: 0 } } });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const edgeId = `e-pin-${suffix}`;
  const res = await request.post('/api/edges', { data: { id: edgeId, source: aId, target: bId, label: 'pinned at home' } });
  expect(res.ok(), await res.text()).toBeTruthy();
  made.edges.push(edgeId);
  // Pinned at home: A's left side to B's left side.
  const pin = await request.put(`/api/edges/${edgeId}`, {
    data: { sourceHandle: 'left', targetHandle: 'left', handlesDiagramId: homeId },
  });
  expect(pin.ok(), await pin.text()).toBeTruthy();

  const ends = (id: string) =>
    page.getByTestId(`rf__edge-${id}`).locator('path.react-flow__edge-path').evaluate(el => {
      const p = el as SVGPathElement;
      const a = p.getPointAtLength(0);
      const b = p.getPointAtLength(p.getTotalLength());
      return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
    });
  const box = (id: string) =>
    page.locator(`.react-flow__node[data-id="${id}"]`).evaluate(el => {
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec((el as HTMLElement).style.transform) ?? ['', '0', '0'];
      return { x: Number(m[1]), y: Number(m[2]), w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight };
    });
  const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThan(4);

  // Home: the pinned points, left side to left side.
  await page.goto(`/?d=${homeId}`);
  await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
  await mapSettled(page);
  let e = await ends(edgeId);
  let a = await box(aId);
  let b = await box(bId);
  near(e.start.x, a.x - 3);
  near(e.start.y, a.y + a.h / 2);
  near(e.end.x, b.x - 3);
  near(e.end.y, b.y + b.h / 2);
  await page.getByTestId(`rf__edge-${edgeId}`).locator('path').first().dispatchEvent('click');
  await expect(page.getByTestId('link-pinned')).toBeVisible();

  // Away: facing, A's right side to B's left side, and no pin line.
  await page.goto(`/?d=${awayId}`);
  await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
  await mapSettled(page);
  e = await ends(edgeId);
  a = await box(aId);
  b = await box(bId);
  near(e.start.x, a.x + a.w + 3);
  near(e.start.y, a.y + a.h / 2);
  near(e.end.x, b.x - 3);
  near(e.end.y, b.y + b.h / 2);
  await page.getByTestId(`rf__edge-${edgeId}`).locator('path').first().dispatchEvent('click');
  await expect(page.getByTestId('link-detail')).toBeVisible();
  await expect(page.getByTestId('link-pinned')).toHaveCount(0);
});
