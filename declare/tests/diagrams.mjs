// Proof 8: diagrams made and renamed in the viewer. Diagrams → New diagram… opens a form by the
// button: a name and a door type, then Create. One write (add-diagram) carries the new diagram
// and its door; the door appears in the middle of the view, labelled with the name, and the viewer
// goes through it (the URL's location), so Back comes back to the door. The tree and the trail
// have the new diagram at once. The last crumb is a field: Return saves a new name (rename-diagram),
// Escape takes it back, an empty name isn't saved. (That nothing is re-read while it is being
// typed in is checked in live.mjs.)
// Requests go to stubs (stub/api/<route>), so the map files in maps/fixture/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/diagrams.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   Run through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).
// What server.mjs does with each request is checked on its own: tests/routes.mjs.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });   // …and this one on a scratch copy, saved by a server.mjs of its own
  // A door's arrow, through its box (a path step by the label's words names the label, not the box).
  const doorOf = (label) => page.evaluate((label) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId && v.visible && v.childViews.some((t) => t.text == label)) + ".door";
  }, label);
  const before = maps();
  await drive.settleData();
  await drive.settleMotion();
  // Writes: every request that isn't a read, less the lines the viewer sends server.mjs's log (api/log).
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  const route = (r) => r.path.split("/declare/api/")[1];
  const lastWrite = async () => (await writes()).at(-1);
  const fileOf = (id) => page.evaluate((id) => {
    const f = window.__declare.find("app").files.find((f) => f.diagram.id == id);
    return f ? JSON.parse(JSON.stringify(f)) : null;
  }, id);
  const crumbs = async () => (await drive.read("app.trail.value.rows")).map((r) => r.name);
  const crumbField = async () => `app.top.crumbs.${(await drive.read("app.trail.value.rows")).length - 1}.name`;   // in the last crumb's row
  expect(await drive.read("app.editable")).toBe(true);
  expect(await drive.read("app.diagramId")).toBe("d-map");

  // ── 1. The Diagrams menu ends with New diagram… and Delete diagram (disabled on Overview); Escape closes the form, sending nothing.
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  const items = await drive.read("app.diagramsMenu.items");
  expect(items.at(-1)).toMatchObject({ id: "delete-diagram", label: "Delete diagram", enabled: false });
  expect(items.at(-3)).toMatchObject({ id: "new-diagram", label: "New diagram…" });
  expect(items.at(-2)).toMatchObject({ id: "open-here", label: "Open the map here", enabled: false });   // on the opening diagram
  expect(items.at(-4).divider).toBe(true);
  await page.getByRole("menuitem", { name: "New diagram…" }).click();
  await drive.settleMotion();
  expect(await drive.read("app.makingDiagram")).toBe(true);
  await expect.visible("app.newDiagram.form");
  expect(await page.evaluate(() => { const a = window.__declare.find("app"); return a.focusedView === a.newDiagram.form.field; })).toBe(true);
  expect(await drive.read("app.newDiagram.form.row.create.disabled")).toBe(true);
  expect(await drive.read("app.newDiagram.form.doorType")).toBe("Feature");
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.makingDiagram")).toBe(false);
  expect((await writes()).length).toBe(0);

  // ── 2. A name and a door type, then Create: one write, the door mid-view, and through it.
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  await page.getByRole("menuitem", { name: "New diagram…" }).click();
  await drive.settleMotion();
  await drive.click("app.newDiagram.form.field");
  await drive.type("  Signal flow ");
  await drive.settleMotion();
  expect(await drive.read("app.newDiagram.form.row.create.disabled")).toBe(false);
  await drive.click("app.newDiagram.form.row.typePick");
  await drive.settleMotion();
  expect((await drive.read("app.doorTypeMenu.items")).map((i) => i.label).length).toBe(21);
  await page.getByRole("menuitemradio", { name: "Tour", exact: true }).click();
  await drive.settleMotion();
  expect(await drive.read("app.newDiagram.form.doorType")).toBe("Tour");
  const view = await page.evaluate(() => { const c = window.__declare.find("app").canvas; return { panX: c.panX, panY: c.panY, zoom: c.zoom, w: c.width, h: c.height }; });
  await drive.click("app.newDiagram.form.row.create");
  await drive.settleData();
  await drive.settleMotion();
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(route(sent[0])).toBe("add-diagram");
  expect(sent[0].status).toBe(200);
  const { diagram, door } = sent[0].body;
  expect(diagram.id).toMatch(/^d-\d+-[a-z0-9]{1,6}$/);
  expect(diagram.name).toBe("Signal flow");
  expect(door.id).toMatch(/^w-\d+-[a-z0-9]{1,6}$/);
  expect(door).toMatchObject({ label: "Signal flow", type: "Tour", diagramId: "d-map" });
  expect(Object.keys(door).sort()).toEqual(["diagramId", "id", "label", "position", "type"]);
  expect(Math.abs(door.position.y - ((view.h / 2 - view.panY) / view.zoom - 30))).toBeLessThan(1);
  expect(await drive.read("app.makingDiagram")).toBe(false);
  expect(await drive.read("app.location.address")).toBe(diagram.id);
  expect(await drive.read("app.diagramId")).toBe(diagram.id);
  expect(await fileOf(diagram.id)).toEqual({ diagram: { id: diagram.id, name: "Signal flow" }, waypoints: [], appearances: [], edges: [], tours: [] });
  expect((await fileOf("d-map")).waypoints.find((w) => w.id == door.id))
    .toEqual({ ...door, opensDiagramId: diagram.id });
  // The tree and the trail have it at once: under Overview, whose door opens it.
  expect((await drive.read("app.tree")).find((r) => r.id == diagram.id)).toEqual({ id: diagram.id, name: "Signal flow", depth: 1 });
  expect(await crumbs()).toEqual(["Overview", "Signal flow"]);
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  expect(await drive.read(`${await crumbField()}.value`)).toBe("Signal flow");
  expect(await drive.read("app.ready")).toBe(true);

  // Back comes back to the door, kept where it was put (its stored position; drawn from it at
  // the window's arrangement, which may push it clear of a neighbour, Dec 14); a double-click
  // goes in again.
  await page.goBack();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe("d-map");
  const box = await page.evaluate((id) => { const b = window.__declare.find("app").canvas.nodeById(id); return b ? { x: b.pos.x, y: b.pos.y } : null; }, door.id);
  expect(box).toEqual(door.position);
  const width = await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).width, door.id);
  expect(width).toBeLessThan(196);
  expect(Math.abs(box.x + width / 2 - (view.w / 2 - view.panX) / view.zoom)).toBeLessThan(1);
  // Going through it: by the viewer's own routine, since the door was made at the canvas's
  // centre, on the Product box, and the arrangement pushes it clear, where its arrow can sit
  // under a link's label; a click on a door's arrow is checked in door.mjs and doors.mjs.
  await drive.call("app", "goThrough", door.id);
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe(diagram.id);

  // ── 3. Renamed from the trail: Return saves it, trimmed; the tree, the menu and the trail follow.
  const field = await crumbField();
  await drive.selectAll(field);
  await drive.type("Signals ");
  await drive.key("Enter");
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(2);
  expect(route(sent[1])).toBe("rename-diagram");
  expect(sent[1].body).toEqual({ diagramId: diagram.id, name: "Signals" });
  expect((await fileOf(diagram.id)).diagram.name).toBe("Signals");
  expect(await crumbs()).toEqual(["Overview", "Signals"]);
  expect((await drive.read("app.tree")).find((r) => r.id == diagram.id).name).toBe("Signals");
  expect((await drive.read("app.diagramsMenu.items")).find((i) => i.id == diagram.id).label).toBe(" Signals");
  // The door keeps its own label (a rename is the diagram's).
  expect((await fileOf("d-map")).waypoints.find((w) => w.id == door.id).label).toBe("Signal flow");

  // Escape takes an edit back; an empty name isn't saved: neither sends anything.
  await drive.selectAll(field);
  await drive.type("Not this");
  await drive.key("Escape");
  await drive.settleData();
  expect((await writes()).length).toBe(2);
  expect(await drive.read(`${field}.value`)).toBe("Signals");
  await drive.selectAll(field);
  await drive.key("Backspace");
  await drive.key("Enter");
  await drive.settleData();
  await drive.settleMotion();
  expect((await writes()).length).toBe(2);
  expect((await fileOf(diagram.id)).diagram.name).toBe("Signals");
  expect(await drive.read(`${field}.shown`)).toBe("Signals");

  // ── 4. Return in the name field creates too; a new diagram can be made from inside another.
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  await page.getByRole("menuitem", { name: "New diagram…" }).click();
  await drive.settleMotion();
  expect(await drive.read("app.newDiagram.form.name")).toBe("");             // a fresh form
  expect(await drive.read("app.newDiagram.form.doorType")).toBe("Feature");
  await drive.click("app.newDiagram.form.field");
  await drive.type("Deeper");
  await drive.key("Enter");
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(3);
  expect(route(sent[2])).toBe("add-diagram");
  expect(sent[2].body.door).toMatchObject({ label: "Deeper", type: "Feature", diagramId: diagram.id });
  const deeper = sent[2].body.diagram.id;
  expect(await drive.read("app.diagramId")).toBe(deeper);
  expect(await crumbs()).toEqual(["Overview", "Signals", "Deeper"]);
  expect((await drive.read("app.tree")).find((r) => r.id == deeper).depth).toBe(2);

  // ── 5. Delete diagram removes the current child diagram, navigates up, clears its door, and Undo brings it back.
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  expect((await drive.read("app.diagramsMenu.items")).at(-1)).toMatchObject({ id: "delete-diagram", label: "Delete diagram", enabled: true });
  await page.getByRole("menuitem", { name: "Delete diagram" }).click();
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(4);
  expect(route(sent[3])).toBe("delete-diagram");
  expect(sent[3].body).toEqual({ diagramId: deeper });
  expect(await drive.read("app.diagramId")).toBe(diagram.id);
  expect(await fileOf(deeper)).toBe(null);
  expect((await fileOf(diagram.id)).waypoints.find((w) => w.id == sent[2].body.door.id).opensDiagramId).toBe(null);
  expect((await drive.read("app.tree")).some((r) => r.id == deeper)).toBe(false);
  const gone = server.texts();
  expect(`${deeper}.json` in gone).toBe(false);
  await drive.call("app", "undo");
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.length).toBe(5);
  expect(route(sent[4])).toBe("undo");
  expect(`${deeper}.json` in server.texts()).toBe(true);
  expect(await drive.read("app.diagramId")).toBe(diagram.id);                // the door to it shows here, so the viewer stays
  expect((await fileOf(deeper)).diagram.name).toBe("Deeper");
  expect((await fileOf(diagram.id)).waypoints.find((w) => w.id == sent[2].body.door.id).opensDiagramId).toBe(deeper);

  // ── A Tour's door starts the first tour of the diagram it opens, at stop 1, and Back returns. With
  //    no tour there it opens the diagram (as "Signal flow"'s did, above), and so does any other door.
  const POD = "w-1796923299565-zggpbh";
  const through = async (from) => {
    await page.evaluate((from) => { window.__declare.find("app").location.address = from; }, from);
    await drive.settleMotion();
    const says = await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).door.accessibilityLabel, POD);
    await drive.call("app", "goThrough", POD);
    await drive.settleMotion();
    expect([await drive.read("app.waiting"), await drive.read("app.card.visible")]).toEqual([await drive.read("app.touring"), false]);   // a tour waits, with no card
    return [says, await drive.read("app.location.address"), await drive.read("app.touring")];
  };
  await page.evaluate(() => {                                // on the page only: the fixture's one tour is on Overview
    const a = window.__declare.find("app"), i = a.files.findIndex((f) => f.diagram.id == "d-podcast"), f = a.files[i];
    a.atlas.set(["files", i, "tours"], [{ id: "t-none", name: "No stops", diagramId: "d-podcast", stops: [] },
      { id: "t-door", name: "Round the podcast", diagramId: "d-podcast", stops: f.waypoints.slice(0, 2).map((w) => ({ waypointId: w.id })) }]);
  });
  await drive.settleMotion();
  expect(await through("d-map")).toEqual(["Opens Podcast", "d-podcast", false]);
  await drive.call("app", "setType", POD, "Tour");
  await drive.settleData();
  expect(await through("d-map")).toEqual(["Starts the tour Round the podcast", "d-podcast/t-door/1", true]);
  expect(await drive.read("app.tour.stepIndex")).toBe(0);
  await page.goBack();
  await drive.settleMotion();
  expect([await drive.read("app.diagramId"), await drive.read("app.touring")]).toEqual(["d-map", false]);
  await page.goForward();                                    // and Forward takes it up again
  await drive.settleMotion();
  expect([await drive.read("app.location.address"), await drive.read("app.touring")]).toEqual(["d-podcast/t-door/1", true]);

  sent = await writes();
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The map files are untouched.
  expect(maps()).toEqual(before);
};
