import { expect, type Page } from '@playwright/test';

/**
 * Select a tour by name from the map's Tours menu (the only tour selector
 * since Dec 11, `minimal-only`), or end the tour with `null` (None).
 */
export async function pickTour(page: Page, name: string | null) {
  await page.getByTestId('tour-menu').click();
  const menu = page.getByTestId('tour-menu-popover');
  await expect(menu).toBeVisible();
  if (name === null) await menu.locator('[data-tour-id=""]').click();
  else await menu.locator(`[data-testid="tour-menu-item"][title=${JSON.stringify(name)}]`).first().click();
  await expect(menu).toHaveCount(0);
}

/** A tour is active (its name heads the map), optionally a given one. */
export async function expectTourActive(page: Page, name?: string) {
  const heading = page.locator('#tour-header-name');
  if (name === undefined) await expect(heading).toHaveCount(1);
  else await expect(heading).toHaveText(name);
}
