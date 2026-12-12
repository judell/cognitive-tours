import { test, expect, type APIRequestContext } from '@playwright/test';
import { START_HERE_SEEN_KEY } from '../app/components/StartHere';
import { keepPositions } from './keep-positions';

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

async function addWaypoint(request: APIRequestContext, fields: { description?: string; notes?: string }) {
  const id = `w-inplace-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const label = `In Place ${id.slice(-6)}`;
  const res = await request.post('/api/waypoints', {
    data: { id, label, type: 'Feature', ...fields, position: { x: -3000 - created.length * 300, y: -3000 } },
  });
  expect(res.ok()).toBeTruthy();
  created.push(id);
  return { id, label };
}

/** Wait until the camera has stopped moving (a click during a pan reads as a drag). */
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

/** Bring the waypoint into view with the search box, then click it: its dialog opens. */
async function show(page: import('@playwright/test').Page, label: string) {
  await page.getByPlaceholder('Search…').fill(label);
  await expect(page.locator('[data-current-match="true"]')).toContainText(label);
  await mapSettled(page);
  await page.locator('.react-flow__node', { hasText: label }).first().click();
  const panel = page.getByTestId('waypoint-dialog');
  await expect(panel.getByRole('heading', { name: label })).toBeVisible();
  return panel;
}

test('edit a description in the panel; it is saved', async ({ page, request }) => {
  const { id, label } = await addWaypoint(request, { description: 'Old words.' });
  await page.goto('/');
  const panel = await show(page, label);

  await panel.getByTestId('waypoint-description').click();
  const box = panel.getByRole('textbox', { name: 'Description' });
  await expect(box).toHaveValue('Old words.');
  await box.fill('New words, written in place.');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByTestId('waypoint-description')).toHaveText('New words, written in place.');

  await expect.poll(async () => {
    const { waypoints } = await (await request.get('/api/data')).json();
    return waypoints.find((w: { id: string }) => w.id === id)?.description;
  }).toBe('New words, written in place.');
});

test('edit the title in place: Enter saves and the node follows, a reload keeps it; Escape restores; blank is refused', async ({ page, request }) => {
  const { id, label } = await addWaypoint(request, { description: 'Titled.' });
  const renamed = `${label} renamed`;
  await page.goto('/');
  const panel = await show(page, label);

  // Escape puts the old title back and saves nothing.
  await panel.getByTestId('waypoint-label').click();
  const box = panel.getByTestId('label-input');
  await expect(box).toHaveValue(label);
  await box.fill('Not kept');
  await box.press('Escape');
  await expect(panel.getByTestId('waypoint-label')).toHaveText(label);
  await expect(panel).toBeVisible();

  // Whitespace only: Save is disabled and Enter does nothing.
  await panel.getByTestId('waypoint-label').click();
  await panel.getByTestId('label-input').fill('   ');
  await expect(panel.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await panel.getByTestId('label-input').press('Enter');
  await expect(panel.getByTestId('label-input')).toBeVisible();

  // Enter saves: the heading, the node on the map and the server all carry the new title.
  await panel.getByTestId('label-input').fill(renamed);
  await panel.getByTestId('label-input').press('Enter');
  await expect(panel.getByRole('heading', { name: renamed })).toBeVisible();
  await expect(page.locator('.react-flow__node', { hasText: renamed })).toBeVisible();
  await expect.poll(async () => {
    const { waypoints } = await (await request.get('/api/data')).json();
    return waypoints.find((w: { id: string }) => w.id === id)?.label;
  }).toBe(renamed);
  await page.reload();
  await expect(page.locator('.react-flow__node', { hasText: renamed })).toBeVisible();
});

test('the title box wraps and grows; a newline becomes a space', async ({ page, request }) => {
  const { id, label } = await addWaypoint(request, { description: 'Titled.' });
  await page.goto('/');
  const panel = await show(page, label);
  await panel.getByTestId('waypoint-label').click();
  const box = panel.getByTestId('label-input');
  await box.fill('x');
  const oneLine = (await box.boundingBox())!.height;
  await box.fill('A very long title that goes on and on, '.repeat(6));
  await expect.poll(async () => (await box.boundingBox())!.height).toBeGreaterThan(oneLine + 10);
  await box.fill('a\nb');
  await expect(box).toHaveValue('a b');
  await box.press('Enter');
  await expect.poll(async () => {
    const { waypoints } = await (await request.get('/api/data')).json();
    return waypoints.find((w: { id: string }) => w.id === id)?.label;
  }).toBe('a b');
});

test('Escape cancels an edit; Ctrl-Enter saves notes; an empty waypoint offers Add', async ({ page, request }) => {
  const { id, label } = await addWaypoint(request, { description: 'Kept.' });
  await page.goto('/');
  const panel = await show(page, label);

  await panel.getByTestId('waypoint-description').click();
  await panel.getByRole('textbox', { name: 'Description' }).fill('Not kept');
  await page.keyboard.press('Escape');
  await expect(panel.getByTestId('waypoint-description')).toHaveText('Kept.');

  // Notes is an expander, closed until opened.
  await expect(panel.getByTestId('waypoint-notes')).toHaveCount(0);
  await panel.getByTestId('section-notes').click();
  await panel.getByRole('button', { name: '+ Add notes' }).click();
  await panel.getByRole('textbox', { name: 'Notes' }).fill('A note.');
  await page.keyboard.press('Control+Enter');
  await expect(panel.getByTestId('waypoint-notes')).toBeVisible();
  await expect.poll(async () => {
    const { waypoints } = await (await request.get('/api/data')).json();
    return waypoints.find((w: { id: string }) => w.id === id)?.notes;
  }).toBe('A note.');
});

test('leaving a stop with unsaved words asks; Keep editing stays, Escape never leaves the tour', async ({ page, request }) => {
  const a = await addWaypoint(request, { description: 'First stop.' });
  const b = await addWaypoint(request, { description: 'Second stop.' });
  const tourId = `t-inplace-${Date.now()}`;
  const tourName = `In Place Tour ${tourId.slice(-6)}`;
  await request.post('/api/tours', {
    data: { id: tourId, name: tourName, description: '', stops: [{ waypointId: a.id }, { waypointId: b.id }] },
  });
  tours.push(tourId);

  await page.goto('/');
  await page.getByLabel('Tour:').selectOption({ label: tourName });
  await page.locator('[data-start-stop="true"]').click();
  const panel = page.getByTestId('waypoint-dialog');
  await expect(panel.getByTestId('dialog-stop-count')).toHaveText('Stop 1 of 2');
  await panel.getByTestId('waypoint-description').click();
  await panel.getByRole('textbox', { name: 'Description' }).fill('Half-written');

  await panel.getByTestId('dialog-next').click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Save your changes?');
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(panel.getByRole('textbox', { name: 'Description' })).toHaveValue('Half-written');
  await expect(page.getByText('Stop 1 of 2')).toBeVisible();

  // Escape in the box cancels the edit and keeps the dialog and the tour.
  await panel.getByRole('textbox', { name: 'Description' }).press('Escape');
  await expect(panel.getByTestId('waypoint-description')).toHaveText('First stop.');
  await expect(panel).toBeVisible();
  await expect(page.getByLabel('Tour:')).not.toHaveValue('');

  // Closing the dialog with unsaved words asks too; Keep editing keeps it open.
  await panel.getByTestId('waypoint-description').click();
  await panel.getByRole('textbox', { name: 'Description' }).fill('Still writing');
  await page.keyboard.press('Escape'); // in the box: cancels the edit only
  await expect(panel.getByTestId('waypoint-description')).toHaveText('First stop.');
  await panel.getByTestId('waypoint-description').click();
  await panel.getByRole('textbox', { name: 'Description' }).fill('Still writing');
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(question).toContainText('Save your changes?');
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(panel.getByRole('textbox', { name: 'Description' })).toHaveValue('Still writing');

  // Save from the question saves and moves on.
  await panel.getByRole('textbox', { name: 'Description' }).fill('Finished words.');
  await panel.getByTestId('dialog-next').click();
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Stop 2 of 2')).toBeVisible();
  await expect.poll(async () => {
    const { waypoints } = await (await request.get('/api/data')).json();
    return waypoints.find((w: { id: string }) => w.id === a.id)?.description;
  }).toBe('Finished words.');
});

test('a description renders as Markdown; a click edits the raw text; a link opens a new tab without editing', async ({ page, request, context }) => {
  const raw = '**Heard words** in a list:\n\n- **id**: a number\n- text: the word\n\nSee [the docs](http://localhost:3999/docs).';
  const { label } = await addWaypoint(request, { description: raw });
  await page.goto('/');
  const panel = await show(page, label);

  const description = panel.getByTestId('waypoint-description');
  await expect(description.locator('strong').first()).toHaveText('Heard words');
  await expect(description.locator('li')).toHaveCount(2);
  await expect(description).not.toContainText('**');

  // A click on a link follows it (new tab) and does not open the editor.
  const link = description.getByRole('link', { name: 'the docs' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  const popup = context.waitForEvent('page');
  await link.click();
  (await popup).close().catch(() => {});
  await expect(panel.getByRole('textbox', { name: 'Description' })).toHaveCount(0);

  // A click on the text opens the editor holding the raw Markdown.
  await description.locator('li').first().click();
  await expect(panel.getByRole('textbox', { name: 'Description' })).toHaveValue(raw);
});
