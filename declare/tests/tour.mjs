// Proof 2: the tour. Started from the Tours menu, the toolkit's StepMachine steps through "The transcription
// pipeline": forward through all 16 stops with Next, then back to the first with
// Back. At each stop, the diagram, the outlined waypoint and the card follow.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour.mjs
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/fixture/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

const MAP = "d-map", POD = "d-podcast", TX = "d-1797023007774-gc8la4";
// Stop 6 lives in Alignment but appears in Transcription, so the tour stays there.
const where = [MAP, POD, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX];

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  const stops = (await drive.read("app.tourRecord")).stops.map((s) => s.waypointId);
  expect(stops.length).toBe(16);

  const views = {};   // per diagram: pan, zoom and card corner as first seen
  const check = async (i) => {
    expect(await drive.read("app.tour.stepIndex")).toBe(i);
    expect(await drive.read("app.diagramId")).toBe(where[i]);
    expect(await drive.read("app.tour.stepId")).toBe(stops[i]);
    expect((await drive.read("app.cardShown")).id).toBe(stops[i]);
    expect(await drive.read("app.card.visible")).toBe(true);
    await expect.text("app.card.stepper.count", `${i + 1} of 16`);
    // The whole diagram is in view and holds still: within one diagram, no pan, no zoom.
    // The card moves from stop to stop, beside each, and never covers the current stop
    // (Dec 13). Every stop on this diagram
    // shows its number.
    const seen = await page.evaluate(() => {
      const a = window.__declare.find("app"), c = a.canvas, z = c.zoom;
      const boxes = c.surface.childViews.filter((v) => v.visible && v.nodeId);
      const inView = boxes.every((v) => {
        const l = c.panX + v.x * z, t = c.panY + v.y * z;
        return l >= 0 && t >= 0 && l + v.width * z <= c.width && t + v.height * z <= c.height;
      });
      const numbered = boxes.filter((v) => v.stopNumber > 0 && v.badge.visible).map((v) => v.stopNumber).sort((m, n) => m - n);
      const cur = boxes.find((v) => v.nodeId == a.tour.stepId), k = a.card;
      const l = c.x + c.panX + cur.x * z, t = c.y + c.panY + cur.y * z;
      const covers = Math.min(k.x + k.width, l + cur.width * z) > Math.max(k.x, l)
        && Math.min(k.y + k.height, t + cur.height * z) > Math.max(k.y, t);
      return { inView, view: [c.panX, c.panY, z].join(","), numbered, covers };
    });
    expect(seen.inView).toBe(true);
    expect(seen.covers).toBe(false);
    if (views[where[i]] == null) views[where[i]] = seen.view;
    expect(seen.view).toBe(views[where[i]]);
    expect(seen.numbered).toContain(i + 1);
    expect(seen.numbered.length).toBe(where.filter((d) => d == where[i]).length);
  };

  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: /The transcription pipeline/ }).click();
  await drive.settleMotion();
  await check(0);
  // Prev and Next are arrows named Prev and Next, each telling its neighbour's title; the count
  // reads "1 of 16", said "Stop 1 of 16".
  const labelOf = (id) => page.evaluate((id) => window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id).label, id);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prev", exact: true })).toBeVisible();
  expect(await drive.read("app.tools.next.tooltipLabel")).toBe(await labelOf(stops[1]));
  expect(await drive.read("app.tools.prev.tooltipLabel")).toBe("");
  expect(await drive.read("app.tools.prev.disabled")).toBe(true);
  expect(await drive.read("app.card.stepper.count.accessibilityLabel")).toBe("Stop 1 of 16");
  for (let i = 1; i < 16; i++) {
    await drive.click("app.tools.next");
    await drive.settleMotion();
    await check(i);
  }
  expect(await drive.read("app.tour.actionEnabled")).toBe(false);   // Next stops at the end

  for (let i = 14; i >= 0; i--) {
    await drive.click("app.tools.prev");
    await drive.settleMotion();
    await check(i);
  }

  // The arrow keys step too; Escape ends the tour.
  await drive.key("ArrowRight");
  await drive.settleMotion();
  await check(1);
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(false);
  expect(await drive.read("app.card.visible")).toBe(false);
};
