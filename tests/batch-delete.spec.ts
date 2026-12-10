import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

keepPositions(test);

// Batch select and delete (WaypointGraph.tsx, CognitiveToursApp.tsx): Shift+drag
// a box over several waypoints, the selection bar offers Delete and Clear,
// Delete asks first, and the whole batch comes back with one Undo.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);

type Data = {
  waypoints: { id: string; label: string; position: { x: number; y: number } }[];
  edges: { id: string; source: string; target: string; label?: string }[];
  tours: { id: string; stops: { waypointId: string; narrative?: string }[] }[];
};

async function getData(request: APIRequestContext): Promise<Data> {
  return (await request.get('/api/data')).json();
}

// Shift+drag a box around these waypoints' nodes, from above-left of the
// group to below-right of it (both on empty canvas: the test waypoints sit
// in a column below the rest of the map).
async function boxSelect(page: Page, labels: string[]) {
  const boxes = [];
  for (const label of labels) {
    const node = page.locator('.react-flow__node', { hasText: label });
    await expect(node).toBeVisible();
    // The camera animates (400 ms) when a tour starts: measure once it's still.
    let box = (await node.boundingBox())!;
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(250);
      const again = (await node.boundingBox())!;
      if (again.x === box.x && again.y === box.y) break;
      box = again;
    }
    boxes.push(box);
  }
  const left = Math.min(...boxes.map(b => b.x)) - 30;
  const top = Math.min(...boxes.map(b => b.y)) - 30;
  const right = Math.max(...boxes.map(b => b.x + b.width)) + 30;
  const bottom = Math.max(...boxes.map(b => b.y + b.height)) + 30;
  await page.keyboard.down('Shift');
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, bottom, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  // A spot of empty canvas just outside the group.
  return { x: left, y: top };
}

test.describe('batch select and delete', () => {
  const made: { waypoints: string[]; edges: string[]; tours: string[] } = { waypoints: [], edges: [], tours: [] };

  test.afterEach(async ({ request }) => {
    for (const id of made.tours) await request.delete(`/api/tours/${id}`);
    for (const id of made.edges) await request.delete(`/api/edges/${id}`);
    for (const id of made.waypoints) await request.delete(`/api/waypoints/${id}`);
    made.waypoints = [];
    made.edges = [];
    made.tours = [];
  });

  // A column below the rest of the map, so the box around them covers nothing else.
  async function addWaypoints(request: APIRequestContext, labels: string[]) {
    const { waypoints } = await getData(request);
    const x = waypoints.length > 0 ? Math.min(...waypoints.map(w => w.position.x)) : 100;
    const y = waypoints.length > 0 ? Math.max(...waypoints.map(w => w.position.y)) + 300 : 100;
    const ids: string[] = [];
    for (const [i, label] of labels.entries()) {
      const id = `w-${Date.now()}-${rand()}`;
      const res = await request.post('/api/waypoints', {
        data: { id, label, type: 'Feature', description: `About ${label}.`, notes: null, filePath: null, position: { x, y: y + i * 220 } },
      });
      expect(res.ok()).toBeTruthy();
      made.waypoints.push(id);
      ids.push(id);
    }
    return ids;
  }

  async function addEdge(request: APIRequestContext, source: string, target: string, label: string) {
    const id = `e-${Date.now()}-${rand()}`;
    expect((await request.post('/api/edges', { data: { id, source, target, label } })).ok()).toBeTruthy();
    made.edges.push(id);
    return id;
  }

  test('a box selection deletes as one and comes back as one', async ({ page, request }) => {
    const labels = [`Batch A ${rand()}`, `Batch B ${rand()}`, `Batch C ${rand()}`];
    const [a, b, c] = await addWaypoints(request, labels);
    const edgeLabel = `batch link ${rand()}`;
    const edgeId = await addEdge(request, a, b, edgeLabel);
    const tourId = `t-${Date.now()}-${rand()}`;
    const stops = [
      { waypointId: a, narrative: 'From A to C.' },
      { waypointId: c, narrative: 'The end.' },
    ];
    expect((await request.post('/api/tours', { data: { id: tourId, name: `Batch Tour ${rand()}`, description: '', stops } })).ok()).toBeTruthy();
    made.tours.push(tourId);

    await page.goto('/');
    await boxSelect(page, labels);

    const bar = page.getByTestId('selection-bar');
    await expect(bar).toContainText('3 waypoints selected');
    await bar.getByRole('button', { name: 'Delete' }).click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Delete 3 waypoints, their 1 link and their 2 stops in 1 tour?');
    await dialog.getByRole('button', { name: 'Delete' }).click();

    for (const label of labels) await expect(page.locator('.react-flow__node', { hasText: label })).toHaveCount(0);
    await expect(bar).toHaveCount(0);
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText('Deleted 3 waypoints.');
    // Wait until the whole delete has reached the server (waypoints, then
    // links, then the tour's stop list), so the undo is what's tested.
    await expect.poll(async () => {
      const data = await getData(request);
      return (
        [a, b, c].some(id => data.waypoints.some(w => w.id === id)) ||
        data.edges.some(e => e.id === edgeId) ||
        (data.tours.find(t => t.id === tourId)?.stops.length ?? 0) > 0
      );
    }).toBe(false);

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(toast).toHaveCount(0);
    await expect.poll(async () => {
      const data = await getData(request);
      const tour = data.tours.find(t => t.id === tourId);
      return (
        [a, b, c].every(id => data.waypoints.some(w => w.id === id)) &&
        data.edges.some(e => e.id === edgeId && e.label === edgeLabel) &&
        tour?.stops.map(s => s.waypointId).join(',') === `${a},${c}` &&
        tour?.stops[0].narrative === 'From A to C.'
      );
    }, { timeout: 10000 }).toBe(true);

    await page.reload();
    for (const label of labels) {
      const node = page.locator('.react-flow__node', { hasText: label });
      await expect(node).toBeVisible();
      await expect(node.locator('[data-new]')).toHaveCount(0); // restored, not new
    }
    await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
  });

  test('Clear and a click on empty canvas empty the selection; Escape clears it without leaving a tour', async ({ page, request }) => {
    const labels = [`Batch D ${rand()}`, `Batch E ${rand()}`];
    const [d] = await addWaypoints(request, labels);
    const tourId = `t-${Date.now()}-${rand()}`;
    const tourName = `Batch Escape Tour ${rand()}`;
    expect((await request.post('/api/tours', { data: { id: tourId, name: tourName, description: '', stops: [{ waypointId: d }] } })).ok()).toBeTruthy();
    made.tours.push(tourId);

    await page.goto('/');
    const bar = page.getByTestId('selection-bar');

    await boxSelect(page, labels);
    await expect(bar).toContainText('2 waypoints selected');
    await bar.getByRole('button', { name: 'Clear' }).click();
    await expect(bar).toHaveCount(0);

    // Once several are selected, React Flow covers the group with a drag
    // rectangle (so they move together), so the way out is empty canvas, or
    // a waypoint outside the group.
    const outside = await boxSelect(page, labels);
    await expect(bar).toBeVisible();
    await page.mouse.click(outside.x, outside.y);
    await expect(bar).toHaveCount(0);

    // In a tour the camera centres on the stop (D) at zoom 1 or more; E is
    // just below it, so both are in view.
    await page.locator('#tour-select').selectOption(tourId);
    await expect(page.getByTestId('tour-header')).toContainText(tourName);
    await boxSelect(page, labels);
    await expect(bar).toContainText('2 waypoints selected');
    await page.keyboard.press('Escape');
    await expect(bar).toHaveCount(0);
    await expect(page.getByTestId('tour-header')).toContainText(tourName);
  });
});
