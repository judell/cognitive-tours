import { expect, type Page } from '@playwright/test';

/** The map's current zoom, from the viewport's transform. */
export async function mapScale(page: Page): Promise<number> {
  const style = (await page.locator('.react-flow__viewport').getAttribute('style'))!;
  return Number(style.match(/scale\(([\d.]+)\)/)![1]);
}

/** Wait until the map has stopped moving (fits and pans animate). */
export async function mapSettled(page: Page) {
  const style = () => page.locator('.react-flow__viewport').getAttribute('style');
  let last = await style();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const now = await style();
    if (now === last) return;
    last = now;
  }
}

/**
 * Centre a waypoint in the map and zoom in on it until it is drawn at least
 * full size (zoom 1): a drag on empty canvas pans it to the middle, then the
 * mouse wheel zooms about the middle. The map fits the whole diagram, which
 * other suites running alongside may have spread wide; this is how a test
 * gets a readable, clickable node with room around it (the search box did
 * this until Dec 11, `minimal-only`). Call it with no card open: the drag
 * ends with a click on the canvas.
 */
export async function zoomTo(page: Page, label: string) {
  const node = page.locator('.react-flow__node', { hasText: label }).first();
  await expect(node).toBeVisible();
  await mapSettled(page);
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  const mid = { x: pane.x + pane.width / 2, y: pane.y + pane.height / 2 };

  // Pan: from a spot of empty canvas, by the node's offset from the middle.
  const b = (await node.boundingBox())!;
  const delta = { x: mid.x - (b.x + b.width / 2), y: mid.y - (b.y + b.height / 2) };
  const start = await page.evaluate(({ pane, delta }) => {
    const inside = (x: number, y: number) =>
      x > pane.x + 10 && x < pane.x + pane.width - 10 && y > pane.y + 10 && y < pane.y + pane.height - 10;
    for (let fy = 0.1; fy < 0.95; fy += 0.05) {
      for (let fx = 0.1; fx < 0.95; fx += 0.05) {
        const x = pane.x + pane.width * fx;
        const y = pane.y + pane.height * fy;
        if (!inside(x + delta.x, y + delta.y)) continue;
        if (document.elementFromPoint(x, y)?.classList.contains('react-flow__pane')) return { x, y };
      }
    }
    return null;
  }, { pane, delta });
  if (start && Math.hypot(delta.x, delta.y) > 4) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + delta.x / 2, start.y + delta.y / 2, { steps: 5 });
    await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 5 });
    await page.mouse.up();
    await mapSettled(page);
  }

  // Zoom about the middle; d3-zoom: a wheel step of -500 doubles the zoom.
  for (let i = 0; i < 20; i++) {
    const k = await mapScale(page);
    if (k >= 1) break;
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.wheel(0, -Math.min(500, Math.max(60, Math.log2(1.05 / k) * 500)));
    await page.waitForTimeout(120);
  }
  await mapSettled(page);
  expect(await mapScale(page)).toBeGreaterThanOrEqual(1);
  // Off the node again, so nothing is left hovered.
  await page.mouse.move(pane.x + 2, pane.y + 2);
}
