// Selecting several waypoints. Shift-click adds a box or takes it out; Shift-drag on the empty
// diagram selects the boxes its rectangle touches and doesn't pan, and a plain drag still pans;
// each has a ring, and with two or more a bar offers Delete and Clear and no card opens. Dragging
// one moves them all in one request, each stored position as a single drag's would be, at home and
// shown from elsewhere; Escape takes it back. Delete, in the bar or on the keyboard (not while a
// field is typed in), is one request, and one Undo brings back everything. The selection ends on
// a click, Escape, a card or another diagram, and loses a box deleted elsewhere. A view-only map
// and a tour being read don't offer it. Pointer and keys are real.
// Requests go to a server.mjs on a scratch copy (undo.mjs's serveMap), so the map files in maps/fixture/ are left as they were.
//   declare/tests/run-verify.sh select

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

const PODCAST = "w-1796923299565-zggpbh", TX = "d-1797023007774-gc8la4", ALIGN = "w-1796856716962-6k7kgw";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });   // …and this one on a scratch copy, saved by a server.mjs of its own
  // As much diagram as these steps were laid out for, with the message line under it, so that the
  // card opened in 2 doesn't lie over the box clicked next.
  await page.setViewport({ width: 1280, height: 828 });
  await drive.settleMotion();
  const writes = async () => (await drive.requests())
    .filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"))
    .map((r) => [r.path.split("/declare/api/")[1], r.body]);
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); await drive.settleData(); };
  const files = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__declare.find("app").files)));
  const chosen = async () => [...(await drive.read("app.chosen"))].sort();
  const sorted = (...ids) => [...ids].sort();
  const view = () => page.evaluate(() => { const c = window.__declare.find("app").canvas; return [c.panX, c.panY, c.zoom]; });
  // Every box drawn: where it is on the page, in the drawing and in the file.
  const boxes = () => page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.canvas, z = c.zoom;
    return Object.fromEntries(c.surface.childViews.filter((b) => b.nodeId && b.visible).map((b) => [b.nodeId, {
      l: c.x + c.panX + b.x * z, t: c.y + c.panY + b.y * z, r: c.x + c.panX + (b.x + b.width) * z, b: c.y + c.panY + (b.y + b.height) * z,
      x: b.x, y: b.y, pos: { x: b.pos.x, y: b.pos.y }, ring: b.chosen && b.stroke.width == 4 }]));
  });
  const scale = () => page.evaluate(() => { const a = window.__declare.find("app"); return { z: a.canvas.zoom, sx: a.arrangeSx, sy: a.arrangeSy }; });
  const canvas = () => page.evaluate(() => { const c = window.__declare.find("app").canvas; return { l: c.x, t: c.y, r: c.x + c.width, b: c.y + c.height }; });
  const spot = async (id) => { const b = (await boxes())[id]; return [b.l + 14, b.t + 10]; };   // clear of a door's arrow
  const click = async (id, { shift = false } = {}) => {
    const [x, y] = await spot(id);
    if (shift) await page.keyboard.down("Shift");
    await page.mouse.click(x, y);
    if (shift) await page.keyboard.up("Shift");
    await settle();
  };
  const drag = async ([x, y], [dx, dy], { shift = false, during = null, cancel = false } = {}) => {
    if (shift) await page.keyboard.down("Shift");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    if (during) await during();
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    if (shift) await page.keyboard.up("Shift");
    await settle();
  };
  // A point of the diagram with nothing on it or on the links near it.
  const empty = () => page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.canvas, z = c.zoom;
    const kids = c.surface.childViews.filter((v) => v.visible);
    for (let y = c.height - 6; y > 60; y -= 6) for (let x = 6; x < c.width - 6; x += 6) {
      const px = (x - c.panX) / z, py = (y - c.panY) / z, m = 12 / z;
      if (!kids.some((v) => px > v.x - m && px < v.x + v.width + m && py > v.y - m && py < v.y + v.height + m)) return [c.x + x, c.y + y];
    }
    return null;
  });
  const go = async (id) => { await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, id); await settle(); };
  const bar = () => drive.read("app.chosenBar.visible");
  const undoable = async () => (await drive.read("app.edits")).filter((e) => !e.undone).length;   // a new edit drops the undone ones
  const was = await files(), home = was.find((f) => f.diagram.id == "d-map");
  const [A, B, C] = home.waypoints.filter((w) => w.id != PODCAST).map((w) => w.id);

  // ── 1. Shift-click adds and takes out; no card, no write; the bar from two on.
  await click(A, { shift: true });
  expect(await chosen()).toEqual([A]);
  expect([await bar(), await drive.read("app.card.visible")]).toEqual([false, false]);
  await click(B, { shift: true });
  await click(PODCAST, { shift: true });   // a door is selected, not gone through
  expect(await chosen()).toEqual(sorted(A, B, PODCAST));
  expect([await bar(), await drive.read("app.card.visible"), await drive.read("app.diagramId")]).toEqual([true, false, "d-map"]);
  await expect.text("app.chosenBar.count", "3 selected");
  const rings = async () => Object.entries(await boxes()).filter(([, b]) => b.ring).map(([id]) => id).sort();
  expect(await rings()).toEqual(sorted(A, B, PODCAST));
  await click(B, { shift: true });
  expect(await chosen()).toEqual(sorted(A, PODCAST));
  // A Shift-click that misses leaves it; a plain click on the empty diagram ends it.
  const bare = await empty();
  expect(bare == null).toBe(false);
  await page.keyboard.down("Shift");
  await page.mouse.click(...bare);
  await page.keyboard.up("Shift");
  await settle();
  expect(await chosen()).toEqual(sorted(A, PODCAST));
  await drive.waitReal(450);               // past a double-click's window, which would add a waypoint
  await page.mouse.click(...bare);
  await settle();
  expect([await chosen(), await bar(), await rings()]).toEqual([[], false, []]);

  // ── 2. A plain click opens the card, as ever, and that box is not one of the selected: a
  //       Shift-click on another closes the card and selects that other alone.
  await click(A);
  expect([await drive.read("app.cardId"), await drive.read("app.card.visible"), await chosen()]).toEqual([A, true, []]);
  await click(B, { shift: true });
  expect([await drive.read("app.card.visible"), await chosen(), await bar()]).toEqual([false, [B], false]);
  await click(C, { shift: true });
  await click(A);                          // and a card opened ends a selection
  expect([await drive.read("app.cardId"), await chosen(), await bar()]).toEqual([A, [], false]);

  // ── 3. Escape ends the selection; Clear does too.
  await click(B, { shift: true });
  expect(await drive.read("app.card.visible")).toBe(false);
  await click(C, { shift: true });
  await page.keyboard.press("Escape");
  await settle();
  expect(await chosen()).toEqual([]);
  await click(B, { shift: true });
  await click(C, { shift: true });
  await drive.click("app.chosenBar.clear");
  await settle();
  expect(await chosen()).toEqual([]);

  // ── 4. The rectangle: from a bare corner over some boxes. It selects those it touches, the view
  //       stays, it goes when the drag ends, and Escape during it selects nothing.
  const at = await view(), area = await canvas(), start = [area.r - 4, area.b - 4];
  const all = await boxes();
  const corner = [(area.l + area.r) / 2, (area.t + area.b) / 2];
  const touched = Object.entries(all).filter(([, b]) => b.r >= corner[0] && b.b >= corner[1]).map(([id]) => id).sort();
  expect(touched.length).toBeGreaterThan(1);
  expect(touched.length).toBeLessThan(Object.keys(all).length);
  const reach = [corner[0] - start[0], corner[1] - start[1]];
  await drag(start, reach, { shift: true, cancel: true });
  expect([await chosen(), await drive.read("app.band.visible")]).toEqual([[], false]);
  let shown = null;
  await drag(start, reach, { shift: true, during: async () => { shown = [await drive.read("app.band.visible"), await drive.read("app.band.width")]; } });
  expect(shown[0]).toBe(true);
  expect(Math.abs(shown[1] + reach[0])).toBeLessThan(2);
  expect(await drive.read("app.band.visible")).toBe(false);
  expect(await chosen()).toEqual(touched);
  expect(await view()).toEqual(at);
  // A second rectangle over nothing leaves it, and a plain drag pans and leaves it too.
  await drag(start, [-3, -8], { shift: true });
  expect(await chosen()).toEqual(touched);
  await drag(start, [-40, -25]);
  const panned = await view();
  expect([Math.round(panned[0] - at[0]), Math.round(panned[1] - at[1]), panned[2]]).toEqual([-40, -25, at[2]]);
  expect(await chosen()).toEqual(touched);
  await page.keyboard.press("Escape");
  await settle();
  expect(await writes()).toEqual([]);      // nothing so far is an edit

  // ── 5. A group drag: one request, every selected box by the same travel and no other box's
  //       record; Escape part way puts them all back.
  const groupDrag = async (ids, lead, on, n) => {
    for (const id of ids) await click(id, { shift: true });
    const before = await boxes(), k = await scale(), from = await spot(lead), files0 = await files();
    await drag(from, [50, 30], { cancel: true });
    expect(await boxes()).toEqual(before);
    expect((await writes()).length).toBe(n);
    let mid = null;
    await drag(from, [50, 30], { during: async () => { mid = await boxes(); } });
    for (const [id, b] of Object.entries(before)) {
      const by = ids.includes(id) ? 1 : 0;
      expect(Math.abs(mid[id].l - b.l - 50 * by)).toBeLessThan(0.5);
      expect(Math.abs(mid[id].t - b.t - 30 * by)).toBeLessThan(0.5);
    }
    const after = await boxes();                          // dropped, every box is drawn where it was held
    for (const id of Object.keys(mid)) expect([after[id].x, after[id].y]).toEqual([mid[id].x, mid[id].y]);
    const sent = await writes();
    expect(sent.length).toBe(n + 1);
    const [route, body] = sent.at(-1);
    expect([route, body.diagramId, body.moves.map((m) => m.waypointId).filter((id) => ids.includes(id)).sort()]).toEqual(["move-many", on, sorted(...ids)]);
    // Any other box saved with them is one they were dropped against (groups.mjs).
    const near = (a, b) => Math.max(a.l, b.l) - Math.min(a.r, b.r) < 18 * k.z && Math.max(a.t, b.t) - Math.min(a.b, b.b) < 18 * k.z;
    for (const m of body.moves) if (!ids.includes(m.waypointId)) expect(ids.some((id) => near(after[id], after[m.waypointId]))).toBe(true);
    const joined = body.moves.length > ids.length;        // then places are measured from the group's corner, and round apart
    for (const m of body.moves) {
      if (!ids.includes(m.waypointId)) continue;
      expect(Math.abs(m.x - Math.round(before[m.waypointId].pos.x + 50 / k.z / k.sx)) <= (joined ? 1 : 0)).toBe(true);
      expect(Math.abs(m.y - Math.round(before[m.waypointId].pos.y + 30 / k.z / k.sy)) <= (joined ? 1 : 0)).toBe(true);
    }
    // The atlas: those positions, and nothing else.
    const want = structuredClone(files0), f = want.find((g) => g.diagram.id == on);
    for (const m of body.moves) {
      const rec = f.waypoints.find((w) => w.id == m.waypointId) ?? f.appearances.find((a) => a.waypointId == m.waypointId);
      rec.position = { x: m.x, y: m.y };
    }
    for (const { edgeId, ...ends } of body.ends ?? []) {   // the points this drop gave the boxes' links, none set by hand now
      const e = Object.assign(f.edges.find((x) => x.id == edgeId), ends);
      delete e.handlesDiagramId;
    }
    expect(await files()).toEqual(want);
    expect(await chosen()).toEqual(sorted(...ids));      // still selected, to drag again
    return k;
  };
  await groupDrag([A, B, PODCAST], B, "d-map", 0);
  // A box that isn't selected moves alone, as one `move`.
  await drag(await spot(C), [20, 20]);
  expect([(await writes()).length, (await writes()).at(-1)[0], (await writes()).at(-1)[1].waypointId]).toEqual([2, "move", C]);

  // ── 6. Another diagram ends the selection, though a box is on both.
  await go(TX);
  expect(await chosen()).toEqual([]);

  // ── 7. The same drag in a narrow window, where the drawing is reshaped from the stored layout,
  //       of two boxes at home here and one shown from elsewhere.
  await page.setViewport({ width: 800, height: 1000 });
  await settle();
  const here = was.find((f) => f.diagram.id == TX);
  const placed = async () => Object.fromEntries(Object.entries(await boxes()).map(([id, b]) => [id, [b.x, b.y, b.pos]]));
  const drawn = await placed();
  const k = await groupDrag([ALIGN, here.waypoints[0].id, here.waypoints[2].id], ALIGN, TX, 2);
  expect(Math.abs(k.sx - 1) + Math.abs(k.sy - 1)).toBeGreaterThan(0.05);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+z");    // the Escape undone: the three selected again
  await settle();
  expect((await chosen()).length).toBe(3);
  await page.keyboard.press("ControlOrMeta+z");    // and the move: each box is drawn where it was, reshaped
  await settle();
  expect(await placed()).toEqual(drawn);
  expect((await chosen()).length).toBe(3);
  await page.keyboard.press("Escape");
  let held = null;                                 // one box alone, the same
  await drag(await spot(ALIGN), [30, 20], { during: async () => { held = await boxes(); } });
  const left = await boxes();
  for (const id of Object.keys(held)) expect([left[id].x, left[id].y]).toEqual([held[id].x, held[id].y]);
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  expect(await placed()).toEqual(drawn);
  await page.setViewport({ width: 1280, height: 800 });
  await settle();

  // ── 8. Delete on the keyboard: not while a field is typed in; then one request for them all,
  //       everything that names any of them gone, and one Undo puts every record back.
  const full = await files();
  const link = here.edges.find((e) => [e.source, e.target].every((id) => here.waypoints.some((w) => w.id == id)));
  const batch = [link.source, link.target, ALIGN];       // two linked to each other, and one on two diagrams
  for (const id of batch) await click(id, { shift: true });
  await drive.click(`app.top.crumbs.${(await drive.read("app.trail.value.rows")).length - 1}.name`);   // the diagram's name
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Home");
  await page.keyboard.press("Delete");
  expect(await chosen()).toEqual(sorted(...batch));
  await page.keyboard.press("Escape");                   // the field's edit taken back
  await settle();
  expect(await files()).toEqual(full);
  await page.evaluate(() => document.activeElement?.blur());
  for (const id of batch) if (!(await chosen()).includes(id)) await click(id, { shift: true });
  const n = (await writes()).length, undos = await undoable(), onDisk = server.texts();
  await page.keyboard.press("Delete");
  await settle();
  const deleted = (await writes()).slice(n);
  expect(deleted.length).toBe(1);
  expect([deleted[0][0], [...deleted[0][1].waypointIds].sort()]).toEqual(["delete-waypoints", sorted(...batch)]);
  const rest = JSON.stringify(await files());
  for (const id of batch) expect(rest.includes(`"${id}"`)).toBe(false);
  expect([await chosen(), await bar(), await undoable()]).toEqual([[], false, undos + 1]);
  expect((await drive.read("app.edits"))[0].label).toBe("Deleted 3 waypoints");
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  expect(await files()).toEqual(full);
  expect(await chosen()).toEqual(sorted(...batch));      // back, and selected as they were
  expect((await writes()).at(-1)).toEqual(["undo", {}]);
  expect(server.texts()).toEqual(onDisk);                // byte for byte
  await page.keyboard.press("ControlOrMeta+Shift+z");    // redone: all three gone again, and back
  await settle();
  for (const id of batch) expect(JSON.stringify(await files()).includes(`"${id}"`)).toBe(false);
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  expect(server.texts()).toEqual(onDisk);

  // The bar's Delete is the same; one selected box alone is a plain delete.
  expect(await chosen()).toEqual(sorted(...batch));
  await drive.click("app.chosenBar.del");
  await settle();
  expect((await writes()).at(-1)[0]).toBe("delete-waypoints");
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  await page.keyboard.press("Escape");
  await click(link.source, { shift: true });
  await page.keyboard.press("Backspace");
  await settle();
  expect((await writes()).at(-1)).toEqual(["delete-waypoint", { waypointId: link.source }]);
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  expect(await files()).toEqual(full);

  // ── 9. A box deleted elsewhere (the map read again without it) leaves the selection.
  await page.keyboard.press("Escape");
  for (const id of batch) await click(id, { shift: true });
  await page.evaluate((id) => {
    const a = window.__declare.find("app");
    const fresh = JSON.parse(JSON.stringify(a.files)).map((f) => ({ ...f, waypoints: f.waypoints.filter((w) => w.id != id),
      appearances: f.appearances.filter((x) => x.waypointId != id), edges: f.edges.filter((e) => e.source != id && e.target != id) }));
    a.reloadSent = a.save.sent;
    a.reloaded(fresh);
  }, link.source);
  await settle();
  expect(await chosen()).toEqual(sorted(link.target, ALIGN));
  await page.keyboard.press("Escape");
  await settle();

  // ── 9b. A group dropped past a neighbour: its links turn to face at the drop, as one box's do.
  await go("d-map");
  const turn = await page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.canvas, recs = a.files.flatMap((f) => f.edges);
    const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];
    const k = c.surface.childViews.find((v) => v.edgeId && v.visible && !recs.find((e) => e.id == v.edgeId).handlesDiagramId
      && Math.hypot(v.from.x - v.to.x, v.from.y - v.to.y) > 120);
    const other = c.surface.childViews.find((v) => v.nodeId && v.visible && v != k.from && v != k.to);
    const s = mid(k.from), t = mid(k.to);
    return { edge: k.edgeId, lead: k.from.nodeId, other: other.nodeId, by: [2 * (t[0] - s[0]) * c.zoom, 2 * (t[1] - s[1]) * c.zoom] };
  });
  const sides = () => page.evaluate((id) => {
    const k = window.__declare.find("app").canvas.edgeById(id), a = k.from, b = k.to;
    const faces = (p, q, port) => {
      const s = port.split("-")[0], cx = q.x + q.width / 2, cy = q.y + q.height / 2;
      return s == "right" ? cx > p.x + p.width : s == "left" ? cx < p.x : s == "bottom" ? cy > p.y + p.height : cy < p.y;
    };
    return { ports: [k.fromPort, k.toPort], facing: faces(a, b, k.fromPort) && faces(b, a, k.toPort) };
  }, turn.edge);
  const sides0 = await sides();
  expect(sides0.facing).toBe(true);
  const unturned = server.texts();
  await click(turn.lead, { shift: true });
  await click(turn.other, { shift: true });
  await drag(await spot(turn.lead), turn.by);
  expect((await writes()).at(-1)[0]).toBe("move-many");
  const sides1 = await sides();
  expect(sides1.facing).toBe(true);
  expect(sides1.ports).not.toEqual(sides0.ports);
  // ⌘Z takes the whole group back, and the link turns with it.
  await page.keyboard.press("ControlOrMeta+z");
  await settle();
  expect((await writes()).at(-1)).toEqual(["undo", {}]);
  expect(server.texts()).toEqual(unturned);
  expect(await sides()).toEqual(sides0);
  await page.keyboard.press("Escape");
  await settle();

  // ── 9c. Selecting is undone and redone too, in its place among the edits, and sends nothing: two
  //       boxes selected, moved, and a third added. Pressed one by one, then without waiting.
  await go(TX);
  await go("d-map");                       // changes of selection are kept for the diagram shown
  const start9 = server.texts(), count9 = (await writes()).length;
  const key = async (k) => { await page.keyboard.press(k); await settle(); };
  const UNDO = "ControlOrMeta+z", REDO = "ControlOrMeta+Shift+z";
  await click(A, { shift: true });
  await click(B, { shift: true });
  await drag(await spot(A), [40, 30]);
  await click(C, { shift: true });
  const moved9 = server.texts();
  const state = async () => [await chosen(), JSON.stringify(server.texts()) == JSON.stringify(moved9) ? "moved" : JSON.stringify(server.texts()) == JSON.stringify(start9) ? "start" : "?"];
  const path = [[[], "start"], [[A], "start"], [sorted(A, B), "start"], [sorted(A, B), "moved"], [sorted(A, B, C), "moved"]];
  expect(await state()).toEqual(path[4]);
  for (let i = 3; i >= 0; i--) { await key(UNDO); expect(await state()).toEqual(path[i]); }
  for (let i = 1; i <= 4; i++) { await key(REDO); expect(await state()).toEqual(path[i]); }
  expect((await writes()).slice(count9).map((w) => w[0])).toEqual(["move-many", "undo", "redo"]);
  for (let i = 0; i < 4; i++) await page.keyboard.press(UNDO);
  await settle();
  expect(await state()).toEqual(path[0]);
  for (let i = 0; i < 4; i++) await page.keyboard.press(REDO);
  await settle();
  expect(await state()).toEqual(path[4]);
  // The list has them, and a pick goes back or forward to one, past the move.
  const rows = async () => (await drive.read("app.undoRows")).slice(0, 4).map((r) => [r.label, r.undone == true]);
  expect(await rows()).toEqual([["Selected 3 waypoints", false], ["Moved 2 waypoints", false], ["Selected 2 waypoints", false], ["Selected 1 waypoint", false]]);
  const pick = async (i) => {
    await drive.click("app.tools.undo");
    await settle();
    await drive.click(await page.evaluate((i) => "app.undoMenu.list." + window.__declare.find("app").undoMenu.list.childViews.findIndex((v) => v.rowIndex == i), i));
    await settle();
  };
  await pick(2);
  expect(await state()).toEqual(path[1]);
  expect((await rows()).map((r) => r[1])).toEqual([true, true, true, false]);
  await pick(0);
  expect(await state()).toEqual(path[4]);
  // A selection made straight after a drop, before it is saved, is still the newer.
  await key("Escape");
  await click(A, { shift: true });
  await page.evaluate(([a, c]) => { const app = window.__declare.find("app"), p = app.canvas.nodeById(a).pos; app.moved(a, p.x + 9, p.y); app.toggleChosen(c); app.undo(); }, [A, C]);
  await settle();
  expect(await chosen()).toEqual([A]);
  expect((await writes()).at(-1)[0]).toBe("move");
  await key(UNDO);
  expect([await state(), (await writes()).at(-1)[0]]).toEqual([[[A], "moved"], "undo"]);
  // Something new drops what was undone.
  await key(UNDO);
  expect(await chosen()).toEqual([]);
  await click(B, { shift: true });
  await key(REDO);                         // the undone move is still there to redo, the undone selection isn't
  expect((await writes()).at(-1)[0]).toBe("redo");
  await key(UNDO);
  expect(await state()).toEqual([[B], "moved"]);
  await page.keyboard.press("Escape");
  await settle();

  // ── 10. On a tour being read, Shift-click and Shift-drag do what a click and a drag do.
  const m = (await writes()).length;
  await go("d-map");
  await page.evaluate(() => { const a = window.__declare.find("app"); a.startTour(a.tours[0].id); });
  await settle();
  await click(A, { shift: true });
  expect([await chosen(), await drive.read("app.cardId")]).toEqual([[], A]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await settle();
  expect(await drive.read("app.touring")).toBe(false);

  // ── 11. View-only: the card opens, the diagram pans, nothing is selected, and a selection ends.
  await click(A, { shift: true });
  await click(B, { shift: true });
  await page.evaluate(() => { window.__declare.find("app").editable = false; });
  await settle();
  expect([await chosen(), await bar()]).toEqual([[], false]);
  const still = await view(), a2 = await canvas();
  await drag([a2.r - 4, a2.b - 4], [-60, -40], { shift: true });
  const went = await view();
  expect([Math.round(went[0] - still[0]), Math.round(went[1] - still[1])]).toEqual([-60, -40]);
  expect([await chosen(), await drive.read("app.band.visible")]).toEqual([[], false]);
  await click(A, { shift: true });
  expect([await chosen(), await drive.read("app.cardId")]).toEqual([[], A]);
  await page.keyboard.press("Delete");
  await settle();
  expect((await writes()).length).toBe(m);
};
