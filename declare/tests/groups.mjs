// Boxes packed together stay as they were packed. Five boxes dragged edge to edge keep their gaps
// after a reload, at five window widths and view-only, with every other box clear of them; so
// they do when the group is changed in a window that reshapes the drawing. Two boxes saved on top of
// each other are drawn apart, and when one is dropped against the other both are saved as drawn, in
// one write that one Undo takes back byte for byte. On a tour, no box covers a packed box's number. Pointer and keys are real.
// Requests go to a server.mjs on a scratch copy (undo.mjs's serveMap), so the map files in maps/fixture/ are left as they were.
//   declare/tests/run-verify.sh groups

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); await drive.settleData(); };
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"))
    .map((r) => [r.path.split("/declare/api/")[1], r.body]);
  const boxes = () => page.evaluate(() => {
    const c = window.__declare.find("app").canvas, z = c.zoom;
    return Object.fromEntries(c.surface.childViews.filter((b) => b.nodeId && b.visible).map((b) => [b.nodeId,
      { x: b.x, y: b.y, w: b.width, h: b.height, l: c.x + c.panX + b.x * z, t: c.y + c.panY + b.y * z, z }]));
  });
  const size = async (width, height) => { await page.setViewport({ width, height }); await settle(); };
  const reload = async () => {
    await page.reload();
    await drive.settleData();
    for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
    await settle();
  };
  // The view far enough out that a box can be dropped at (x, y) of the drawing, with room round it.
  const show = async (x, y) => {
    await page.evaluate((x, y) => { const c = window.__declare.find("app").canvas; c.zoom = 0.4; c.panX = c.width * 0.6 - x * 0.4; c.panY = c.height * 0.35 - y * 0.4; }, x, y);
    await settle();
  };
  // Drag a box, by its corner, to (x, y) of the drawing.
  const put = async (id, x, y) => {
    const b = (await boxes())[id], at = [b.l + 6, b.t + 5];
    await page.mouse.move(...at);
    await page.mouse.down();
    await page.mouse.move(at[0] + (x - b.x) * b.z, at[1] + (y - b.y) * b.z, { steps: 6 });
    await page.mouse.up();
    await settle();
    const now = (await boxes())[id];
    expect([id, Math.abs(now.x - x) < 3, Math.abs(now.y - y) < 3]).toEqual([id, true, true]);
  };
  const room = (a, b) => [Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h)];
  // Each box's place from the group's first, as drawn.
  const shape = async (ids) => { const b = await boxes(); return ids.map((id) => [b[id].x - b[ids[0]].x, b[id].y - b[ids[0]].y]); };
  const same = async (ids, want, where) => {
    const got = await shape(ids);
    for (const [i, id] of ids.entries()) expect([where, id, Math.abs(got[i][0] - want[i][0]) < 1.5, Math.abs(got[i][1] - want[i][1]) < 1.5]).toEqual([where, id, true, true]);
    const b = await boxes();
    for (const id of Object.keys(b)) if (!ids.includes(id)) for (const m of ids)
      expect([where, id, m, Math.max(...room(b[id], b[m])) >= 18]).toEqual([where, id, m, true]);
  };

  // ── 1. Five boxes, packed as Jon's were: two columns, a few units or nothing between them.
  await size(1280, 860);
  let b = await boxes();
  const home = (await page.evaluate(() => window.__declare.find("app").files.find((f) => f.diagram.id == "d-map").waypoints.map((w) => w.id)));
  const five = home.slice(0, 5), [P, Q, R, T, U] = five;
  const X = Math.max(...Object.values(b).map((v) => v.x + v.w)) + 150, Y = Math.min(...Object.values(b).map((v) => v.y));
  await show(X, Y);
  await put(P, X, Y);
  await put(Q, X + b[P].w, Y + 4);
  b = await boxes();
  await put(R, b[P].x - 5, b[P].y + b[P].h + 2);
  await put(T, b[Q].x + 1, b[Q].y + b[Q].h);
  b = await boxes();
  await put(U, b[T].x - 4, b[T].y + b[T].h + 5);
  const packed = await shape(five);
  await reload();
  await same(five, packed, "reloaded");
  const scales = [];
  for (const [w, h] of [[1600, 1000], [1900, 800], [900, 1000], [600, 900], [400, 800]]) {
    await size(w, h);
    await same(five, packed, w + " px");
    scales.push(await page.evaluate(() => { const a = window.__declare.find("app"); return a.arrangeSx != 1 || a.arrangeSy != 1; }));
  }
  expect(scales).toContain(true);          // some of them reshape the drawing, so this says something
  // As a reader sees it.
  await page.evaluate(() => { window.__declare.find("app").editable = false; });
  await size(1280, 860);
  await same(five, packed, "view only");

  // ── 2. The group changed where the drawing is reshaped: a box taken out and put back on another
  //       side of it. What a reload draws is what was on the screen.
  await size(800, 1100);
  await reload();
  const k = await page.evaluate(() => { const a = window.__declare.find("app"); return [a.editable, a.arrangeSx, a.arrangeSy]; });
  expect([k[0], k[1] != 1 || k[2] != 1]).toEqual([true, true]);
  b = await boxes();
  await show(b[P].x, b[P].y);
  await put(U, b[R].x + 3, b[R].y + b[R].h + 1);
  const again = await shape(five);
  await reload();
  await same(five, again, "reshaped");
  for (const [w, h] of [[1280, 860], [1900, 800], [400, 800]]) { await size(w, h); await same(five, again, "reshaped, then " + w + " px"); }

  // ── 3. Two boxes saved on top of each other are drawn apart. One dropped against the other: both
  //       are saved as drawn, together, and one Undo takes it back.
  await size(1280, 860);
  const [A, B] = home.slice(5, 7);
  b = await boxes();
  const low = Math.max(...Object.values(b).map((v) => v.y + v.h)) + 300;
  expect((await server.post("move-many", { diagramId: "d-map", moves: [{ waypointId: A, x: 0, y: low }, { waypointId: B, x: 30, y: low + 20 }] })).ok).toBe(true);
  await reload();
  b = await boxes();
  expect(Math.max(...room(b[A], b[B]))).toBeGreaterThanOrEqual(18);
  const was = server.texts(), n = (await writes()).length;
  await show(b[B].x, b[B].y);
  await put(A, b[B].x + b[B].w + 2, b[B].y);
  const sent = (await writes()).slice(n);
  expect(sent.map(([route, body]) => [route, body.moves.map((m) => m.waypointId).sort()])).toEqual([["move-many", [A, B].sort()]]);
  const pair = await shape([B, A]);
  await reload();
  await same([B, A], pair, "pushed, then packed");
  await same(five, again, "the other group");
  await page.keyboard.down("Meta");
  await page.keyboard.press("z");
  await page.keyboard.up("Meta");
  await settle();
  expect(server.texts()).toEqual(was);
  expect(await drive.read("app.save.failed")).toBe(false);

  // ── 4. On a tour of the packed five, every number is drawn after every box and link, at its box's
  //       top right corner; it goes with the box when that is dragged, and a press on it is its box's.
  await page.evaluate((ids) => {                             // on the page only
    const a = window.__declare.find("app"), i = a.files.findIndex((f) => f.diagram.id == "d-map");
    a.atlas.set(["files", i, "tours"], [...(a.files[i].tours ?? []), { id: "t-packed", name: "Packed", diagramId: "d-map", stops: ids.map((waypointId) => ({ waypointId })) }]);
    a.startTour("t-packed");
  }, five);
  await settle();
  const numbers = () => page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.canvas, z = c.zoom, kids = c.surface.childViews, on = kids.filter((v) => v.badge && v.visible);
    return { under: Math.max(...kids.map((v, i) => (v.nodeId || v.edgeId) ? i : -1)) < Math.min(...on.map((v) => kids.indexOf(v))),
      at: Object.fromEntries(on.map((v) => {
        const x = v.x + v.badge.x + 12, y = v.y + v.badge.y + 12, b = v.box;
        return [b.nodeId, { stop: v.stop, corner: [Math.round(x - b.x - b.width), Math.round(y - b.y)], l: c.x + c.panX + x * z, t: c.y + c.panY + y * z, z }];
      })) };
  });
  const stops = { [P]: 1, [Q]: 2, [R]: 3, [T]: 4, [U]: 5 };
  const right = async () => {
    const n = await numbers();
    expect(n.under).toBe(true);
    expect(Object.fromEntries(Object.entries(n.at).map(([id, v]) => [id, v.stop]))).toEqual(stops);
    for (const v of Object.values(n.at)) expect(v.corner).toEqual([-2, 2]);
    return n.at;
  };
  await right();
  b = await boxes();
  await show(b[P].x, b[P].y);
  await put(Q, b[Q].x + 40, b[Q].y);                         // and its number with it
  const at = await right();
  await page.mouse.click(at[T].l - 4 * at[T].z, at[T].t + 4 * at[T].z);
  await settle();
  expect(await drive.read("app.tour.stepId")).toBe(T);
  await right();
};
