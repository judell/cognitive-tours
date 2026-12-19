// Proof 7: the viewer sees writes it didn't make. While editable, it asks api/ping every two
// seconds when the map last changed (`changed`); when that moves for a write it didn't send, it
// reads every file again and puts them in the atlas in place. The diagram shown and the open
// card stay, and the history is asked for again; a box whose record moved moves; a waypoint made elsewhere appears.
// Nothing is read while a field of the card is being edited; it is once the edit ends. The
// viewer's own writes don't make it read (their replies say when the map changed), unless the
// reply shows another write came first.
// The page's requests are answered here (Chrome's Fetch domain): api/ping with a `changed` this
// script moves, api/diagrams as server.mjs would, d-map.json from a copy this script edits, and
// retitle with the `before`/`changed` this script chooses. Other writes go to the stubs.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/live.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   Run through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mapDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const ids = readdirSync(mapDir).filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort().map((n) => n.slice(0, -5));
const original = JSON.parse(readFileSync(join(mapDir, "d-map.json"), "utf-8"));

// server.mjs render(), so the d-map served is in the file format.
const lines = (rs) => (rs.length === 0 ? "[]" : "[\n" + rs.map((r) => JSON.stringify(r)).join(",\n") + "\n]");
const render = (f) => ["{", `"diagram": ${JSON.stringify(f.diagram)},`, `"waypoints": ${lines(f.waypoints)},`,
  `"appearances": ${lines(f.appearances)},`, `"edges": ${lines(f.edges)},`, `"tours": ${lines(f.tours)}`, "}"].join("\n") + "\n";

const PODCAST = "w-1796923299565-zggpbh", PROVIDER = "w-1796978839957-ka0m84", GOVERNS = "e-1796978874472-3owffk";
const ELSEWHERE = { id: "w-1797999999999-extern", label: "Made elsewhere", type: "Risk", position: { x: 300, y: -900 },
  diagramId: "d-map", opensDiagramId: null };
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';
const title = "app.card.body.content.title";

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  // What the fake server holds: when the map last changed, d-map as it now is, and what a retitle answers.
  let changed = 100;
  let dmap = structuredClone(original);
  let retitleReply = { ok: true };
  let dmapReads = 0;
  let steps = [];                        // the history's
  const logs = [];                       // what the page sent to api/log, in order
  const label = (id, to) => { dmap.waypoints.find((w) => w.id == id).label = to; };

  const cdp = await page.target().createCDPSession();
  const json = (requestId, body) => cdp.send("Fetch.fulfillRequest", { requestId, responseCode: 200,
    responseHeaders: [{ name: "Content-Type", value: "application/json" }, { name: "Cache-Control", value: "no-store" }],
    body: Buffer.from(typeof body == "string" ? body : JSON.stringify(body)).toString("base64") });
  cdp.on("Fetch.requestPaused", (ev) => {
    const url = ev.request.url;
    if (url.endsWith("/declare/api/ping")) return json(ev.requestId, { ok: true, map: "fixture", changed });
    if (url.endsWith("/declare/api/diagrams")) return json(ev.requestId, { ok: true, map: "fixture", diagrams: ids });
    if (url.endsWith("/declare/api/history")) return json(ev.requestId, { ok: true, available: true, steps });
    if (url.endsWith("/declare/api/retitle")) return json(ev.requestId, retitleReply);
    if (url.endsWith("/declare/api/log")) { logs.push(JSON.parse(ev.request.postData ?? "null")); return json(ev.requestId, { ok: true }); }
    if (url.endsWith("/maps/fixture/d-map.json")) { dmapReads++; return json(ev.requestId, render(dmap)); }
    return cdp.send("Fetch.continueRequest", { requestId: ev.requestId });
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/*" }, { urlPattern: "*/maps/fixture/d-map.json" }] });
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();

  const record = (id) => page.evaluate((id) => {
    const w = window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id);
    return w ? JSON.parse(JSON.stringify(w)) : null;
  }, id);
  const box = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return b ? { x: b.x, y: b.y } : null;
  }, id);
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id || v.edgeId == id);
  }, id);
  // The poll is a Time with a period, which keeps real time under verify: drive.waitReal, not drive.wait.
  const tick = async () => { await drive.waitReal(2200); await drive.settleData(); await drive.settleMotion(); };

  // Editable, and the ping's change is the one the viewer knows.
  expect(await drive.read("app.editable")).toBe(true);
  expect(await drive.read("app.seenChange")).toBe(100);
  expect(await drive.read("app.ready")).toBe(true);
  const reads0 = dmapReads;

  // ── 1. Nothing changed: it asks, and reads nothing.
  await tick();
  await tick();
  expect(dmapReads).toBe(reads0);
  expect(await drive.read("app.stale")).toBe(false);

  // A link deleted here (the stub takes it, and the fake server's d-map loses it too), and a card open.
  await drive.call("app", "deleteLink", GOVERNS);
  dmap.edges = dmap.edges.filter((e) => e.id != GOVERNS);
  await drive.settleData();
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  const view = await page.evaluate(() => { const c = window.__declare.find("app").canvas; return [c.zoom, c.panX, c.panY]; });

  // ── 2. Changed elsewhere: a title, a position, a new waypoint. The screen follows, in place.
  label(PODCAST, "Renamed elsewhere");
  steps = [{ id: 7, at: "2026-12-18T10:00:00.000Z", label: "Retitled “Renamed elsewhere”", place: "Overview", undone: false }];
  dmap.waypoints.find((w) => w.id == PROVIDER).position = { x: 200, y: -1000 };
  dmap.waypoints = [...dmap.waypoints, ELSEWHERE].sort((a, b) => (a.id < b.id ? -1 : 1));
  changed = 200;
  await tick();
  expect(dmapReads).toBe(reads0 + 1);
  expect(await drive.read("app.seenChange")).toBe(200);
  expect(await drive.read("app.stale")).toBe(false);
  expect((await record(PODCAST)).label).toBe("Renamed elsewhere");
  await expect.text(await onCanvas(PODCAST), "Renamed elsewhere");
  expect(await box(PROVIDER)).toEqual({ x: 200, y: -1000 });
  expect(await box(ELSEWHERE.id)).toEqual({ x: 300, y: -900 });
  await expect.text(await onCanvas(ELSEWHERE.id), "Made elsewhere");
  // …and nothing else moved: the diagram, the view, the card. The history has the edit made elsewhere.
  expect(await drive.read("app.diagramId")).toBe("d-map");
  expect(await page.evaluate(() => { const c = window.__declare.find("app").canvas; return [c.zoom, c.panX, c.panY]; })).toEqual(view);
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  expect(await drive.read("app.card.visible")).toBe(true);
  expect(await drive.read(`${title}.value`)).toBe("Renamed elsewhere");
  expect((await drive.read("app.edits")).map((u) => u.id)).toEqual([7]);             // asked for again with it
  expect(await page.evaluate((id) => window.__declare.find("app").files.flatMap((f) => f.edges).some((e) => e.id == id), GOVERNS)).toBe(false);

  // ── 3. A title being typed is not overwritten: the read waits until the edit ends.
  await drive.selectAll(title);
  await drive.type("Typing here");
  expect(await drive.read(`${title}.editing`)).toBe(true);
  label(PODCAST, "Changed again");
  changed = 300;
  await tick();
  await tick();
  expect(dmapReads).toBe(reads0 + 1);                  // held
  expect(await drive.read("app.stale")).toBe(true);
  expect(await drive.read(`${title}.shown`)).toBe("Typing here");
  await drive.key("Escape");                           // the edit ends, unsaved
  await tick();
  expect(dmapReads).toBe(reads0 + 2);
  expect(await drive.read("app.stale")).toBe(false);
  expect((await record(PODCAST)).label).toBe("Changed again");
  await expect.text(await onCanvas(PODCAST), "Changed again");

  // ── 4. The viewer's own write is not read back: its reply says the change was its own.
  if ((await drive.read("app.cardId")) != PODCAST) { await drive.click(await onCanvas(PODCAST)); await drive.settleMotion(); }
  retitleReply = { ok: true, before: 300, changed: 400 };
  label(PODCAST, "Mine");
  changed = 400;
  await drive.selectAll(title);
  await drive.type("Mine");
  await drive.key("Enter");
  await drive.settleData();
  expect(await drive.read("app.seenChange")).toBe(400);
  await tick();
  await tick();
  expect(dmapReads).toBe(reads0 + 2);
  expect(await drive.read("app.stale")).toBe(false);
  expect((await record(PODCAST)).label).toBe("Mine");

  // ── 5. …unless another write came before it: the reply's `before` is past what the viewer knew.
  retitleReply = { ok: true, before: 450, changed: 500 };
  label(PODCAST, "Mine again");
  label(PROVIDER, "Theirs");                            // the other write, made first
  changed = 500;
  if ((await drive.read("app.cardId")) != PODCAST) { await drive.click(await onCanvas(PODCAST)); await drive.settleMotion(); }
  await drive.selectAll(title);
  await drive.type("Mine again");
  await drive.key("Enter");
  await drive.settleData();
  await tick();
  expect(dmapReads).toBe(reads0 + 3);
  expect((await record(PROVIDER)).label).toBe("Theirs");
  expect((await record(PODCAST)).label).toBe("Mine again");
  expect(await drive.read("app.stale")).toBe(false);
  expect(await drive.read("app.seenChange")).toBe(500);

  // ── 5b. Any field being typed in holds the read, the trail's name as much as the card's title.
  const crumb = "app.top.crumbs.0.name";
  await drive.selectAll(crumb);
  await drive.type("Typing a name");
  label(PROVIDER, "Held");
  changed = 600;
  await tick();
  await tick();
  expect(dmapReads).toBe(reads0 + 3);                  // held
  expect(await drive.read("app.stale")).toBe(true);
  expect(await drive.read(`${crumb}.shown`)).toBe("Typing a name");
  await drive.key("Escape");                           // the edit ends, unsaved
  await tick();
  expect(dmapReads).toBe(reads0 + 4);
  expect(await drive.read("app.stale")).toBe(false);
  expect((await record(PROVIDER)).label).toBe("Held");
  expect(await drive.read(`${crumb}.value`)).toBe("Overview");

  // ── 5c. Each re-read is one [reload] line in server.mjs's log, sent when it ends (none per
  // poll, none while held): why it re-read, how many files, how long. After the boot line.
  await drive.waitReal(300);
  await drive.settleData();
  expect(logs[0]).toMatchObject({ category: "viewer", op: "boot", fields: { map: "fixture", editable: true } });
  const reloads = logs.filter((l) => l.category == "reload");
  expect(reloads.map((l) => l.op)).toEqual(["done", "done", "done", "done"]);
  expect(reloads.map((l) => l.fields.reason)).toEqual(["changed", "changed", "before-write", "changed"]);
  expect(reloads.every((l) => l.fields.files == ids.length && l.fields.added == 0 && Number.isFinite(l.fields.ms))).toBe(true);
  expect(logs.filter((l) => l.category != "reload" && l.op != "boot")).toEqual([]);

  // ── 6. ?map= names the folder read, beside this page (server.mjs serves its --map there). A
  // server writing another map than the page's leaves the page view-only, and nothing polls.
  const other = new URL(page.url());
  other.searchParams.set("map", "elsewhere");
  await page.goto(other.href);
  await drive.settleData();
  expect(await drive.read("app.mapName")).toBe("elsewhere");
  expect(await drive.read("app.base")).toBe("../maps/elsewhere/");
  expect(await drive.read("app.ping.loaded")).toBe(true);
  expect(await drive.read("app.editable")).toBe(false);
  expect(await drive.read("app.pollClock.running")).toBe(false);
  expect(await drive.read("app.listed")).toEqual([]);       // its listing is the fixture's, not this map's
};
