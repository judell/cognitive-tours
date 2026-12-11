import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

keepPositions(test);

// The link panel (LinkDetail.tsx): click a link and About this link opens,
// with the label editable in place, Reverse and Delete (with undo).
// Double-click opens it too (it used to delete). Since Dec 10 it is the body
// of the waypoint dialog (WaypointDialog.tsx), not a right-hand panel.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '1'), START_HERE_SEEN_KEY);
});

const rand = () => Math.random().toString(36).slice(2, 8);

type Data = {
  waypoints: { id: string; label: string; position: { x: number; y: number } }[];
  edges: { id: string; source: string; target: string; label?: string }[];
  tours: { id: string; stops: { waypointId: string }[] }[];
};

async function getData(request: APIRequestContext): Promise<Data> {
  return (await request.get('/api/data')).json();
}

// A click on the link itself, as React Flow's onEdgeClick receives it (the
// path's bounding-box centre isn't reliably on the curve).
async function clickLink(page: Page, edgeId: string, type: 'click' | 'dblclick' = 'click') {
  const edge = page.getByTestId(`rf__edge-${edgeId}`);
  await expect(edge).toHaveCount(1);
  await edge.locator('path').first().dispatchEvent(type);
}

test.describe('link panel', () => {
  const made: { waypoints: string[]; edges: string[]; tours: string[] } = { waypoints: [], edges: [], tours: [] };

  test.afterEach(async ({ request }) => {
    for (const id of made.tours) await request.delete(`/api/tours/${id}`);
    for (const id of made.edges) await request.delete(`/api/edges/${id}`);
    for (const id of made.waypoints) await request.delete(`/api/waypoints/${id}`);
    made.waypoints = [];
    made.edges = [];
    made.tours = [];
  });

  // Waypoints go in a column below the rest of the map, so nothing covers
  // them or the links between them.
  async function addWaypoints(request: APIRequestContext, labels: string[], type = 'Feature') {
    const { waypoints } = await getData(request);
    const x = waypoints.length > 0 ? Math.min(...waypoints.map(w => w.position.x)) : 100;
    const y = waypoints.length > 0 ? Math.max(...waypoints.map(w => w.position.y)) + 300 : 100;
    const ids: string[] = [];
    for (const [i, label] of labels.entries()) {
      const id = `w-${Date.now()}-${rand()}`;
      const res = await request.post('/api/waypoints', {
        data: { id, label, type, description: `About ${label}.`, position: { x, y: y + i * 250 } },
      });
      expect(res.ok()).toBeTruthy();
      made.waypoints.push(id);
      ids.push(id);
    }
    return ids;
  }

  async function addEdge(request: APIRequestContext, source: string, target: string, label?: string) {
    const id = `e-${Date.now()}-${rand()}`;
    expect((await request.post('/api/edges', { data: { id, source, target, label } })).ok()).toBeTruthy();
    made.edges.push(id);
    return id;
  }

  test('clicking a link shows From/to with type chips and its label; renaming saves', async ({ page, request }) => {
    const aLabel = `Link From ${rand()}`;
    const bLabel = `Link To ${rand()}`;
    const [a, b] = await addWaypoints(request, [aLabel, bLabel]);
    const edgeId = await addEdge(request, a, b, 'old words');

    await page.goto('/');
    await clickLink(page, edgeId);
    const panel = page.getByTestId('link-detail');
    await expect(panel.getByRole('heading', { name: 'About this link' })).toBeVisible();
    const ends = panel.getByTestId('link-ends');
    await expect(ends).toContainText(`From`);
    await expect(ends).toContainText(aLabel);
    await expect(ends).toContainText(bLabel);
    // One type chip per end (both Features here).
    await expect(ends.getByText('Feature', { exact: true })).toHaveCount(2);
    await expect(panel.getByTestId('link-label')).toHaveText('old words');
    // In the dialog, named for it: a link or a waypoint, never both.
    await expect(page.getByRole('dialog', { name: 'About this link' })).toBeVisible();
    await expect(page.getByTestId('about-this-waypoint')).toHaveCount(0);

    await panel.getByTestId('link-label').click();
    const box = panel.getByRole('textbox', { name: 'Label' });
    await expect(box).toHaveValue('old words');
    await box.fill('implemented by');
    await panel.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(panel.getByTestId('link-label')).toHaveText('implemented by');
    await expect.poll(async () => (await getData(request)).edges.find(e => e.id === edgeId)?.label).toBe('implemented by');

    // Escape cancels an edit without closing the panel; ⌘/Ctrl-Enter saves.
    await panel.getByTestId('link-label').click();
    await panel.getByRole('textbox', { name: 'Label' }).fill('not kept');
    await page.keyboard.press('Escape');
    await expect(panel.getByTestId('link-label')).toHaveText('implemented by');
    await panel.getByTestId('link-label').click();
    await panel.getByRole('textbox', { name: 'Label' }).fill('uses');
    await page.keyboard.press('Control+Enter');
    await expect(panel.getByTestId('link-label')).toHaveText('uses');
    await expect.poll(async () => (await getData(request)).edges.find(e => e.id === edgeId)?.label).toBe('uses');

    // Escape with nothing being edited closes the dialog and clears the link selection.
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.getByTestId('waypoint-dialog')).toHaveCount(0);
    await expect(page.locator('.react-flow__edge.selected')).toHaveCount(0);
  });

  test('Reverse swaps the two ends on the server', async ({ page, request }) => {
    const [a, b] = await addWaypoints(request, [`Rev A ${rand()}`, `Rev B ${rand()}`]);
    const edgeId = await addEdge(request, a, b, 'points at');

    await page.goto('/');
    await clickLink(page, edgeId);
    const panel = page.getByTestId('link-detail');
    await panel.getByRole('button', { name: 'Reverse' }).click();
    await expect.poll(async () => {
      const e = (await getData(request)).edges.find(x => x.id === edgeId);
      return e && `${e.source}>${e.target}>${e.label}`;
    }).toBe(`${b}>${a}>points at`);
    // Still shown, still selected, the ends now the other way round.
    const ends = panel.getByTestId('link-ends');
    await expect(ends.locator('div').first()).toContainText(/Rev B/);
  });

  test('Delete in the panel removes the link; Undo brings it back with its label', async ({ page, request }) => {
    const aLabel = `Del A ${rand()}`;
    const bLabel = `Del B ${rand()}`;
    const [a, b] = await addWaypoints(request, [aLabel, bLabel]);
    const edgeId = await addEdge(request, a, b, 'to be deleted');

    await page.goto('/');
    await clickLink(page, edgeId);
    const panel = page.getByTestId('link-detail');
    await panel.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(0);
    await expect(panel).toHaveCount(0);
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText(`Deleted link ${aLabel} → ${bLabel}.`);
    await expect.poll(async () => (await getData(request)).edges.some(e => e.id === edgeId)).toBe(false);

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
    await expect.poll(async () => (await getData(request)).edges.find(e => e.id === edgeId)?.label).toBe('to be deleted');
  });

  test('double-click on a link opens the panel and leaves the link in place', async ({ page, request }) => {
    const [a, b] = await addWaypoints(request, [`Dbl A ${rand()}`, `Dbl B ${rand()}`]);
    const edgeId = await addEdge(request, a, b, 'still here');

    await page.goto('/');
    await clickLink(page, edgeId, 'dblclick');
    await expect(page.getByTestId('link-detail').getByTestId('link-label')).toHaveText('still here');
    await expect(page.getByTestId(`rf__edge-${edgeId}`)).toHaveCount(1);
    await expect(page.getByTestId('undo-toast')).toHaveCount(0);
    expect((await getData(request)).edges.some(e => e.id === edgeId)).toBe(true);

    // Close the dialog; a click on a waypoint opens the waypoint's instead.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('link-detail')).toHaveCount(0);
    await page.locator('.react-flow__node', { hasText: `Dbl A` }).click();
    await expect(page.getByTestId('waypoint-dialog').getByRole('heading', { name: /Dbl A/ })).toBeVisible();
    await expect(page.getByTestId('link-detail')).toHaveCount(0);
  });

  test('selecting a link during a tour leaves the tour as it is; Escape closes the dialog, never the tour', async ({ page, request }) => {
    const [a, b, c] = await addWaypoints(request, [`Tour L1 ${rand()}`, `Tour L2 ${rand()}`, `Tour L3 ${rand()}`]);
    const edgeId = await addEdge(request, b, c, 'aside');
    const tourId = `t-${Date.now()}-${rand()}`;
    const tourName = `Link Tour ${rand()}`;
    expect((await request.post('/api/tours', {
      data: { id: tourId, name: tourName, description: '', stops: [{ waypointId: a }, { waypointId: b }] },
    })).ok()).toBeTruthy();
    made.tours.push(tourId);

    await page.goto('/');
    await page.getByLabel('Tour:').selectOption({ label: tourName });
    const start = page.locator('[data-start-stop="true"]');
    await expect(start).toBeVisible();

    await clickLink(page, edgeId);
    const panel = page.getByTestId('link-detail');
    await expect(panel.getByTestId('link-label')).toHaveText('aside');
    // The tour is still selected; the link dialog has no stepping row.
    await expect(page.getByLabel('Tour:')).not.toHaveValue('');
    await expect(page.getByTestId('dialog-stop-count')).toHaveCount(0);

    // Escape closes the dialog, never the tour; nothing was opened, so stop 1 still glows.
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.getByLabel('Tour:')).not.toHaveValue('');
    await expect(start).toBeVisible();
    await start.click();
    await expect(page.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
  });
});
