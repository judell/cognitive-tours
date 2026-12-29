// Undo and redo, as a person does them, against a real server.mjs on a scratch copy of maps/fixture/:
// ⌘Z and ⇧⌘Z, left to the typing in a field; an undo pressed before the edit has been saved, or
// after one that was refused; the toolbar's list, newest first, its rows marked under the pointer, a
// pick back and a pick forward, and one from a list that has since changed; the jump to the edit's
// diagram, or staying where the change shows; a diagram made and undone while it is shown; an undo
// refused, said in the message line; the same history after a reload and after an edit made elsewhere.
// What the server does with each step is checked byte for byte in routes.mjs.
//   declare/tests/run-verify.sh undo
// serveMap is also what edit, links, appear, diagrams, tour-edit and cross-out run on, for their undo.

import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadFixture } from "./fixture.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// The page's map and its api, answered by a server.mjs of its own on a scratch copy of the
// fixture, gone when the script ends.
export async function serveMap({ drive, page }) {
  const home = mkdtempSync(join(tmpdir(), "ct-undo-")), dir = join(home, "fixture");
  cpSync(join(repo, "maps", "fixture"), dir, { recursive: true, filter: (p) => !/\.(journal|server|history)\./.test(p) });
  const child = spawn(process.execPath, [join(repo, "server.mjs"), "--map", dir, "--port", "0"], { stdio: ["ignore", "pipe", "inherit"] });
  process.on("exit", () => { child.kill(); rmSync(home, { recursive: true, force: true }); });
  const port = /127\.0\.0\.1:(\d+)/.exec(String(await new Promise((ok) => child.stdout.once("data", ok))))[1];
  const ask = (path, init) => fetch(`http://127.0.0.1:${port}${path}`, init);
  const map = { down: false };           // true: nothing answers
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", async ({ requestId, request }) => {
    if (map.down) return cdp.send("Fetch.failRequest", { requestId, errorReason: "ConnectionRefused" }).catch(() => {});
    const path = new URL(request.url).pathname.replace(/^.*(?=\/(declare\/api|maps\/fixture)\/)/, "");
    const r = await ask(path, { method: request.method, body: request.method === "POST" ? request.postData : undefined });
    await cdp.send("Fetch.fulfillRequest", { requestId, responseCode: r.status,
      responseHeaders: [{ name: "Content-Type", value: r.headers.get("content-type") }, { name: "Cache-Control", value: "no-store" }],
      body: Buffer.from(await r.arrayBuffer()).toString("base64") }).catch(() => {});   // the page has gone
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/*" }, { urlPattern: "*/maps/fixture/*" }] });
  await page.reload();
  await drive.settleData();
  for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
  await drive.settleMotion();
  return Object.assign(map, {
    dir,
    texts: () => Object.fromEntries(readdirSync(dir).filter((n) => n.endsWith(".json")).sort().map((n) => [n, readFileSync(join(dir, n), "utf-8")])),
    post: async (route, body = {}) => (await ask(`/declare/api/${route}`, { method: "POST", body: JSON.stringify(body) })).json(),
    steps: async () => (await (await ask("/declare/api/history")).json()).steps,
  });
}

const PODCAST = "w-1796923299565-zggpbh", PROVIDER = "w-1796978839957-ka0m84";
const title = "app.card.body.content.title";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });
  const pristine = server.texts();
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); await drive.settleData(); };
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log")).map((r) => r.path.split("/declare/api/")[1]);
  const record = (id) => page.evaluate((id) => {
    const w = window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id);
    return w ? JSON.parse(JSON.stringify(w)) : null;
  }, id);
  const onCanvas = (id) => page.evaluate((id) => "app.canvas.surface." + window.__declare.find("app").canvas.surface.childViews.findIndex((v) => v.nodeId == id), id);
  const go = async (id) => { await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, id); await settle(); };
  const labels = async () => (await drive.read("app.edits")).map((e) => [e.label, e.undone]);
  const was = await record(PODCAST);

  // ── 1. Nothing to undo: the mark is dimmed and ⌘Z sends nothing.
  expect(await drive.read("app.editable")).toBe(true);
  expect(await drive.read("app.tools.undo.disabled")).toBe(true);
  await drive.key("Mod+Z");
  await settle();
  expect(await writes()).toEqual([]);

  // ── 2. A move, a title and a type, each taken back by ⌘Z and made again by ⇧⌘Z. The screen
  //       follows, and the files are as they were.
  await drive.drag(await onCanvas(PODCAST), 60, 40);
  await settle();
  const moved = server.texts(), movedTo = (await record(PODCAST)).position;
  expect(movedTo.x == was.position.x).toBe(false);
  await drive.click(await onCanvas(PODCAST));
  await settle();
  await drive.selectAll(title);
  await drive.type("Make a podcast");
  // While a field is being typed in, ⌘Z and ⇧⌘Z are the typing's.
  await drive.key("Mod+Z");
  await drive.key("Mod+Shift+Z");
  await settle();
  expect(await writes()).toEqual(["move"]);
  await drive.key("Escape");
  await settle();
  if ((await drive.read("app.cardId")) != PODCAST) { await drive.click(await onCanvas(PODCAST)); await settle(); }
  await drive.selectAll(title);
  await drive.type("Make a podcast");
  await drive.key("Enter");
  await settle();
  await drive.call("app", "setType", PODCAST, "Risk");
  await settle();
  const all = server.texts();
  expect(await drive.read("app.tools.undo.disabled")).toBe(false);
  expect(await labels()).toEqual([["Made “Make a podcast” a Risk", false], ["Retitled “Make a podcast”", false], [`Moved “${was.label}”`, false]]);
  await drive.click("app.card.header.\"Close\"");
  await settle();
  await drive.key("Mod+Z");
  await settle();
  expect((await record(PODCAST)).type).toBe(was.type);
  await drive.key("Mod+Z");
  await settle();
  expect((await record(PODCAST)).label).toBe(was.label);
  expect(server.texts()).toEqual(moved);
  await drive.key("Mod+Z");
  await settle();
  expect(await record(PODCAST)).toEqual(was);
  expect(await page.evaluate((id) => { const b = window.__declare.find("app").canvas.nodeById(id); return { x: b.pos.x, y: b.pos.y }; }, PODCAST)).toEqual(was.position);
  expect(server.texts()).toEqual(pristine);
  expect((await labels()).map((l) => l[1])).toEqual([true, true, true]);
  for (let i = 0; i < 3; i++) { await drive.key("Mod+Shift+Z"); await settle(); }
  expect(server.texts()).toEqual(all);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  await drive.key("Mod+Shift+Z");                        // nothing left to redo: nothing sent
  await settle();
  expect((await writes()).slice(3)).toEqual(["undo", "undo", "undo", "redo", "redo", "redo"]);

  // Return saves a title and leaves the field focused: ⌘Z then takes back the title, not letters.
  await drive.click(await onCanvas(PODCAST));
  await settle();
  await drive.selectAll(title);
  await drive.type("Just typed");
  await drive.key("Enter");
  await drive.key("Mod+Z");
  await settle();
  expect((await writes()).slice(9)).toEqual(["retitle", "undo"]);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  expect(await drive.read(`${title}.shown`)).toBe("Make a podcast");
  expect(server.texts()).toEqual(all);
  await drive.click('app.card.header."Close"');
  await settle();

  // ── 3. Undo pressed before the edit is saved takes that edit back, not the one before it.
  await page.evaluate((id) => { const app = window.__declare.find("app"); app.retitle(id, "Quickly"); app.undo(); }, PODCAST);
  await settle();
  expect((await writes()).slice(-2)).toEqual(["retitle", "undo"]);
  expect(server.texts()).toEqual(all);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  expect((await labels())[0]).toEqual(["Retitled “Quickly”", true]);
  // An edit the server refuses, with the undo already behind it: the undo was for that edit. It
  // goes from the screen, and the one saved before it stays.
  const before = (await writes()).length;
  await page.evaluate((id) => {
    const app = window.__declare.find("app");
    const i = app.files.findIndex((f) => f.waypoints.some((w) => w.id == id)), k = app.files[i].waypoints.findIndex((w) => w.id == id);
    app.atlas.set(["files", i, "waypoints", k, "label"], "Refused");
    app.save.send("retitle", { waypointId: id, label: "  " });
    app.undo();
  }, PODCAST);
  await settle();
  expect((await writes()).slice(before)).toEqual(["retitle"]);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  expect(server.texts()).toEqual(all);
  expect(await drive.read("app.save.failed")).toBe(false);
  // The same with the refusal already shown.
  await page.evaluate((id) => {
    const app = window.__declare.find("app");
    const i = app.files.findIndex((f) => f.waypoints.some((w) => w.id == id)), k = app.files[i].waypoints.findIndex((w) => w.id == id);
    app.atlas.set(["files", i, "waypoints", k, "label"], "Refused");
    app.save.send("retitle", { waypointId: id, label: "  " });
  }, PODCAST);
  await settle();
  expect(await drive.read("app.save.failed")).toBe(true);
  expect((await record(PODCAST)).label).toBe("Refused");
  await drive.key("Mod+Z");
  await settle();
  expect((await writes()).slice(before)).toEqual(["retitle", "retitle"]);
  expect((await record(PODCAST)).label).toBe("Make a podcast");
  expect(await drive.read("app.save.failed")).toBe(false);

  // With no answer at all, the edit stays on the screen and is still said to be unsaved, until the
  // map can be read again.
  server.down = true;
  await page.evaluate((id) => { const app = window.__declare.find("app"); app.retitle(id, "Offline"); }, PODCAST);
  await settle();
  await drive.key("Mod+Z");
  await settle();
  expect([(await record(PODCAST)).label, await drive.read("app.save.failed")]).toEqual(["Offline", true]);
  server.down = false;
  for (let i = 0; i < 4 && (await drive.read("app.save.failed")); i++) { await drive.waitReal(2200); await settle(); }
  expect([(await record(PODCAST)).label, await drive.read("app.save.failed")]).toEqual(["Make a podcast", false]);
  expect(server.texts()).toEqual(all);

  // ── 4. The list: newest first, the undone one dimmed at the top. The pointer marks what a pick takes.
  const row = async (i) => page.evaluate((i) => "app.undoMenu.list." + window.__declare.find("app").undoMenu.list.childViews.findIndex((v) => v.rowIndex == i), i);
  const open = async () => { await drive.click("app.tools.undo"); await settle(); expect(await drive.read("app.undoOpen")).toBe(true); };
  const marked = () => page.evaluate(() => window.__declare.find("app").undoMenu.list.childViews.filter((v) => v.marked).map((v) => v.rowIndex));
  await open();
  expect((await labels()).map((l) => l[0])).toEqual(["Retitled “Quickly”", "Made “Make a podcast” a Risk", "Retitled “Make a podcast”", `Moved “${was.label}”`]);
  await expect.text(await row(1), "Made “Make a podcast” a Risk");
  await expect.text(await row(1), "Overview, ");
  expect(await drive.read(`${await row(0)}.opacity`)).toBeLessThan(1);
  expect(await drive.read(`${await row(1)}.opacity`)).toBe(1);
  await drive.hover(await row(2));
  await settle();
  expect(await marked()).toEqual([1, 2]);
  await expect.text("app.undoMenu.says", "Undo these 2 steps");
  await drive.click(await row(2));
  await settle();
  expect(await drive.read("app.undoOpen")).toBe(false);
  expect(server.texts()).toEqual(moved);
  expect((await record(PODCAST)).label).toBe(was.label);
  expect((await labels()).map((l) => l[1])).toEqual([true, true, true, false]);
  // Forward again, to a dimmed one: it and the undone ones older than it.
  await open();
  await drive.hover(await row(1));
  await settle();
  expect(await marked()).toEqual([1, 2]);
  await expect.text("app.undoMenu.says", "Redo these 2 steps");
  await drive.click(await row(1));
  await settle();
  expect(server.texts()).toEqual(all);
  expect((await record(PODCAST)).type).toBe("Risk");
  // The map changed while the list was open: the pick does nothing, and says so.
  await open();
  await server.post("retitle", { waypointId: PROVIDER, label: "Meanwhile" });
  const meanwhile = server.texts();
  await drive.click(await row(1));
  await settle();
  expect(server.texts()).toEqual(meanwhile);
  await expect.text("app.foot.alert", "the list of edits has changed");
  // An edit made elsewhere is in this tab's list too, and can be undone here.
  for (let i = 0; i < 4 && (await record(PROVIDER)).label != "Meanwhile"; i++) { await drive.waitReal(2200); await settle(); }
  expect((await labels())[0]).toEqual(["Retitled “Meanwhile”", false]);
  expect((await labels()).length).toBe(4);               // and it discarded the undone one
  await drive.key("Mod+Z");
  await settle();
  expect(server.texts()).toEqual(all);
  expect(await drive.read("app.undoNote")).toBe("");

  // ── 5. An edit on another diagram: undoing it goes there. One that shows here too: it stays.
  await go("d-podcast");
  const guest = await page.evaluate(() => {
    const fs = window.__declare.find("app").files;
    for (const f of fs) for (const a of f.appearances) {
      const h = fs.find((g) => g.waypoints.some((w) => w.id == a.waypointId));
      if (h && h != f) return { id: a.waypointId, on: f.diagram.id, home: h.diagram.id };
    }
    return null;
  });
  const local = await page.evaluate(() => window.__declare.find("app").files.find((f) => f.diagram.id == "d-podcast").waypoints[0].id);
  await drive.call("app", "retitle", local, "On Podcast");
  await settle();
  await go("d-map");
  await drive.key("Mod+Z");
  await settle();
  expect(await drive.read("app.diagramId")).toBe("d-podcast");
  expect(server.texts()).toEqual(all);
  await go(guest.on);
  await drive.call("app", "setCrossedOut", guest.id, true);
  await settle();
  await drive.key("Mod+Z");
  await settle();
  expect(await drive.read("app.diagramId")).toBe(guest.on);
  expect((await record(guest.id)).crossedOut == true).toBe(false);
  expect(server.texts()).toEqual(all);

  // ── 6. A diagram made, gone into, and undone: back to where its door was, nothing unread. After a
  //       reload too, when the diagram is on the list of files the page began with.
  await go("d-map");
  for (const again of [false, true]) {
    await drive.call("app", "makeDiagram", "Passing", "Tour");
    await settle();
    const made = await drive.read("app.diagramId");
    expect(made == "d-map").toBe(false);
    if (again) { await page.reload(); await settle(); for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) await drive.waitReal(100); await settle(); }
    expect(await drive.read("app.diagramId")).toBe(made);
    await drive.key("Mod+Z");
    await settle();
    expect(await drive.read("app.diagramId")).toBe("d-map");
    expect(await drive.read("app.problem.visible")).toBe(false);
    expect(await drive.read("app.ready")).toBe(true);
    expect(server.texts()).toEqual(all);
  }

  // ── 7. A record changed by hand since: refused, by name, in the top bar; nothing changes, and it
  //       isn't an edit that failed to save.
  await drive.call("app", "retitle", PODCAST, "Mine");
  await settle();
  const file = join(server.dir, "d-map.json");
  writeFileSync(file, readFileSync(file, "utf-8").replace('"label":"Mine"', '"label":"Theirs"'));
  const theirs = server.texts();
  await drive.key("Mod+Z");
  await settle();
  expect(server.texts()).toEqual(theirs);
  await expect.visible("app.foot.alert");
  await expect.text("app.foot.alert", "Couldn't undo: “Theirs” has changed since");
  expect(await drive.read("app.save.failed")).toBe(false);
  expect(await drive.read("app.hadSaveError")).toBe(false);
  writeFileSync(file, readFileSync(file, "utf-8").replace('"label":"Theirs"', '"label":"Mine"'));
  await drive.key("Mod+Z");
  await settle();
  await expect.hidden("app.foot.alert");
  expect(server.texts()).toEqual(all);

  // ── 8. A long list scrolls, with only the rows near the view built, and a reload keeps it.
  for (let i = 0; i < 80; i++) await server.post("move", { diagramId: "d-map", waypointId: PROVIDER, x: i, y: 0 });
  await page.reload();
  await settle();
  for (let i = 0; i < 50 && (await drive.read("app.edits")).length < 80; i++) { await drive.waitReal(100); await settle(); }
  const kept = await server.steps();
  expect(kept.length).toBe(83);
  expect(await drive.read("app.edits")).toEqual(kept);
  await open();
  expect(await drive.read("app.undoMenu.list.height")).toBeLessThan(421);
  expect(await page.evaluate(() => window.__declare.find("app").undoMenu.list.childViews.length)).toBeLessThan(60);
  await drive.wheel("app.undoMenu.list", 5000);
  await settle();
  await expect.text(await row(82), "Moved “");
  await drive.click(await row(82));
  await settle();
  expect(server.texts()).toEqual(pristine);
  expect(await record(PODCAST)).toEqual(was);
};
