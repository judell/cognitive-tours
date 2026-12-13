// Proof 2: the tour. Started from the Tours menu, the toolkit's StepMachine steps through "The transcription
// pipeline": forward through all 16 stops with Next, then back to the first with
// Back. At each stop, the diagram, the outlined waypoint and the card follow.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour.mjs
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/studio/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

const MAP = "d-map", POD = "d-podcast", TX = "d-1797023007774-gc8la4";
// Stop 6 lives in Alignment but appears in Transcription, so the tour stays there.
const where = [MAP, POD, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX, TX];

export default async ({ drive, expect, page }) => {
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
    await expect(page.getByText(`Stop ${i + 1} of 16`, { exact: true })).toBeVisible();
    // The whole diagram is in view and holds still: within one diagram, no pan, no zoom,
    // and the card keeps its corner. Every stop on this diagram shows its number.
    const seen = await page.evaluate(() => {
      const a = window.__declare.find("app"), c = a.canvas, z = c.zoom;
      const boxes = c.surface.childViews.filter((v) => v.visible && v.nodeId);
      const inView = boxes.every((v) => {
        const l = c.panX + v.x * z, t = c.panY + v.y * z;
        return l >= 0 && t >= 0 && l + v.width * z <= c.width && t + v.height * z <= c.height;
      });
      const numbered = boxes.filter((v) => v.stopNumber > 0 && v.badge.visible).map((v) => v.stopNumber).sort((m, n) => m - n);
      return { inView, view: [c.panX, c.panY, z, a.cardCorner].join(","), numbered };
    });
    expect(seen.inView).toBe(true);
    if (views[where[i]] == null) views[where[i]] = seen.view;
    expect(seen.view).toBe(views[where[i]]);
    expect(seen.numbered).toContain(i + 1);
    expect(seen.numbered.length).toBe(where.filter((d) => d == where[i]).length);
  };

  await drive.click("app.stack.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: /The transcription pipeline/ }).click();
  await drive.settleMotion();
  await check(0);
  for (let i = 1; i < 16; i++) {
    await drive.click('app.card.stepper."Next ›"');
    await drive.settleMotion();
    await check(i);
  }
  expect(await drive.read("app.tour.actionEnabled")).toBe(false);   // Next stops at the end

  for (let i = 14; i >= 0; i--) {
    await drive.click('app.card.stepper."‹ Back"');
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
