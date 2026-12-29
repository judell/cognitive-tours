// A description on its box: the card's Show on box puts it there and Hide from box takes it off,
// each in one request and one step to undo. The box grows to hold every word, the boxes round it
// are drawn clear of it and no saved position changes; a press on the words opens the card, and a
// drag from them moves the box; it shows on every diagram the waypoint is on, and view-only.
// Requests go to a server.mjs on a scratch copy (undo.mjs's serveMap), so the map files in maps/fixture/ are left as they were.
//   declare/tests/run-verify.sh show-description

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

const toggle = "app.card.body.content.marks.onBox";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });   // …and this one on a scratch copy, saved by a server.mjs of its own
  const pristine = server.texts();
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); await drive.settleData(); };
  const writes = async () => (await drive.requests())
    .filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"))
    .map((r) => [r.path.split("/declare/api/")[1], r.body]);
  const boxes = () => page.evaluate(() => {
    const c = window.__declare.find("app").canvas, z = c.zoom;
    return Object.fromEntries(c.surface.childViews.filter((b) => b.nodeId && b.visible).map((b) => [b.nodeId,
      { x: b.x, y: b.y, w: b.width, h: b.height, words: b.words, z,
        about: b.about ? { y: b.about.y, h: b.about.height } : null,
        l: c.x + c.panX + b.x * z, t: c.y + c.panY + b.y * z }]));
  });
  const go = async (id) => { await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, id); await settle(); };
  const open = async (id) => { await page.evaluate((id) => window.__declare.find("app").openCard(id), id); await settle(); };
  const press = async (id, on) => {
    await open(id);
    expect(await drive.read(`${toggle}.label`)).toBe(on ? "Show on box" : "Hide from box");
    // The button is under a long description, so it is pressed by name, not by place.
    await page.evaluate(() => window.__declare.find("app").card.body.content.marks.onBox.onClick());
    await settle();
  };
  const clear = (all, id) => {
    const a = all[id];
    for (const [other, b] of Object.entries(all)) if (other != id)
      expect([other, Math.max(Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h)) >= 18]).toEqual([other, true]);
  };

  // The waypoint on the opening diagram with the most to say.
  const pick = await page.evaluate(() => {
    const ws = window.__declare.find("app").files.find((f) => f.diagram.id == "d-map").waypoints;
    const w = ws.reduce((m, w) => (w.description ?? "").length > (m.description ?? "").length ? w : m);
    return { id: w.id, description: w.description, silent: ws.find((v) => !v.description)?.id ?? null };
  });
  expect(pick.description.length).toBeGreaterThan(100);

  // ── 1. Shown: one write; the box holds all of it, clear of the others; nothing else is saved.
  const plain = await boxes();
  expect(plain[pick.id].about).toBe(null);
  await press(pick.id, true);
  expect(await writes()).toEqual([["set-show-description", { waypointId: pick.id, showDescription: true }]]);
  let now = await boxes(), b = now[pick.id];
  expect([b.w, b.words]).toEqual([280, pick.description]);
  expect(b.about.h).toBeGreaterThan(50);
  expect(b.h).toBeGreaterThan(b.about.y + b.about.h - 1);
  clear(now, pick.id);
  const was = JSON.parse(pristine["d-map.json"]).waypoints, saved = JSON.parse(server.texts()["d-map.json"]).waypoints;
  expect(saved).toEqual(was.map((w) => w.id == pick.id ? { ...w, showDescription: true } : w));

  // The card's buttons are inside it, whole, at every width it has, whichever words they carry.
  for (const [width, x] of [[1280, false], [1000, false], [720, false], [720, true], [360, false]]) {
    await page.setViewport({ width, height: 860 });
    if (x) await page.evaluate((id) => window.__declare.find("app").setCrossedOut(id, true), pick.id);
    await settle();
    expect([width, x, await page.evaluate(() => { const c = window.__declare.find("app").card.body.content, m = c.marks; return m.childViews.filter((v) => v.visible).every((v) => m.x + v.x + v.width <= c.width && v.y + v.height <= m.height + 0.5); })]).toEqual([width, x, true]);
  }
  await page.evaluate((id) => window.__declare.find("app").setCrossedOut(id, false), pick.id);
  await page.setViewport({ width: 1280, height: 860 });
  await settle();
  now = await boxes();
  b = now[pick.id];

  // Other words, another height, and still clear.
  const tall = b.h;
  await page.evaluate((id) => window.__declare.find("app").describe(id, "One line."), pick.id);
  await settle();
  now = await boxes();
  expect(now[pick.id].h).toBeLessThan(tall);
  clear(now, pick.id);
  await drive.key("Mod+Z");
  await settle();
  now = await boxes();
  expect(Math.abs(now[pick.id].h - tall) < 1).toBe(true);
  clear(now, pick.id);

  // ── 2. A press on the words opens the card, and a drag from them moves the box.
  await page.evaluate(() => window.__declare.find("app").closeCard());
  await page.evaluate((id) => {
    const c = window.__declare.find("app").canvas, b = c.nodeById(id);
    c.zoom = 0.8; c.panX = 60 - b.x * 0.8; c.panY = 60 - b.y * 0.8;
  }, pick.id);
  await settle();
  b = (await boxes())[pick.id];
  const at = [b.l + b.w * b.z / 2, b.t + (b.about.y + 20) * b.z];
  await page.mouse.click(...at);
  await settle();
  expect(await drive.read("app.cardId")).toBe(pick.id);
  await page.evaluate(() => window.__declare.find("app").closeCard());
  await settle();
  b = (await boxes())[pick.id];
  const from = [b.l + b.w * b.z / 2, b.t + (b.about.y + 20) * b.z];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 40, from[1] + 24, { steps: 5 });
  await page.mouse.up();
  await settle();
  const moved = (await boxes())[pick.id];
  expect([Math.abs(moved.x - b.x - 50) < 3, Math.abs(moved.y - b.y - 30) < 3]).toEqual([true, true]);
  await drive.key("Mod+Z");
  await settle();

  // ── 3. Hidden: the files and the drawing are as they were. Undo shows it again, redo hides it.
  await press(pick.id, false);
  expect((await writes()).at(-1)).toEqual(["set-show-description", { waypointId: pick.id, showDescription: false }]);
  expect(server.texts()).toEqual(pristine);
  now = await boxes();
  for (const id of Object.keys(plain)) expect([id, now[id].x, now[id].y, now[id].w, now[id].h]).toEqual([id, plain[id].x, plain[id].y, plain[id].w, plain[id].h]);
  await drive.key("Mod+Z");
  await settle();
  expect((await boxes())[pick.id].w).toBe(280);
  await drive.key("Mod+Shift+Z");
  await settle();
  expect(server.texts()).toEqual(pristine);

  // ── 4. With no description the box stays as it is.
  if (pick.silent) {
    await press(pick.silent, true);
    now = await boxes();
    expect([now[pick.silent].w, now[pick.silent].h]).toEqual([plain[pick.silent].w, plain[pick.silent].h]);
    await press(pick.silent, false);
  }

  // A neighbour saved where the grown box ends 5 short of it, as a packed one would be: kept clear.
  const reload = async () => {
    await page.reload();
    await drive.settleData();
    for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
    await settle();
  };
  const from0 = was.find((w) => w.id == pick.id).position, other = was.find((w) => w.id != pick.id).id;
  await server.post("move", { diagramId: "d-map", waypointId: other, x: from0.x, y: Math.round(from0.y + tall + 5) });
  await server.post("set-show-description", { waypointId: pick.id, showDescription: true });
  await reload();
  now = await boxes();
  expect(Math.abs(now[pick.id].h - tall) < 1).toBe(true);
  clear(now, pick.id);
  await server.post("undo");
  await server.post("undo");
  expect(server.texts()).toEqual(pristine);
  await reload();

  // ── 5. On another diagram it is on, and view-only, where the button isn't offered.
  const guest = await page.evaluate(() => {
    const fs = window.__declare.find("app").files;
    for (const f of fs) for (const a of f.appearances) {
      const w = fs.filter((g) => g != f).flatMap((g) => g.waypoints).find((w) => w.id == a.waypointId && w.description);
      if (w) return { id: w.id, on: f.diagram.id, home: fs.find((g) => g.waypoints.includes(w)).diagram.id };
    }
    return null;
  });
  if (guest) {
    await go(guest.on);
    await press(guest.id, true);
    expect((await boxes())[guest.id].w).toBe(280);
    await go(guest.home);
    expect((await boxes())[guest.id].w).toBe(280);
    await page.evaluate(() => { window.__declare.find("app").editable = false; });
    await settle();
    await open(guest.id);
    expect((await boxes())[guest.id].w).toBe(280);
    expect(await drive.read("app.card.body.content.marks.visible")).toBe(false);
  }
};
