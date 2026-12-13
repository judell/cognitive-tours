// Proof 4: editing, as a person does it. A title, a description and a type edited in the card;
// a waypoint made by double-clicking the diagram, then linked by dragging its grip onto another
// box; that link deleted and the delete undone; a waypoint with links and tour stops deleted and
// that undone. Each edit sends one request, to its own route, with what the server needs; the
// screen follows at once; an undo puts the atlas back exactly as it was. Requests go to stubs
// (stub/api/<route>), so the map files in maps/studio/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/edit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/studio/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.
// What server.mjs does with each request is checked on its own, against a copy of the map: tests/routes.mjs.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "studio");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

const PODCAST = "w-1796923299565-zggpbh";
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';
const title = "app.card.body.content.title";

export default async ({ drive, expect, page }) => {
  const before = maps();
  await drive.settleData();
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET");
  const route = (r) => r.path.split("/declare/api/")[1];
  const lastWrite = async () => (await writes()).at(-1);
  const atlas = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__declare.find("app").files)));
  const record = (id) => page.evaluate((id) => {
    const w = window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id);
    return w ? JSON.parse(JSON.stringify(w)) : null;
  }, id);
  const mentions = async (id) => JSON.stringify(await atlas()).includes(`"${id}"`);
  // A view on the canvas by its node or edge id, as a path verify can press.
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id || v.edgeId == id);
  }, id);

  // ── 1. A title edited in place: Return saves it, once, and the box and the card follow.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  await drive.selectAll(title);
  await drive.type("Make a podcast");
  await drive.key("Enter");
  await drive.settleData();
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(route(sent[0])).toBe("retitle");
  expect(sent[0].body).toEqual({ waypointId: PODCAST, label: "Make a podcast" });
  expect(sent[0].status).toBe(200);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  await expect.text(await onCanvas(PODCAST), "Make a podcast");

  // Escape takes an edit back, and an empty title is not saved: neither sends anything.
  await drive.selectAll(title);
  await drive.type("Not this");
  await drive.key("Escape");
  await drive.settleData();
  expect((await writes()).length).toBe(1);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  if ((await drive.read("app.cardId")) != PODCAST) { await drive.click(await onCanvas(PODCAST)); await drive.settleMotion(); }
  await drive.selectAll(title);
  await drive.key("Backspace");
  await drive.key("Enter");
  await drive.settleData();
  expect((await writes()).length).toBe(1);
  expect(await drive.read("app.card.body.content.title.value")).toBe("Make a podcast");

  // ── 2. A description edited in place: Edit opens a field, Done (leaving it) saves it.
  await drive.click('app.card.body.content."Edit description"');
  await drive.settleMotion();
  await drive.selectAll("app.card.body.content.words");
  await drive.type("Some **new** words.");
  await drive.click('app.card.body.content."Done"');
  await drive.settleData();
  expect(await lastWrite()).toMatchObject({ body: { waypointId: PODCAST, description: "Some **new** words." } });
  expect(route(await lastWrite())).toBe("describe");
  expect((await writes()).length).toBe(2);
  expect((await record(PODCAST)).description).toBe("Some **new** words.");
  await expect.text("app.card.body.content", "Some new words.");

  // ── 3. A waypoint made by double-clicking the empty diagram, where it was clicked.
  await drive.click('app.card.header."Close"');
  await drive.settleMotion();
  const view = await page.evaluate(() => { const c = window.__declare.find("app").canvas; return { panX: c.panX, panY: c.panY, zoom: c.zoom }; });
  await drive.dblclick("app.canvas", 16, 16);
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(3);
  expect(route(sent[2])).toBe("add-waypoint");
  const made = sent[2].body;
  expect(made.id).toMatch(/^w-\d+-[a-z0-9]{1,6}$/);
  expect(made).toMatchObject({ label: "New waypoint", type: "Feature", diagramId: "d-map" });
  expect(Math.abs(made.position.x - ((16 - view.panX) / view.zoom - 98))).toBeLessThan(1);
  expect(Math.abs(made.position.y - ((16 - view.panY) / view.zoom - 30))).toBeLessThan(1);
  expect(await record(made.id)).toMatchObject({ label: "New waypoint", position: made.position });
  // Its card is open with the title ready to type over.
  expect(await drive.read("app.cardId")).toBe(made.id);
  await drive.selectAll(title);
  await drive.type("Grip test");
  await drive.key("Enter");
  await drive.settleData();
  expect(await lastWrite()).toMatchObject({ body: { waypointId: made.id, label: "Grip test" } });

  // ── 4. A link made by dragging the new box's grip onto the nearest other box.
  const aim = await page.evaluate((id) => {
    const app = window.__declare.find("app"), c = app.canvas;
    const boxes = c.surface.childViews.filter((v) => v.nodeId && v.visible);
    const from = boxes.find((b) => b.nodeId == id);
    const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const to = boxes.filter((b) => b != from).sort((p, q) =>
      Math.hypot(mid(p).x - mid(from).x, mid(p).y - mid(from).y) - Math.hypot(mid(q).x - mid(from).x, mid(q).y - mid(from).y))[0];
    const grip = { x: from.x + from.width, y: from.y + from.height / 2 };
    return { target: to.nodeId, dx: (mid(to).x - grip.x) * c.zoom, dy: (mid(to).y - grip.y) * c.zoom };
  }, made.id);
  await drive.drag((await onCanvas(made.id)) + ".grip", aim.dx, aim.dy);
  await drive.settleData();
  sent = await writes();
  expect(sent.length).toBe(5);
  expect(route(sent[4])).toBe("add-link");
  const link = sent[4].body;
  expect(link.id).toMatch(/^e-\d+-[a-z0-9]{1,6}$/);
  expect(link).toMatchObject({ source: made.id, target: aim.target });
  expect(["top", "right", "bottom", "left"]).toContain(link.sourceHandle);
  expect(["top", "right", "bottom", "left"]).toContain(link.targetHandle);
  expect(await page.evaluate((id) => window.__declare.find("app").canvas.surface.childViews.some((v) => v.edgeId == id && v.from && v.to), link.id)).toBe(true);

  // ── 5. That link selected by its pill and deleted, then Undo (⌘Z) puts it back.
  const withLink = await atlas();
  await drive.click((await onCanvas(link.id)) + ".tag");
  await drive.settleMotion();
  await drive.click('app.top."Delete link"');
  await drive.settleData();
  expect(route(await lastWrite())).toBe("delete-link");
  expect((await lastWrite()).body).toEqual({ edgeId: link.id });
  expect(await mentions(link.id)).toBe(false);
  expect(await drive.read("app.selected")).toBe(null);
  await drive.key("Mod+Z");
  await drive.settleData();
  expect(route(await lastWrite())).toBe("restore");
  expect((await lastWrite()).body.removed.edges.map((e) => e.id)).toEqual([link.id]);
  expect(await atlas()).toEqual(withLink);
  expect((await writes()).length).toBe(7);

  // ── 6. A waypoint with links and tour stops deleted from its card: everything that names it
  //       goes; the toast's Undo puts every record back where it was.
  const whole = await atlas();
  const stopsBefore = await drive.read("app.tour.steps.length");
  await drive.click(await onCanvas(PODCAST));
  await drive.settleMotion();
  await drive.click('app.card.header."Delete"');
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("delete-waypoint");
  expect((await lastWrite()).body).toEqual({ waypointId: PODCAST });
  expect(await mentions(PODCAST)).toBe(false);
  expect(await drive.read("app.cardId")).toBe("");
  expect(await drive.read("app.tour.steps.length")).toBeLessThan(stopsBefore);
  expect(await drive.read("app.undoStack.length")).toBe(1);
  await drive.click('app.toast."Undo"');
  await drive.settleData();
  await drive.settleMotion();
  const undone = await lastWrite();
  expect(route(undone)).toBe("restore");
  expect(undone.body.removed.waypoints.map((w) => w.id)).toEqual([PODCAST]);
  expect(undone.body.removed.edges.length).toBeGreaterThan(0);
  expect(undone.body.removed.stops.length).toBeGreaterThan(0);
  expect(await atlas()).toEqual(whole);
  expect(await drive.read("app.tour.steps.length")).toBe(stopsBefore);
  expect(await drive.read("app.undoStack.length")).toBe(0);

  // Every write was answered, in order, and none failed.
  sent = await writes();
  expect(sent.map(route)).toEqual(["retitle", "describe", "add-waypoint", "retitle", "add-link", "delete-link", "restore", "delete-waypoint", "restore"]);
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);

  // ── 6b. The card's type is a pop-up of every type, the waypoint's checked; a pick saves it at
  //        once (set-type) and the box takes that type's fill. Deprecated is dark with white words.
  const box = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return { fill: b.fill, ink: b.childViews[1].textColor };          // the title's words
  }, id);
  await drive.click(await onCanvas(PODCAST));
  await drive.settleMotion();
  const was = (await record(PODCAST)).type;
  await expect.visible("app.card.header.typePick");
  await expect.text("app.card.header.typePick", was);
  await drive.click("app.card.header.typePick");
  await drive.settleMotion();
  const types = ["Goal", "Product", "User Need", "Feature", "ADR", "Code Component", "Operation", "Model", "Data",
    "Test", "Risk", "AI Instruction", "Open Question", "Deprecated", "Group"];
  expect((await drive.read("app.typeMenu.items")).map((i) => i.label)).toEqual(types);
  expect(await page.getByRole("menuitemradio").count()).toBe(types.length);
  for (const t of types) await expect(page.getByRole("menuitemradio", { name: t, exact: true })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: was, exact: true, checked: true })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Operation", exact: true }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("set-type");
  expect((await lastWrite()).body).toEqual({ waypointId: PODCAST, type: "Operation" });
  expect((await lastWrite()).status).toBe(200);
  expect((await record(PODCAST)).type).toBe("Operation");
  expect((await box(PODCAST)).fill).toBe(0xccfbf1);                  // teal-100
  await expect.text("app.card.header.typePick", "Operation");
  await drive.click("app.card.header.typePick");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: "Deprecated", exact: true }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect((await lastWrite()).body).toEqual({ waypointId: PODCAST, type: "Deprecated" });
  expect(await box(PODCAST)).toEqual({ fill: 0x000000, ink: 0xffffff });
  // Picking the type it has already sends nothing.
  const n = (await writes()).length;
  await drive.click("app.card.header.typePick");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: "Deprecated", exact: true }).click();
  await drive.settleData();
  expect((await writes()).length).toBe(n);
  // On a tour the type is plain words again.
  await drive.click("app.stack.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio").first().click();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  await expect.hidden("app.card.header.typePick");
  await drive.click('app.card.header."End tour"');
  await drive.settleMotion();
  expect(await drive.read("app.save.failed")).toBe(false);

  // ── 7. Undo outlives a reload (Bram reloads the pane after a save): delete, reload, and
  //       the top bar's Undo delete still restores it.
  await drive.click(await onCanvas(PODCAST));
  await drive.settleMotion();
  await drive.click('app.card.header."Delete"');
  await drive.settleData();
  expect(await drive.read("app.undoStack.length")).toBe(1);
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.undoStack.length")).toBe(1);
  await drive.click('app.top."Undo delete"');
  await drive.settleData();
  const again = (await writes()).filter((r) => route(r) == "restore").at(-1);
  expect(again.body.removed.waypoints.map((w) => w.id)).toEqual([PODCAST]);
  expect(await drive.read("app.undoStack.length")).toBe(0);
  expect(await page.evaluate(() => sessionStorage.getItem("ct-undo ../maps/studio/"))).toBe("[]");

  // The map files are untouched.
  expect(maps()).toEqual(before);
};
