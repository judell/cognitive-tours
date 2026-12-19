// Proof 9: tours made and edited in the viewer. Tours → New tour… makes a tour on the diagram
// shown (add-tour) and picks it; a waypoint's card then offers Add to tour, which appends it
// (set-tour, stops); the card edits the tour's name and description (set-tour); read from the
// menu, a stop can be taken out (Remove from tour) and its card stays, off the tour; Tours →
// Delete tour deletes the tour picked (delete-tour), and Undo puts it back exactly.
// Requests go to stubs (stub/api/<route>), so the map files in maps/fixture/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/tour-edit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   Run through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).
// What server.mjs does with each request is checked on its own: tests/routes.mjs.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

const PODCAST = "w-1796923299565-zggpbh", PROVIDER = "w-1796978839957-ka0m84", STUDIO = "w-1796923299528-hw5hym";
const part = "app.card.tourPart";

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
  const tourIn = async (id) => (await atlas()).flatMap((f) => (f.tours ?? []).map((t) => ({ ...t, file: f.diagram.id }))).find((t) => t.id == id) ?? null;
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id);
  }, id);
  const open = async (id) => { await drive.click(await onCanvas(id)); await drive.settleMotion(); expect(await drive.read("app.cardShown.id")).toBe(id); };
  const badge = (id) => page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).stopNumber, id);
  const menu = async () => { await drive.click("app.tools.tours"); await drive.settleMotion(); };
  expect(await drive.read("app.editable")).toBe(true);

  // ── 1. The Tours menu ends with New tour… and Delete tour, which waits for a pick.
  let items = await drive.read("app.toursMenu.items");
  expect(items.slice(-3).map((i) => i.id ?? (i.divider ? "—" : ""))).toEqual(["—", "new-tour", "delete-tour"]);
  expect(items.at(-1).enabled).toBe(false);
  expect(await drive.read("app.pickedTour")).toBe(null);

  // ── 2. New tour: a name, then Return. It belongs to the diagram shown, has no stops, and is the pick.
  await menu();
  await page.getByRole("menuitem", { name: "New tour…" }).click();
  await drive.settleMotion();
  await expect.visible("app.newTour.form");
  expect(await page.evaluate(() => { const a = window.__declare.find("app"); return a.focusedView === a.newTour.form.field; })).toBe(true);
  expect(await drive.read("app.newTour.form.row.create.disabled")).toBe(true);
  await drive.type("Quick look");
  await drive.key("Enter");
  await drive.settleData();
  await drive.settleMotion();
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(route(sent[0])).toBe("add-tour");
  const tid = sent[0].body.id;
  expect(tid).toMatch(/^t-\d+-[a-z0-9]{1,6}$/);
  expect(sent[0].body).toEqual({ id: tid, name: "Quick look", diagramId: "d-map" });
  expect(await drive.read("app.makingTour")).toBe(false);
  expect(await tourIn(tid)).toEqual({ id: tid, name: "Quick look", description: "", diagramId: "d-map", stops: [], file: "d-map" });
  expect(await drive.read("app.pickedTour.id")).toBe(tid);
  expect(await drive.read("app.touring")).toBe(false);
  expect((await drive.read("app.toursMenu.items")).find((i) => i.id == "tour:" + tid)).toMatchObject({ checked: true });
  expect((await drive.read("app.toursMenu.items")).at(-1).enabled).toBe(true);
  await expect.text("app.foot", "Tour “Quick look”: open a waypoint to add it.");
  await expect.visible('app.foot."Done with tour"');

  // ── 3. Add to tour, from a waypoint's card: appended at the end, numbered on the diagram.
  await open(PODCAST);
  await expect.visible(part);
  expect(await drive.read(`${part}.tourName.value`)).toBe("Quick look");
  await expect.visible(`${part}.stops.addStop`);
  await expect.hidden(`${part}.stops.removeStop`);
  await drive.click(`${part}.stops.addStop`);
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("set-tour");
  expect((await lastWrite()).body).toEqual({ tourId: tid, stops: [{ waypointId: PODCAST }] });
  expect(await badge(PODCAST)).toBe(1);
  await expect.hidden(`${part}.stops.addStop`);
  await expect.visible(`${part}.stops.removeStop`);
  for (const id of [PROVIDER, STUDIO]) {
    await open(id);
    await drive.click(`${part}.stops.addStop`);
    await drive.settleData();
  }
  expect((await lastWrite()).body).toEqual({ tourId: tid, stops: [PODCAST, PROVIDER, STUDIO].map((w) => ({ waypointId: w })) });
  expect((await tourIn(tid)).stops.map((s) => s.waypointId)).toEqual([PODCAST, PROVIDER, STUDIO]);
  expect([await badge(PODCAST), await badge(PROVIDER), await badge(STUDIO)]).toEqual([1, 2, 3]);
  expect((await writes()).length).toBe(4);

  // ── 4. The tour's name, edited in the card: Return saves it; an empty name isn't saved.
  await drive.selectAll(`${part}.tourName`);
  await drive.type("A quick look");
  await drive.key("Enter");
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ tourId: tid, name: "A quick look" });
  expect((await tourIn(tid)).name).toBe("A quick look");
  expect((await drive.read("app.toursMenu.items")).find((i) => i.id == "tour:" + tid).label).toBe(" A quick look");
  await drive.selectAll(`${part}.tourName`);
  await drive.key("Backspace");
  await drive.key("Enter");
  await drive.settleData();
  expect((await writes()).length).toBe(5);
  expect(await drive.read(`${part}.tourName.shown`)).toBe("A quick look");

  // …and its description: leaving the field saves it.
  await drive.click(`${part}.tourAbout`);
  await drive.type("Three stops, *quickly*.");
  await drive.click(`${part}.tourName`);
  await drive.settleData();
  expect((await lastWrite()).body).toEqual({ tourId: tid, description: "Three stops, *quickly*." });
  expect((await tourIn(tid)).description).toBe("Three stops, *quickly*.");
  expect((await writes()).length).toBe(6);

  // ── 5. Read it from the menu; at stop 2, Remove from tour: the card stays, off the tour.
  await menu();
  await page.getByRole("menuitemradio", { name: /A quick look/ }).click();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  await drive.click("app.tools.next");   // the first press shows stop 1
  await drive.settleMotion();
  await expect.text("app.card.header.stepper.count", "1 of 3");
  await drive.click("app.tools.next");
  await drive.settleMotion();
  expect(await drive.read("app.tour.stepId")).toBe(PROVIDER);
  await expect.visible(`${part}.stops.removeStop`);
  await drive.click(`${part}.stops.removeStop`);
  await drive.settleData();
  await drive.settleMotion();
  expect((await lastWrite()).body).toEqual({ tourId: tid, stops: [{ waypointId: PODCAST }, { waypointId: STUDIO }] });
  expect(await drive.read("app.touring")).toBe(false);
  expect(await drive.read("app.cardShown.id")).toBe(PROVIDER);
  expect(await drive.read("app.pickedTour.id")).toBe(tid);
  await expect.visible(`${part}.stops.addStop`);
  expect([await badge(PODCAST), await badge(PROVIDER), await badge(STUDIO)]).toEqual([1, 0, 2]);

  // ── 6. Delete tour deletes the pick; Undo puts the tour back as it was.
  const withTour = await atlas();
  await menu();
  await page.getByRole("menuitem", { name: "Delete tour" }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("delete-tour");
  expect((await lastWrite()).body).toEqual({ tourId: tid });
  expect(await tourIn(tid)).toBe(null);
  expect(await drive.read("app.pickedTour")).toBe(null);
  expect(await drive.read("app.card.tourPart")).toBe(null);
  expect((await drive.read("app.edits"))[0]).toMatchObject({ label: "Deleted the tour “A quick look”", undone: false });
  await drive.call("app", "undo");
  await drive.settleData();
  await drive.settleMotion();
  expect(route(await lastWrite())).toBe("undo");
  expect(JSON.parse(server.texts()["d-map.json"]).tours.find((t) => t.id == tid)).toMatchObject({ name: "A quick look", description: "Three stops, *quickly*.", diagramId: "d-map" });
  // All as it was, but for the times the server stamps on a tour, which a re-read brings in.
  const unstamped = (fs) => fs.map((f) => ({ ...f, tours: f.tours.map(({ createdAt, updatedAt, ...t }) => t) }));
  expect(unstamped(await atlas())).toEqual(unstamped(withTour));
  expect((await drive.read("app.edits"))[0].undone).toBe(true);

  // ── 7. Done with tour lets the pick go; the map's own tour, read and ended, leaves none picked.
  await menu();
  await page.getByRole("menuitemradio", { name: /The transcription pipeline/ }).click();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  expect(await drive.read("app.pickedTour.name")).toBe("The transcription pipeline");
  await drive.key("Escape");   // ends the tour: a stop's card has no End tour (Dec 14)
  await drive.settleMotion();
  expect(await drive.read("app.pickedTour")).toBe(null);
  expect(await badge(PODCAST)).toBe(0);
  // Reading a tour, a waypoint off it opens its card, the tour still picked, to add it; Done with
  // tour lets it go.
  await menu();
  await page.getByRole("menuitemradio", { name: /A quick look/ }).click();
  await drive.settleMotion();
  // The tour is paused, not ended (838ca6f, Dec 13): the card is that waypoint's, to add it, and
  // Back to tour returns to the stop. Escape then ends the tour, and with it the pick.
  await open(PROVIDER);
  expect(await drive.read("app.touring")).toBe(true);
  expect(await drive.read("app.previewing")).toBe(true);
  expect(await drive.read("app.pickedTour.id")).toBe(tid);
  await expect.visible(`${part}.stops.addStop`);
  await drive.click('app.card.header."Back to tour"');
  await drive.settleMotion();
  expect(await drive.read("app.previewing")).toBe(false);
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.pickedTour")).toBe(null);
  expect(await drive.read("app.card.tourPart")).toBe(null);
  expect(await badge(PODCAST)).toBe(0);

  sent = await writes();
  expect(sent.map(route)).toEqual(["add-tour", "set-tour", "set-tour", "set-tour", "set-tour", "set-tour", "set-tour", "delete-tour", "undo"]);
  expect(sent.every((r) => r.status == 200)).toBe(true);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The map files are untouched.
  expect(maps()).toEqual(before);
};
