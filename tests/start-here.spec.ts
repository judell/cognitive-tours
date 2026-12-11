import { test, expect } from '@playwright/test';
import { keepPositions } from './keep-positions';

keepPositions(test);

// The first-visit walkthrough, opened again from the header's **Intro** button
// (app/components/StartHere.tsx; it was called "Start here" until Dec 7).

test.describe('Start here walkthrough', () => {
  test('opens on a first visit, steps through, and not again after Done', async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('dialog', { name: 'Intro', exact: true });
    await expect(card).toBeVisible();
    await expect(card).toContainText('The map');
    await expect(card).toContainText('1 of 4');
    await expect(page.getByTestId('start-here-highlight')).toBeVisible();

    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Tours');

    // Step 3 selects the first tour so the Start here arrow is on screen (and rings it).
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Step through a tour');
    await expect(page.getByTestId('start-here-arrow')).toBeVisible();
    await expect(page.locator('#tour-select')).not.toHaveValue('');

    await card.getByRole('button', { name: 'Back' }).click();
    await expect(card).toContainText('2 of 4');
    await card.getByRole('button', { name: 'Next' }).click();
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Make your own');
    await card.getByRole('button', { name: 'Done' }).click();
    await expect(card).toHaveCount(0);
    // The tour it selected is left selected, ready to read.
    await expect(page.getByTestId('start-here-arrow')).toBeVisible();
    await expect(page.locator('#tour-select')).not.toHaveValue('');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Intro', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Intro', exact: true })).toHaveCount(0);
  });

  test('Skip closes it, and the header button replays it', async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('dialog', { name: 'Intro', exact: true });
    await card.getByRole('button', { name: 'Skip' }).click();
    await expect(card).toHaveCount(0);

    await page.getByRole('button', { name: 'Intro', exact: true }).click();
    await expect(card).toContainText('1 of 4');
  });

  test('Escape closes it without leaving an active tour', async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('dialog', { name: 'Intro', exact: true });
    await card.getByRole('button', { name: 'Next' }).click();
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByTestId('start-here-arrow')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(page.getByTestId('start-here-arrow')).toBeVisible();
    await expect(page.locator('#tour-select')).not.toHaveValue('');
  });

  test('on an empty map it has two steps and skips the tour ones', async ({ page }) => {
    await page.route('**/api/data', route =>
      route.fulfill({ json: { waypoints: [], edges: [], tours: [] } }),
    );
    await page.goto('/');
    const card = page.getByRole('dialog', { name: 'Intro', exact: true });
    await expect(card).toContainText('This map is empty');
    await expect(card).toContainText('1 of 2');
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText('Or start from a draft');
    await card.getByRole('button', { name: 'Done' }).click();
    await expect(card).toHaveCount(0);
  });
});
