// Proof 11: a waypoint shown on another diagram. On its home diagram, the card offers Show on…, a
// pop-up of the diagrams it isn't on yet (not its home, not the diagram a door opens, not one it
// already appears on); a pick places it in the middle of that diagram's content (add-appearance)
// and the card and the message line say where. There, its card offers Remove from this diagram, which takes
// the appearance away, not the waypoint (remove-appearance); Undo puts it back exactly.
// Requests go to stubs (stub/api/<route>), so the map files in maps/fixture/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/appear.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   Run through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).
// What server.mjs does with each request is checked on its own: tests/routes.mjs.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

const PROVIDER = "w-1796978839957-ka0m84", PODCAST = "w-1796923299565-zggpbh";
const content = "app.card.body.content";

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });   // …and this one on a scratch copy, saved by a server.mjs of its own
  const before = maps();
  await drive.settleData();
  await drive.settleMotion();
  // Writes: every request that isn't a read, less the lines the viewer sends server.mjs's log (api/log).
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  const route = (r) => r.path.split("/declare/api/")[1];
  const lastWrite = async () => (await writes()).at(-1);
  const atlas = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__declare.find("app").files)));
  const fileOf = async (id) => (await atlas()).find((f) => f.diagram.id == id);
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id && v.visible);
  }, id);
  const onScreen = (id) => page.evaluate((id) => window.__declare.find("app").canvas.surface.childViews.some((v) => v.nodeId == id && v.visible), id);
  const open = async (id) => { await drive.click(await onCanvas(id)); await drive.settleMotion(); expect(await drive.read("app.cardShown.id")).toBe(id); };
  const go = async (d) => { await page.evaluate((d) => { window.__declare.find("app").location.address = d; }, d); await drive.settleData(); await drive.settleMotion(); };
  expect(await drive.read("app.editable")).toBe(true);
  const tree = (await drive.read("app.tree")).map((r) => r.id);

  // ── 1. A waypoint on its home diagram: Show on… lists every other diagram it isn't on.
  await open(PROVIDER);
  await expect.visible(`${content}.places.showOn`);
  await expect.hidden(`${content}.places.removeHere`);
  await expect.hidden(`${content}.alsoOn`);
  let rows = (await drive.read("app.showOnMenu.items")).map((i) => i.id);
  expect(rows).toEqual(tree.filter((d) => d != "d-map"));
  // A door's list leaves out the diagram it opens.
  await open(PODCAST);
  const opens = await drive.read("app.cardShown.opensDiagramId");
  expect(opens).toBe("d-podcast");
  expect((await drive.read("app.showOnMenu.items")).map((i) => i.id)).toEqual(tree.filter((d) => d != "d-map" && d != opens));

  // ── 2. Show on → Podcast: one add-appearance, in the middle of Podcast's content; the card says where.
  await open(PROVIDER);
  const providerWidth = await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).width, PROVIDER);
  await drive.click(`${content}.places.showOn`);
  await drive.settleMotion();
  await page.getByRole("menuitem", { name: /Podcast$/ }).click();
  await drive.settleData();
  await drive.settleMotion();
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(route(sent[0])).toBe("add-appearance");
  const at = sent[0].body.position;
  expect(sent[0].body).toEqual({ waypointId: PROVIDER, diagramId: "d-podcast", position: at });
  expect((await fileOf("d-podcast")).appearances).toEqual([{ waypointId: PROVIDER, diagramId: "d-podcast", position: at }]);
  await expect.text(`${content}.alsoOn`, "Also on: Podcast");
  await expect.text("app.foot.line", "Shown on “Podcast”");
  expect((await drive.read("app.showOnMenu.items")).map((i) => i.id)).toEqual(tree.filter((d) => d != "d-map" && d != "d-podcast"));
  expect(await drive.read("app.cardShown.id")).toBe(PROVIDER);

  // ── 3. On Podcast it is there, where it was put; its card offers Remove from this diagram.
  await go("d-podcast");
  const bounds = await page.evaluate((id) => {
    const canvas = window.__declare.find("app").canvas;
    const boxes = canvas.surface.childViews.filter((v) => v.visible && v.nodeId && v.nodeId !== id);
    const left = Math.min(...boxes.map((b) => b.x));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + 80));
    return { left, right, top, bottom };
  }, PROVIDER);
  expect(Math.abs(at.x + providerWidth / 2 - (bounds.left + bounds.right) / 2)).toBeLessThan(1);
  expect(at.y).toBe(Math.round((bounds.top + bounds.bottom) / 2 - 30));
  expect(await onScreen(PROVIDER)).toBe(true);
  expect(await page.evaluate((id) => { const b = window.__declare.find("app").canvas.nodeById(id); return { x: b.x, y: b.y }; }, PROVIDER)).toEqual(at);
  await open(PROVIDER);
  await expect.visible(`${content}.places.removeHere`);
  await expect.hidden(`${content}.places.showOn`);
  await expect.text(`${content}.alsoOn`, "Also on: Overview");
  const withIt = await atlas();

  // ── 4. Remove from this diagram: the appearance goes, the waypoint stays at home; Undo puts it back.
  await drive.click(`${content}.places.removeHere`);
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("remove-appearance");
  expect((await lastWrite()).body).toEqual({ waypointId: PROVIDER, diagramId: "d-podcast" });
  expect((await fileOf("d-podcast")).appearances).toEqual([]);
  expect((await fileOf("d-map")).waypoints.some((w) => w.id == PROVIDER)).toBe(true);
  expect(await onScreen(PROVIDER)).toBe(false);
  expect(await drive.read("app.cardId")).toBe("");
  expect((await drive.read("app.edits"))[0].label).toMatch(/^Removed “.*” from “Podcast”$/);
  await drive.call("app", "undo");
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("undo");
  expect(JSON.parse(server.texts()["d-podcast.json"]).appearances).toEqual([{ waypointId: PROVIDER, diagramId: "d-podcast", position: at }]);
  expect(await atlas()).toEqual(withIt);
  expect(await onScreen(PROVIDER)).toBe(true);
  expect(await drive.read("app.diagramId")).toBe("d-podcast");

  // ── 5. Removed for good; back on Overview, Show on… lists Podcast again.
  await open(PROVIDER);
  await drive.click(`${content}.places.removeHere`);
  await drive.settleData();
  await go("d-map");
  await open(PROVIDER);
  await expect.hidden(`${content}.alsoOn`);
  expect((await drive.read("app.showOnMenu.items")).map((i) => i.id)).toEqual(tree.filter((d) => d != "d-map"));
  // On a tour, neither is offered.
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio").first().click();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  await drive.click("app.tools.next");   // the first press shows stop 1
  await drive.settleMotion();
  await expect.hidden(`${content}.places`);
  await drive.key("Escape");   // ends the tour: a stop's card has no End tour (Dec 14)
  await drive.settleMotion();
  sent = await writes();
  expect(sent.map(route)).toEqual(["add-appearance", "remove-appearance", "undo", "remove-appearance"]);
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The map files are untouched.
  expect(maps()).toEqual(before);
};
