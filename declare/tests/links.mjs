// Proof 10: a link's card. Selecting a link by its pill opens its card in the waypoint card's
// place: its two ends, its label in a field (Return or leaving it saves; empty takes the label
// off), the symbol at each end (a pop-up of none, arrow, diamond, circle, socket, bar), the line
// (solid, dashed, dotted) and Delete. Each change is one set-link, the screen follows at once, and
// a choice it already has sends nothing. Escape, Close or a waypoint's card closes it. A link made
// from a grip opens its card with the label field ready, as a label prompt does. An end dragged to
// another point of its box is saved and stays there as boxes move and the window changes.
// Requests go to stubs (stub/api/<route>), so the map files in maps/fixture/ are left as they were.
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

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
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
  expect(route(await lastWrite())).toBe("restore");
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
    return { id: k.edgeId, box: k.from.nodeId, x: Math.round(2 * t.x - s.x), y: Math.round(2 * t.y - s.y) };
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

  sent = await writes();
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The map files are untouched.
  expect(maps()).toEqual(before);
};
