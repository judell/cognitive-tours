// Proof 10: a link's card. Selecting a link by its pill opens its card in the waypoint card's
// place: its two ends, its label in a field (Return or leaving it saves; empty takes the label
// off), the symbol at each end (a pop-up of none, arrow, diamond, circle, socket, bar), the line
// (solid, dashed, dotted) and Delete. Each change is one set-link, the screen follows at once, and
// a choice it already has sends nothing. Escape, Close or a waypoint's card closes it. A link made
// from a grip opens its card with the label field ready, as a label prompt does. An end dragged to
// another point of its box is saved and stays there as boxes move and the window changes. A box
// dropped past its neighbour turns its links at the drop; an end dragged onto another box moves it, and
// one let go near a point of any box, in or out of it, takes that point, with or without a tour.
// Requests go to a server.mjs on a scratch copy (undo.mjs's serveMap), so the map files in maps/fixture/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/links.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   Run through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).
// What server.mjs does with each request is checked on its own: tests/routes.mjs.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

const GOVERNS = "e-1796978874472-3owffk";          // Provider → Studio, "governs", ending in an arrow
const PODCAST = "w-1796923299565-zggpbh";

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });      // …and this one on a scratch copy, saved by a server.mjs of its own
  const before = maps();
  await drive.settleData();
  await drive.settleMotion();
  // Writes: every request that isn't a read, less the lines the viewer sends server.mjs's log (api/log).
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  const route = (r) => r.path.split("/declare/api/")[1];
  const lastWrite = async () => (await writes()).at(-1);
  const edge = (id) => page.evaluate((id) => {
    const e = window.__declare.find("app").files.flatMap((f) => f.edges).find((e) => e.id == id);
    return e ? JSON.parse(JSON.stringify(e)) : null;
  }, id);
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id || v.edgeId == id);
  }, id);
  const view = (id) => page.evaluate((id) => {
    const v = window.__declare.find("app").canvas.edgeById(id);
    return { label: v.label, startMark: v.startMark, endMark: v.endMark, line: v.line };
  }, id);
  const focused = (path) => page.evaluate((p) => {
    const a = window.__declare.find("app");
    return a.focusedView === p.split(".").slice(1).reduce((v, k) => v[k], a);
  }, path);
  expect(await drive.read("app.editable")).toBe(true);
  const was = await edge(GOVERNS);
  expect(was).toMatchObject({ label: "governs", startMarker: "none", endMarker: "arrow" });
  expect(was.lineStyle).toBe(undefined);

  // ── 1. The pill opens the link's card, in place of the waypoint card, with what the link is.
  await drive.click(await onCanvas(PODCAST));
  await drive.settleMotion();
  await expect.visible("app.card");
  const pill = (await onCanvas(GOVERNS)) + ".tag";
  await drive.click(pill);
  await drive.settleMotion();
  expect(await drive.read("app.selected.edgeId")).toBe(GOVERNS);
  await expect.visible("app.linkCard");
  await expect.hidden("app.card");
  expect(await drive.read("app.cardId")).toBe("");
  await expect.text("app.linkCard.between", "Use provider pattern → Bram Studio: An editor to enhance screen recordings and podcasts");
  expect(await drive.read("app.linkCard.label.value")).toBe("governs");
  await expect.text("app.linkCard.ends.start.startPick", "None");
  await expect.text("app.linkCard.ends.end.endPick", "Arrow");
  expect(await drive.read("app.linkCard.line.value")).toBe("solid");

  // ── 2. Clearing the label hides the pill. The curve still selects the link.
  await drive.selectAll("app.linkCard.label");
  await drive.type("oversees");
  await drive.key("Enter");
  await drive.settleData();
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(route(sent[0])).toBe("set-link");
  expect(sent[0].body).toEqual({ edgeId: GOVERNS, label: "oversees" });
  expect((await edge(GOVERNS)).label).toBe("oversees");
  expect((await view(GOVERNS)).label).toBe("oversees");
  // Return again, with nothing changed, sends nothing.
  await drive.key("Enter");
  await drive.settleData();
  expect((await writes()).length).toBe(1);
  await drive.selectAll("app.linkCard.label");
  await drive.key("Backspace");
  await drive.key("Enter");
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, label: "" });
  const bare = await edge(GOVERNS);
  expect("label" in bare).toBe(false);
  expect(Object.keys(bare)).toEqual(Object.keys(was).filter((k) => k != "label"));
  expect((await view(GOVERNS)).label).toBe("");
  await drive.settleMotion();
  await expect.hidden((await onCanvas(GOVERNS)) + ".tag");
  await drive.key("Escape");
  await drive.settleMotion();
  const point = await page.evaluate((id) => {
    const c = window.__declare.find("app").canvas;
    const e = c.edgeById(id), p = e.at(0.25);
    return [c.x + c.panX + (e.x + p.x) * c.zoom, c.y + c.panY + (e.y + p.y) * c.zoom];
  }, GOVERNS);
  await page.mouse.click(...point);
  await drive.settleMotion();
  await expect.visible("app.linkCard");
  expect(await drive.read("app.selected.edgeId")).toBe(GOVERNS);
  await expect.visible((await onCanvas(GOVERNS)) + ".startGrip");
  await expect.visible((await onCanvas(GOVERNS)) + ".endGrip");
  // Leaving the field saves too; the label goes back at the record's end, as the server puts it.
  await drive.click("app.linkCard.label");
  await drive.type("governs");
  await drive.key("Tab");
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, label: "governs" });
  expect(Object.keys(await edge(GOVERNS))).toEqual([...Object.keys(was).filter((k) => k != "label"), "label"]);
  expect((await writes()).length).toBe(3);

  // ── 3. The symbol at each end: one pop-up of the six, the end's own checked; a pick is one set-link.
  const names = ["None", "Arrow", "Diamond", "Circle", "Socket (runs on)", "Bar (does not depend on)"];
  await drive.click("app.linkCard.ends.start.startPick");
  await drive.settleMotion();
  expect((await drive.read("app.markerMenu.items")).map((i) => i.label)).toEqual(names);
  expect(await page.getByRole("menuitemradio").count()).toBe(6);
  await expect(page.getByRole("menuitemradio", { name: "None", exact: true, checked: true })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Diamond", exact: true }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, startMarker: "diamond" });
  expect((await edge(GOVERNS)).startMarker).toBe("diamond");
  expect((await view(GOVERNS)).startMark).toBe("diamond");
  await expect.text("app.linkCard.ends.start.startPick", "Diamond");
  await drive.click("app.linkCard.ends.end.endPick");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: "Arrow", exact: true, checked: true })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Socket (runs on)", exact: true }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, endMarker: "socket" });
  expect((await view(GOVERNS)).endMark).toBe("socket");
  await expect.text("app.linkCard.ends.end.endPick", "Socket");
  // The same symbol again sends nothing.
  let n = (await writes()).length;
  await drive.click("app.linkCard.ends.end.endPick");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: "Socket (runs on)", exact: true }).click();
  await drive.settleData();
  expect((await writes()).length).toBe(n);
  // Every symbol, at the end, is drawn: the link draws, and its end mark follows.
  for (const m of ["none", "arrow", "diamond", "circle", "socket", "bar"]) {
    await drive.call("app", "setLinkStyle", "endMarker", m);
    await drive.settleData();
    expect((await view(GOVERNS)).endMark).toBe(m);
  }
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, endMarker: "bar" });

  // ── 4. The line: solid, dashed or dotted, one press each.
  await page.getByRole("radio", { name: "Dashed" }).click();
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, lineStyle: "dashed" });
  expect((await edge(GOVERNS)).lineStyle).toBe("dashed");
  expect((await view(GOVERNS)).line).toBe("dashed");
  expect(await drive.read("app.linkCard.line.value")).toBe("dashed");
  await page.getByRole("radio", { name: "Dotted" }).click();
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, lineStyle: "dotted" });
  n = (await writes()).length;
  await page.getByRole("radio", { name: "Dotted" }).click();
  await drive.settleData();
  expect((await writes()).length).toBe(n);

  // ── 5. Escape closes it; the pill again reopens it; Close closes it; a waypoint's card takes its place.
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.selected")).toBe(null);
  await expect.hidden("app.linkCard");
  await drive.click(pill);
  await drive.settleMotion();
  await expect.visible("app.linkCard");
  await drive.click('app.linkCard.header."Close"');
  await drive.settleMotion();
  await expect.hidden("app.linkCard");
  await drive.click(pill);
  await drive.settleMotion();
  await drive.click(await onCanvas(PODCAST));
  await drive.settleMotion();
  expect(await drive.read("app.selected")).toBe(null);
  await expect.hidden("app.linkCard");
  await expect.visible("app.card");

  // ── 6. A link made from a grip opens its card with the label field ready: type, Return.
  const aim = await page.evaluate((id) => {
    const c = window.__declare.find("app").canvas;
    const boxes = c.surface.childViews.filter((v) => v.nodeId && v.visible);
    const from = boxes.find((b) => b.nodeId == id);
    const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const to = boxes.filter((b) => b != from).sort((p, q) =>
      Math.hypot(mid(p).x - mid(from).x, mid(p).y - mid(from).y) - Math.hypot(mid(q).x - mid(from).x, mid(q).y - mid(from).y))[0];
    const grip = { x: from.x + from.width, y: from.y + from.height / 2 };
    return { dx: (mid(to).x - grip.x) * c.zoom, dy: (mid(to).y - grip.y) * c.zoom };
  }, PODCAST);
  await drive.drag((await onCanvas(PODCAST)) + ".grip", aim.dx, aim.dy);
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("add-link");
  const made = (await lastWrite()).body.id;
  expect(await drive.read("app.selected.edgeId")).toBe(made);
  await expect.visible("app.linkCard");
  expect(await focused("app.linkCard.label")).toBe(true);
  await drive.type("feeds");
  await drive.key("Enter");
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ edgeId: made, label: "feeds" });
  expect((await edge(made)).label).toBe("feeds");
  expect((await view(made)).label).toBe("feeds");

  // ── 7. Delete on the card deletes the link; Undo puts it back as it was.
  const kept = await edge(made);
  await drive.click('app.linkCard.header."Delete"');
  await drive.settleData();
  await drive.settleMotion();
  expect((await lastWrite()).body).toEqual({ edgeId: made });
  expect(route(await lastWrite())).toBe("delete-link");
  expect(await edge(made)).toBe(null);
  await expect.hidden("app.linkCard");
  await drive.call("app", "undo");
  await drive.settleData();
  expect(route(await lastWrite())).toBe("undo");
  expect(await edge(made)).toEqual(kept);

  // ── 8. An end dragged to the far side of its box, which doesn't face the other: one set-link,
  // both sides as drawn and the diagram. It stays there when a box moves and the window changes.
  const sides = (id) => page.evaluate((id) => { const k = window.__declare.find("app").canvas.edgeById(id); return [k.fromPort, k.toPort]; }, id);
  await drive.click((await onCanvas(GOVERNS)) + ".tag");
  await drive.settleMotion();
  const [from, to] = await sides(GOVERNS);
  const far = { left: "right", right: "left", top: "bottom", bottom: "top" }[to.split("-")[0]];
  const pull = await page.evaluate(({ id, to, far }) => {
    const c = window.__declare.find("app").canvas, box = c.edgeById(id).to, p = box.port(to), q = box.port(far);
    return [(q.x - p.x) * c.zoom, (q.y - p.y) * c.zoom];
  }, { id: GOVERNS, to, far });
  const count = (await writes()).length;
  await drive.drag((await onCanvas(GOVERNS)) + ".endGrip", ...pull);
  await drive.settleData();
  await drive.settleMotion();
  expect((await writes()).length).toBe(count + 1);
  expect(route(await lastWrite())).toBe("set-link");
  expect((await lastWrite()).body).toEqual({ edgeId: GOVERNS, sourceHandle: from, targetHandle: far, handlesDiagramId: "d-map" });
  expect(await edge(GOVERNS)).toMatchObject({ sourceHandle: from, targetHandle: far, handlesDiagramId: "d-map" });
  expect(await sides(GOVERNS)).toEqual([from, far]);
  // A link nobody has pinned still turns to face, when the layout is next found: its source moved
  // across its target, then the window changed. The pinned one stays through both.
  const turned = await page.evaluate((pinned) => {
    const a = window.__declare.find("app"), k = a.canvas.surface.childViews.find((v) => v.edgeId && v.visible && v.edgeId != pinned
      && !a.files.flatMap((f) => f.edges).find((e) => e.id == v.edgeId).handlesDiagramId);
    const s = k.from.pos, t = k.to.pos;
    return { id: k.edgeId, box: k.from.nodeId, x: Math.round(2 * t.x - s.x), y: Math.round(2 * t.y - s.y), was: { x: s.x, y: s.y } };
  }, GOVERNS);
  await drive.call("app", "moved", turned.box, turned.x, turned.y);
  await drive.settleData();
  await drive.settleMotion();
  expect(await sides(GOVERNS)).toEqual([from, far]);
  await page.setViewport({ width: 700, height: 900 });
  await drive.settleMotion();
  const record = await edge(turned.id);
  expect(await sides(turned.id)).not.toEqual([record.sourceHandle, record.targetHandle]);
  expect(await sides(GOVERNS)).toEqual([from, far]);

  // ── 9. A box dropped past its neighbour: its links turn to face at the drop (faceLinks()), not
  // at the next window change. A hand-attached link stays, no other box moves, and the drop sends
  // only the move. Real pointer events: the box is pressed, dragged and let go.
  await page.setViewport({ width: 1280, height: 900 });
  await drive.settleMotion();
  await drive.key("Escape");
  await drive.settleMotion();
  const toScreen = (x, y) => page.evaluate(([x, y]) => {
    const c = window.__declare.find("app").canvas;
    return [c.x + c.panX + x * c.zoom, c.y + c.panY + y * c.zoom];
  }, [x, y]);
  const drag = async (from, to, probe) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 4, from[1] + 4, { steps: 2 });
    await page.mouse.move(...to, { steps: 12 });
    const seen = probe ? await probe() : null;
    await page.mouse.up();
    await drive.settleData();
    await drive.settleMotion();
    return seen;
  };
  const faces = (id) => page.evaluate((id) => {
    const k = window.__declare.find("app").canvas.edgeById(id), a = k.from, b = k.to;
    const side = (p, q, port) => {
      const s = port.split("-")[0], cx = q.x + q.width / 2, cy = q.y + q.height / 2;
      return s == "right" ? cx > p.x + p.width : s == "left" ? cx < p.x : s == "bottom" ? cy > p.y + p.height : s == "top" ? cy < p.y : false;
    };
    return side(a, b, k.fromPort) && side(b, a, k.toPort);
  }, id);
  const boxes = () => page.evaluate(() => Object.fromEntries(window.__declare.find("app").canvas.surface.childViews
    .filter((v) => v.nodeId && v.visible).map((v) => [v.nodeId, [v.x, v.y]])));
  const flip = await page.evaluate((pinned) => {
    const a = window.__declare.find("app"), recs = a.files.flatMap((f) => f.edges);
    const k = a.canvas.surface.childViews.find((v) => v.edgeId && v.visible && v.edgeId != pinned
      && !recs.find((e) => e.id == v.edgeId).handlesDiagramId && ![a.canvas.edgeById(pinned).from, a.canvas.edgeById(pinned).to].includes(v.from)
      && Math.hypot(v.from.x - v.to.x, v.from.y - v.to.y) > 120);
    const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }), s = mid(k.from), t = mid(k.to);
    return { id: k.edgeId, box: k.from.nodeId, x: s.x, y: s.y, nx: 2 * t.x - s.x, ny: 2 * t.y - s.y };
  }, GOVERNS);
  const side0 = await sides(flip.id), rec0 = await edge(flip.id);
  expect(await faces(flip.id)).toBe(true);
  const pinned0 = await sides(GOVERNS), places0 = await boxes();
  const count9 = (await writes()).length;
  await drag(await toScreen(flip.x, flip.y), await toScreen(flip.nx, flip.ny));
  const places1 = await boxes();
  expect(places1[flip.box]).not.toEqual(places0[flip.box]);
  expect(await sides(flip.id)).not.toEqual(side0);
  expect(await faces(flip.id)).toBe(true);
  const given = (await lastWrite()).body.ends.find((x) => x.edgeId == flip.id);   // its ends go with the move, and are saved
  expect([given.sourceHandle, given.targetHandle]).toEqual(await sides(flip.id));
  expect(await edge(flip.id)).toEqual({ ...rec0, sourceHandle: given.sourceHandle, targetHandle: given.targetHandle });
  expect(await sides(GOVERNS)).toEqual(pinned0);                  // a link attached by hand stays
  const others = (p) => Object.fromEntries(Object.entries(p).filter(([id]) => id != flip.box));
  expect(others(places1)).toEqual(others(places0));               // no other box moves
  sent = await writes();
  expect(sent.length).toBe(count9 + 1);                           // the drop sends only the move
  expect(route(sent.at(-1))).toBe("move");

  // ── 9b. A link attached by hand stays through a nudge of its box, though it points away, and is
  // set free by a drop on the other side of its neighbour: it turns, in the same write as the move,
  // and one ⌘Z puts back the box, the sides and that they were set by hand.
  const middles = () => page.evaluate((id) => {
    const k = window.__declare.find("app").canvas.edgeById(id), mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    return { s: mid(k.from), t: mid(k.to) };
  }, GOVERNS);
  const rec9 = await edge(GOVERNS);
  expect([rec9.handlesDiagramId, await faces(GOVERNS)]).toEqual(["d-map", false]);
  let m9 = await middles();
  await drag(await toScreen(m9.s.x, m9.s.y), await toScreen(m9.s.x + 12, m9.s.y + 8));
  expect(((await lastWrite()).body.ends ?? []).some((x) => x.edgeId == GOVERNS)).toBe(false);
  expect(await edge(GOVERNS)).toEqual(rec9);
  expect(await sides(GOVERNS)).toEqual(pinned0);
  m9 = await middles();
  await drag(await toScreen(m9.s.x, m9.s.y), await toScreen(2 * m9.t.x - m9.s.x, 2 * m9.t.y - m9.s.y));
  expect([route(await lastWrite()), (await lastWrite()).body.ends.some((x) => x.edgeId == GOVERNS)]).toEqual(["move", true]);
  const { handlesDiagramId: _, ...free9 } = rec9;
  const [source9, target9] = await sides(GOVERNS);
  expect(await edge(GOVERNS)).toEqual({ ...free9, sourceHandle: source9, targetHandle: target9 });
  expect(await faces(GOVERNS)).toBe(true);
  await drive.key("Mod+Z");
  await drive.settleData();
  await drive.settleMotion();
  await drive.settleData();
  expect(await edge(GOVERNS)).toEqual(rec9);
  expect(await sides(GOVERNS)).toEqual(pinned0);
  for (let i = 0; i < 2; i++) {                                   // the nudge and the drop before it too: no box over another
    await drive.key("Mod+Z");
    await drive.settleData();
    await drive.settleMotion();
    await drive.settleData();
  }
  expect(await boxes()).toEqual(places0);
  // The box section 8 moved goes back, clear of the ends dragged next.
  await drive.call("app", "moved", turned.box, turned.was.x, turned.was.y);
  await drive.settleData();
  await drive.settleMotion();

  // ── 10. An end dragged onto another box: the link keeps its label, symbols and line, attaches on
  // the sides that face at both ends and is unpinned; the box under the pointer is outlined while
  // the end is held. Empty canvas, and the box at the link's other end, put the end back.
  await drive.click((await onCanvas(GOVERNS)) + ".tag");
  await drive.settleMotion();
  expect(await drive.read("app.selected.edgeId")).toBe(GOVERNS);
  const kept10 = await edge(GOVERNS);
  const ends = () => page.evaluate((id) => {
    const a = window.__declare.find("app"), k = a.canvas.edgeById(id), boxes = a.canvas.surface.childViews.filter((v) => v.nodeId && v.visible);
    const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const free = boxes.filter((b) => b != k.from && b != k.to);
    const home = free.filter((b) => a.isHome(b.nodeId));
    const s = k.from.port(k.fromPort), t = k.to.port(k.toPort);
    return { src: k.from.nodeId, tgt: k.to.nodeId, s, t, srcMid: mid(k.from), tgtMid: mid(k.to),
      third: { id: free[0].nodeId, ...mid(free[0]) }, home: { id: home[1].nodeId, ...mid(home[1]) },
      empty: { x: Math.min(...boxes.map((b) => b.x)) - 120, y: Math.min(...boxes.map((b) => b.y)) - 120 } };
  }, GOVERNS);
  let g = await ends();
  const landing = () => drive.read("app.landing");
  // Over empty canvas, nothing lands; the end goes back.
  let n10 = (await writes()).length;
  await drag(await toScreen(g.t.x, g.t.y), await toScreen(g.empty.x, g.empty.y));
  expect((await writes()).length).toBe(n10);
  expect(await edge(GOVERNS)).toEqual(kept10);
  // Over the box at the other end, nothing lands either.
  await drag(await toScreen(g.t.x, g.t.y), await toScreen(g.srcMid.x, g.srcMid.y));
  expect((await writes()).length).toBe(n10);
  expect(await edge(GOVERNS)).toEqual(kept10);
  // The target end onto a third box: outlined while held, one set-link, everything else kept.
  const held = await drag(await toScreen(g.t.x, g.t.y), await toScreen(g.third.x, g.third.y), landing);
  const third = g.third.id;
  expect(held).toBe(third);
  expect(await landing()).toBe("");
  sent = await writes();
  expect(sent.length).toBe(n10 + 1);
  expect(route(sent.at(-1))).toBe("set-link");
  const body = sent.at(-1).body;
  expect(body).toMatchObject({ edgeId: GOVERNS, source: g.src, target: third, handlesDiagramId: null });
  expect(Object.keys(body).sort()).toEqual(["edgeId", "handlesDiagramId", "source", "sourceHandle", "target", "targetHandle"]);
  const moved10 = await edge(GOVERNS);
  expect(moved10).toMatchObject({ source: g.src, target: third, sourceHandle: body.sourceHandle, targetHandle: body.targetHandle,
    label: kept10.label, startMarker: kept10.startMarker, endMarker: kept10.endMarker });
  expect("handlesDiagramId" in moved10).toBe(false);
  expect(await sides(GOVERNS)).toEqual([body.sourceHandle, body.targetHandle]);
  expect(await faces(GOVERNS)).toBe(true);
  expect((await view(GOVERNS)).label).toBe(kept10.label);
  // The starting end onto another box of this diagram: the link's record goes to this diagram's file, as for a new link.
  g = await ends();
  expect(g.tgt).toBe(third);
  n10 = (await writes()).length;
  await drag(await toScreen(g.s.x, g.s.y), await toScreen(g.home.x, g.home.y));
  sent = await writes();
  expect(sent.length).toBe(n10 + 1);
  expect(sent.at(-1).body).toMatchObject({ edgeId: GOVERNS, source: g.home.id, target: third, handlesDiagramId: null });
  expect(await edge(GOVERNS)).toMatchObject({ source: g.home.id, target: third, label: kept10.label, endMarker: kept10.endMarker });
  expect(await faces(GOVERNS)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // A starting end can't go to a box shown here from another diagram: it goes back, with a message.
  const hosted = await page.evaluate(() => {
    const a = window.__declare.find("app");
    return a.files.map((f) => ({ id: f.diagram.id, guests: f.appearances.length, links: f.edges.length })).filter((d) => d.guests > 0 && d.links > 0);
  });
  expect(hosted.length > 0).toBe(true);
  let refused = null;
  for (const d of hosted) {
    await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, d.id);
    await drive.settleData();
    await drive.settleMotion();
    refused = await page.evaluate(() => {
      const a = window.__declare.find("app"), boxes = a.canvas.surface.childViews.filter((v) => v.nodeId && v.visible);
      const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      for (const k of a.canvas.surface.childViews.filter((v) => v.edgeId && v.visible)) {
        const guestBox = boxes.find((b) => !a.isHome(b.nodeId) && b != k.to && b != k.from);
        if (a.isHome(k.from.nodeId) && guestBox) return { id: k.edgeId, s: k.from.port(k.fromPort), to: mid(guestBox) };
      }
      return null;
    });
    if (refused) break;
  }
  expect(refused).not.toBe(null);
  {
    await page.evaluate((id) => { const a = window.__declare.find("app"); a.selectLink(a.canvas.edgeById(id)); }, refused.id);
    await drive.settleMotion();
    const before10 = await edge(refused.id), n11 = (await writes()).length;
    await drag(await toScreen(refused.s.x, refused.s.y), await toScreen(refused.to.x, refused.to.y));
    expect((await writes()).length).toBe(n11);
    expect(await edge(refused.id)).toEqual(before10);
  }

  // ── 11. Near is enough, on any box (Jon's three drops, 3 to 9 px above a box, went nowhere). Two boxes
  // packed side by side, clear of the rest, the link's end on the left one. What is marked while the
  // ring is held is where it goes; on a tour it is the same.
  await page.evaluate(() => { const a = window.__declare.find("app"); a.selected = null; a.location.address = "d-map"; });
  await drive.settleData();
  await drive.settleMotion();
  const pack = await page.evaluate((id) => {
    const a = window.__declare.find("app"), k = a.canvas.edgeById(id), bs = a.boxesShown(), u = bs.find((b) => b != k.from && b != k.to && a.isHome(b.nodeId));
    const x = Math.max(...bs.map((b) => b.pos.x + b.width)) + 250, y = Math.min(...bs.map((b) => b.pos.y));
    return { t: k.to.nodeId, u: u.nodeId, f: k.from.nodeId, moves: [{ waypointId: k.to.nodeId, x, y }, { waypointId: u.nodeId, x: x + k.to.width + 2, y }] };
  }, GOVERNS);
  expect((await server.post("move-many", { diagramId: "d-map", moves: pack.moves })).ok).toBe(true);
  await page.reload();
  await drive.settleData();
  for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
  await drive.settleMotion();
  for (const tour of [false, true]) {
    if (tour) {
      await page.evaluate(() => { const a = window.__declare.find("app"); a.selected = null; a.startTour(a.tours.find((t) => t.diagramId == "d-map").id); });
      await drive.settleMotion();
    }
    // Zoomed on the two, so that 14 px is well short of the next point.
    const ready = async () => {
      await page.evaluate(({ id, t }) => {
        const a = window.__declare.find("app"), c = a.canvas, b = c.nodeById(t);
        c.zoom = 1; c.panX = 260 - b.x; c.panY = 220 - b.y;
        a.cardId = ""; a.selected = null; a.selectLink(c.edgeById(id));
      }, { id: GOVERNS, t: pack.t });
      await drive.settleData();
      await drive.settleMotion();
    };
    // Let go `dx`, `dy` px from a point of a box ("" its middle); then what was marked, and where the end is.
    const drop = async (id, name, dx, dy) => {
      await ready();
      const at = await page.evaluate(({ e, id, name }) => {
        const c = window.__declare.find("app").canvas, k = c.edgeById(e), on = (p) => [c.x + c.panX + p.x * c.zoom, c.y + c.panY + p.y * c.zoom], b = c.nodeById(id);
        return { ring: on(k.endGrip.attachment), to: on(name == "" ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : b.port(name)) };
      }, { e: GOVERNS, id, name });
      const was = await edge(GOVERNS);
      await page.mouse.move(...at.ring);
      await page.mouse.down();
      await page.mouse.move(at.to[0] + dx, at.to[1] + dy, { steps: 6 });
      await drive.settleMotion();
      const held = await page.evaluate((e) => { const a = window.__declare.find("app"), g = a.canvas.edgeById(e).endGrip.goal; return { goal: g == null ? null : [g.box, g.point], outlined: a.landing }; }, GOVERNS);
      await page.mouse.up();
      await drive.settleData();
      await drive.settleMotion();
      const now = await edge(GOVERNS), changed = JSON.stringify(now) != JSON.stringify(was);
      expect([tour, id, name, dx, dy, held.goal != null]).toEqual([tour, id, name, dx, dy, changed]);
      if (changed) {
        expect(now.target).toBe(held.goal[0]);
        if (held.goal[1] != "") expect([now.targetHandle, now.handlesDiagramId]).toEqual([held.goal[1], "d-map"]);
        expect(held.outlined).toBe(held.goal[0] == was.target ? "" : held.goal[0]);
        await drive.call("app", "undo");
        await drive.settleData();
        await drive.settleMotion();
        expect((await edge(GOVERNS)).target).toBe(was.target);
      }
      return changed ? [now.target, now.handlesDiagramId ? now.targetHandle : "best"] : "nowhere";
    };
    // (the end starts on a point none of these asks for)
    if (!tour) {
      await page.evaluate((id) => { const a = window.__declare.find("app"), k = a.canvas.edgeById(id); a.pinLink(k, k.fromPort, "left-bottom"); }, GOVERNS);
      await drive.settleData();
    }
    expect(await drop(pack.u, "top-left", -5, -3)).toEqual([pack.u, "top-left"]);
    expect(await drop(pack.u, "top-left", 8, -5)).toEqual([pack.u, "top-left"]);
    expect(await drop(pack.u, "top-left", 20, -9)).toEqual([pack.u, "best"]);       // near the box, and no point
    expect(await drop(pack.u, "top", 0, -20)).toBe("nowhere");
    expect(await drop(pack.u, "", 0, 0)).toEqual([pack.u, "best"]);
    expect(await drop(pack.t, "right", 3, 0)).toEqual([pack.t, "right"]);           // past its edge, at the neighbour's
    expect(await drop(pack.t, "right", -3, 0)).toEqual([pack.t, "right"]);
    expect(["top", "bottom"]).toContain((await drop(pack.t, "", 0, 0))[1]);         // its own middle: the nearest point
    expect(await drop(pack.t, "bottom", 0, 90)).toBe("nowhere");
    await ready();
    await page.evaluate(() => { const a = window.__declare.find("app"); a.selected = null; });
  }
  await drive.key("Escape");
  await drive.settleMotion();

  sent = await writes();
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The map files are untouched.
  expect(maps()).toEqual(before);
};
