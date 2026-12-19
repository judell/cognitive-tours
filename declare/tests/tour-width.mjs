// Proof: a tour at any width (Dec 14). At 360, 600, 768, 1024 and 1280 px the fixture tour
// ("The transcription pipeline", 16 stops) is stepped with ArrowRight from the first stop to
// the last. At every stop the card is inside the window and not over the stop's box, the box is
// inside the canvas, the zoom is no smaller than 0.75, and under 720 px the card is docked
// under the map (its top at or below the canvas's bottom). Where the diagram is larger than the
// canvas its edge stays at the canvas's edge (no blank canvas beyond it). The diagram is
// reshaped to the window, never written: the walk sends no request. Then the editor at 414 px:
// a drag moves the stored position by the drag's travel scaled back to the stored layout, and
// a double-click adds a waypoint under the point, at its stored place.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour-width.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/fixture/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

const TOUR = "t-1797040600200-wdlife", STOPS = 16;
const SIZES = { 360: 740, 600: 960, 768: 1024, 1024: 768, 1280: 800 };
const PODCAST = "w-1796923299565-zggpbh";
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  const ready = async () => {
    await drive.settleData();
    for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
    await drive.settleMotion();
  };
  // The layout at this stop, in window coordinates.
  const seen = () => page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.canvas, z = c.zoom, k = a.card;
    const boxes = c.surface.childViews.filter((v) => v.visible && v.nodeId);
    const rect = (v) => { const l = c.x + c.panX + v.x * z, t = c.y + c.panY + v.y * z; return { l, t, r: l + v.width * z, b: t + v.height * z }; };
    const cur = rect(boxes.find((v) => v.nodeId == a.tour.stepId));
    const card = { l: k.x, t: k.y, r: k.x + k.width, b: k.y + k.height };
    const covers = Math.min(card.r, cur.r) > Math.max(card.l, cur.l) && Math.min(card.b, cur.b) > Math.max(card.t, cur.t);
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const v of c.surface.childViews) { if (!v.visible) continue; const q = rect(v); l = Math.min(l, q.l); t = Math.min(t, q.t); r = Math.max(r, q.r); b = Math.max(b, q.b); }
    const tightX = r - l <= c.width - 64 || (l <= c.x + 33 && r >= c.x + c.width - 33);
    const tightY = b - t <= c.height - 64 || (t <= c.y + 33 && b >= c.y + c.height - 33);
    return {
      stop: a.tour.stepIndex + 1, zoom: z, sideDock: a.sideDock, width: a.width,
      cardIn: card.l >= 0 && card.t >= 0 && card.r <= a.width + 0.5 && card.b <= a.height + 0.5,
      covers, boxIn: cur.l >= c.x && cur.t >= c.y && cur.r <= c.x + c.width && cur.b <= c.y + c.height,
      docked: k.y >= c.y + c.height, tight: tightX && tightY,
    };
  });

  const n0 = (await writes()).length;
  for (const [w, h] of Object.entries(SIZES).map(([w, h]) => [Number(w), h])) {
    await page.setViewport({ width: w, height: h });
    const url = new URL(page.url());
    url.hash = `#d-map/${TOUR}/1`;
    await page.goto("about:blank");
    await page.goto(url.toString());
    await ready();
    expect(await drive.read("app.touring")).toBe(true);
    await drive.key("ArrowRight");   // the first press shows stop 1
    await drive.settleMotion();
    for (let i = 1; i <= STOPS; i++) {
      const s = await seen();
      const at = `${w} px, stop ${i}`;
      expect([at, s.stop]).toEqual([at, i]);
      expect([at, s.width]).toEqual([at, w]);
      expect([at, "card inside the window", s.cardIn]).toEqual([at, "card inside the window", true]);
      expect([at, "card over the stop", s.covers]).toEqual([at, "card over the stop", false]);
      expect([at, "stop inside the canvas", s.boxIn]).toEqual([at, "stop inside the canvas", true]);
      expect([at, "diagram against the canvas's edge", s.tight]).toEqual([at, "diagram against the canvas's edge", true]);
      expect(s.zoom).toBeGreaterThanOrEqual(0.75 - 1e-9);
      expect([at, "docked", s.sideDock, s.docked]).toEqual([at, "docked", w >= 720, w < 720]);
      if (i < STOPS) { await drive.key("ArrowRight"); await drive.settleMotion(); }
    }
  }
  expect((await writes()).length).toBe(n0);   // a walk writes nothing

  // The editor at a phone's width. The arrangement stretches or squeezes the stored layout
  // (arrangeSx, arrangeSy); a drag of 60 × 30 px on the screen leaves the stored position where the
  // box is drawn, scaled back through the arrangement, and the move request carries the stored
  // position.
  await page.setViewport({ width: 414, height: 896 });
  await drive.settleMotion();
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(false);
  await drive.click('app.top.crumbs."Overview"');
  await ready();
  expect(await drive.read("app.diagramId")).toBe("d-map");
  const scale = await page.evaluate(() => { const a = window.__declare.find("app"); return { sx: a.arrangeSx, sy: a.arrangeSy, z: a.canvas.zoom }; });
  expect(scale.sx).toBeGreaterThan(0);
  expect(scale.sy).toBeGreaterThan(0);
  const stored = (id) => page.evaluate((id) => { const b = window.__declare.find("app").canvas.nodeById(id); return { x: b.pos.x, y: b.pos.y, drawnX: b.x, drawnY: b.y }; }, id);
  const start = await stored(PODCAST);
  await drive.drag(podcast, 60, 30);
  await drive.settleData();
  await drive.settleMotion();
  const moved = await stored(PODCAST);
  // It is saved where it is drawn: the travel, and whatever it had been pushed aside by (Dec 19).
  expect(Math.abs(moved.drawnX - start.drawnX - 60 / scale.z)).toBeLessThan(1);
  expect(Math.abs(moved.drawnY - start.drawnY - 30 / scale.z)).toBeLessThan(1);
  const off = [Math.abs(moved.x - moved.drawnX / scale.sx), Math.abs(moved.y - moved.drawnY / scale.sy)];
  // Or a few units from there, when just there it would be saved as packed against a box it is
  // drawn clear of (clearOf(), groups.mjs).
  const joins = await page.evaluate((id) => {
    const a = window.__declare.find("app"), bs = a.boxesShown(), me = bs.find((b) => b.nodeId == id);
    const at = { x: me.x / a.arrangeSx, y: me.y / a.arrangeSy, width: me.width, height: me.height };
    return bs.some((b) => b != me && a.isTight(at, a.storedArea(b)) && !a.isTight(me, b) && !a.isTight(a.storedArea(me), a.storedArea(b)));
  }, PODCAST);
  expect([off, Math.max(...off) < (joins ? 19 : 1.5)]).toEqual([off, true]);
  let sent = await writes();
  expect(sent.length).toBe(n0 + 1);
  expect(sent[n0].path.endsWith("/declare/api/move")).toBe(true);
  const { ends: _, ...move } = sent[n0].body;   // and the ends it gives the box's links (links.mjs, link-curves.mjs)
  expect(move).toEqual({ diagramId: "d-map", waypointId: PODCAST, x: moved.x, y: moved.y });
  // A double-click adds a box under the point: centred there, 30 px up, at the stored place of
  // that. (The box's drawn place is checked no further: a box added at the edge can change the
  // reshaping picked for the window, which moves the whole drawn layout.)
  await drive.key("Escape");
  await drive.settleMotion();
  const view = await page.evaluate(() => { const c = window.__declare.find("app").canvas; return { panX: c.panX, panY: c.panY, zoom: c.zoom }; });
  await drive.dblclick("app.canvas", 40, 40);
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(n0 + 2);
  expect(sent[n0 + 1].path.endsWith("/declare/api/add-waypoint")).toBe(true);
  const made = sent[n0 + 1].body;
  const box = await page.evaluate((id) => { const b = window.__declare.find("app").canvas.nodeById(id); return { width: b.width }; }, made.id);
  const dx = (40 - view.panX) / view.zoom, dy = (40 - view.panY) / view.zoom;   // the point, in the drawn layout
  expect(Math.abs(made.position.x - (dx - box.width / 2) / scale.sx)).toBeLessThan(1);
  expect(Math.abs(made.position.y - (dy - 30) / scale.sy)).toBeLessThan(1);
  expect(await drive.read("app.cardId")).toBe(made.id);
  // Its card docks under the map, inside the window.
  const k = await page.evaluate(() => { const a = window.__declare.find("app"), k = a.card, c = a.canvas; return { docked: k.y >= c.y + c.height, inWindow: k.y + k.height <= a.height + 0.5 && k.x >= 0 && k.x + k.width <= a.width + 0.5 }; });
  expect(k).toEqual({ docked: true, inWindow: true });
};
