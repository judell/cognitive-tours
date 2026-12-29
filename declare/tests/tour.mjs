// Proof 2: the tour. Started from the Tours menu, the toolkit's StepMachine steps through "The transcription
// pipeline": forward through all 16 stops with Next, then back to the first with
// Back. At each stop, the diagram, the outlined waypoint, the card and the URL follow; a URL
// naming a stop opens the tour there, and Back and Forward step through it.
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
    await expect.text("app.card.header.stepper.count", `${i + 1} of 16`);
    // The URL names the stop: diagram, tour, stop number (Dec 13).
    expect(await drive.read("app.location.address")).toBe(`${where[i]}/${await drive.read("app.tourId")}/${i + 1}`);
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
      const numbered = c.surface.childViews.filter((v) => v.badge && v.visible && v.box.visible).map((v) => v.stop).sort((m, n) => m - n);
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
  // It waits at stop 1 (Dec 18): the diagram with no card, Next pulsing and saying what it does.
  const labelOf = (id) => page.evaluate((id) => window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id).label, id);
  const waits = async () => {
    const tid = await drive.read("app.tourId");
    expect([await drive.read("app.touring"), await drive.read("app.waiting"), await drive.read("app.card.visible"), await drive.read("app.tour.stepIndex"), await drive.read("app.location.address")])
      .toEqual([true, true, false, 0, `${where[0]}/${tid}/1`]);
    expect([await drive.read("app.tools.next.ring.visible"), await drive.read("app.tools.next.ring.beat.running")]).toEqual([true, true]);
    expect(await drive.read("app.tools.next.tooltipLabel")).toBe("Start the tour: " + await labelOf(stops[0]));
    expect(await drive.read("app.tools.next.disabled")).toBe(false);
  };
  const started = async () => {
    expect([await drive.read("app.waiting"), await drive.read("app.tools.next.ring.visible"), await drive.read("app.tools.next.ring.beat.running")]).toEqual([false, false, false]);
    await check(0);
  };
  await waits();
  await drive.click("app.tools.next");   // the first press shows stop 1
  await drive.settleMotion();
  await started();
  // Prev and Next are arrows named Prev and Next, each telling its neighbour's title; the count
  // reads "1 of 16", said "Stop 1 of 16".
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prev", exact: true })).toBeVisible();
  expect(await drive.read("app.tools.next.tooltipLabel")).toBe(await labelOf(stops[1]));
  expect(await drive.read("app.tools.prev.tooltipLabel")).toBe("");
  expect(await drive.read("app.tools.prev.disabled")).toBe(true);
  expect(await drive.read("app.card.header.stepper.count.accessibilityLabel")).toBe("Stop 1 of 16");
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
  const tid = await drive.read("app.tourId");
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(false);
  expect(await drive.read("app.card.visible")).toBe(false);
  // Ending the tour takes the stop out of the URL.
  expect(await drive.read("app.location.address")).toBe(where[1]);

  // A URL that names a stop opens the tour there: a reload, or a link handed to someone.
  const openAt = async (hash) => {
    const url = new URL(page.url());
    url.hash = hash;
    await page.goto("about:blank");
    await page.goto(url.toString());
    await drive.settleData();
    for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
    await drive.settleMotion();
  };
  await openAt(`#${TX}/${tid}/7`);
  expect(await drive.read("app.touring")).toBe(true);
  await check(6);
  // Back and Forward step through the tour too.
  await drive.click("app.tools.next");
  await drive.settleMotion();
  await check(7);
  await page.goBack();
  await drive.settleMotion();
  await check(6);
  await page.goForward();
  await drive.settleMotion();
  await check(7);

  // A URL that names stop 1 waits too. → starts it, and so does the stop's box; a press on the
  // diagram leaves it waiting, a waypoint off the tour can be read meanwhile, Escape ends it.
  const first = `#${where[0]}/${tid}/1`;
  await openAt(first);
  await waits();
  await drive.key("ArrowRight");
  await drive.settleMotion();
  await started();
  await drive.key("ArrowRight");
  await drive.settleMotion();
  await check(1);
  await page.goBack();                    // stop 1 again, already started
  await drive.settleMotion();
  await check(0);
  await openAt(first);
  await page.evaluate(() => { const c = window.__declare.find("app").canvas; c.onClick({ x: 3, y: c.height - 3, shift: false }); });
  await drive.settleMotion();
  await waits();
  const off = await page.evaluate((on) => window.__declare.find("app").shown.value.waypoints.find((w) => !on.includes(w.id)).id, stops);
  await drive.call("app", "openCard", off);
  await drive.settleMotion();
  expect([await drive.read("app.previewing"), (await drive.read("app.cardShown")).id]).toEqual([true, off]);
  await drive.key("Escape");
  await drive.settleMotion();
  await waits();
  await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).onClick({ shift: false }), stops[0]);
  await drive.settleMotion();
  await started();
  await openAt(first);
  await drive.key("Escape");
  await drive.settleMotion();
  expect([await drive.read("app.touring"), await drive.read("app.waiting"), await drive.read("app.location.address")]).toEqual([false, false, where[0]]);

  // Less motion: Next is marked, and still.
  const motion = (value) => page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value }]);
  await motion("reduce");
  await openAt(first);
  expect([await drive.read("app.waiting"), await drive.read("app.tools.next.lit"), await drive.read("app.tools.next.ring.visible"), await drive.read("app.tools.next.ring.beat.running")]).toEqual([true, true, false, false]);
  await motion("no-preference");

  // A tour or stop that isn't there opens the bare diagram, with no tour.
  for (const bad of [`#${TX}/t-no-such-tour/3`, `#${TX}/${tid}/99`, `#${TX}/${tid}/0`]) {
    await openAt(bad);
    expect(await drive.read("app.touring")).toBe(false);
    expect(await drive.read("app.location.address")).toBe(TX);
    expect(await drive.read("app.diagramId")).toBe(TX);
  }
};
