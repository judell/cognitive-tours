// The write routes of server.mjs, against a scratch copy of maps/fixture/ (the real map is never
// touched). Each edit is checked at the byte level: the files stay in server.mjs's format,
// records stay sorted, a new record lands where it sorts in the right file, and an edit undone
// (retitled back, added then deleted, deleted then undone) leaves every file as it was.
// A diagram is made with its door (its own file, in the format, and the door where it sorts) and
// renamed; a tour is made in its diagram's file, its name, description and stops set, deleted and
// undone byte for byte. A link's label, end symbols and line are set (a new field at the
// record's end) and taken off again, as it was. A waypoint is shown on another
// diagram (its appearance where it sorts in that diagram's file), removed and undone byte for
// byte; an appearance the map had is removed with its links and stops left alone, and that undone.
// A door is set (set-door: one field of one line, an appearance on the diagram it opens taken
// away) and cleared, as it was, and its refusals change nothing.
// Several waypoints are moved in one write (at home and shown from elsewhere), and deleted in one
// and brought back byte for byte by one undo: linked to each other, on several diagrams, tour stops.
// Every refusal leaves every file as it was, and makes none.
// The log (.server.log; README's "Log vocabulary"): every line `<time> [<category>] op=…`;
// [server] start, gitignore, folder-made, dmap-made, log-rotated; a [route] entry and exit per
// request with one id, and an entry with no exit found; [write] with the request's id, the ids
// and files; [refuse] with status, error and ids; ping not logged; api/log's [viewer] and
// [reload] lines, quoted where needed, capped, refused when malformed, never journalled; the log
// turned over at 1 MB into one old copy; the log's line added to an existing .gitignore; and
// none of it moving `changed`.
// The journal gets one line per edit, with its own `what`.
// The history (.history.db; server.mjs's THE HISTORY), on a map of its own: every route's edit made,
// undone and redone byte for byte, one at a time and all at once; a new edit discards the undone
// ones; a record changed, deleted or put back by hand is refused by name and nothing changes,
// another record of the same file may change; a file written by hand in another order or layout
// comes back as it was; a restart, a second server and a commit leave the history as it is; it is
// git-ignored, not committed, not reviewed, not served and not counted in `changed`; the last 500;
// a failed file write leaves no row and no half an edit; a history that can't be opened, and a Node
// without node:sqlite, leave editing as it was.
// The scratch copy is outside the repo, so it also checks --map anywhere: the folder is served at
// /maps/<its name>/ (and nothing outside it is), the banner gives the page with ?map=, ping and
// api/diagrams name the map, ping's `changed` moves with each write and with a change made outside
// the server, and each write answers `before` and `changed`. A second server on a folder that
// isn't there yet makes it, with an empty Overview d-map.json, and a third leaves that alone.
// The engine: with a Declare checkout (DECLARE_HOME; a scratch folder stands in for it) the page
// names the local engine and /declare-engine/ serves the checkout's served folders and nothing else;
// with none, or with --compiled, the page does not name it and the route refuses.
//   node ~/cognitive-tours/declare/tests/routes.mjs

import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, existsSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "ct-routes-"));
const spare = mkdtempSync(join(tmpdir(), "ct-fresh-"));       // a map folder made by the server
cpSync(join(repo, "maps", "fixture"), dir, { recursive: true, filter: (p) => !p.endsWith(".journal.jsonl") });

// server.mjs render(): the format every file must keep.
const lines = (rs) => (rs.length === 0 ? "[]" : "[\n" + rs.map((r) => JSON.stringify(r)).join(",\n") + "\n]");
const render = (f) => ["{", `"diagram": ${JSON.stringify(f.diagram)},`, `"waypoints": ${lines(f.waypoints)},`,
  `"appearances": ${lines(f.appearances)},`, `"edges": ${lines(f.edges)},`, `"tours": ${lines(f.tours)}`, "}"].join("\n") + "\n";

const texts = () => Object.fromEntries(readdirSync(dir).filter((n) => n.endsWith(".json")).sort()
  .map((n) => [n, readFileSync(join(dir, n), "utf-8")]));
const parsed = () => Object.fromEntries(Object.entries(texts()).map(([n, t]) => [n, JSON.parse(t)]));
const journal = () => existsSync(join(dir, ".journal.jsonl"))
  ? readFileSync(join(dir, ".journal.jsonl"), "utf-8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

let checks = 0;
const check = (fn, what) => { fn(); checks++; if (process.env.VERBOSE) console.log("ok", what); };
const checkAsync = async (fn, what) => { await fn(); checks++; if (process.env.VERBOSE) console.log("ok", what); };

// Every file in the format, every list sorted as server.mjs sorts it.
function wellFormed() {
  for (const [name, t] of Object.entries(texts())) {
    const f = JSON.parse(t);
    check(() => assert.equal(t, render(f), `${name} is not in the file format`), `${name} format`);
    for (const k of ["waypoints", "edges", "tours"]) {
      const ids = f[k].map((r) => r.id);
      check(() => assert.deepEqual(ids, [...ids].sort(), `${name} ${k} out of order`), `${name} ${k} sorted`);
    }
    const ak = f.appearances.map((a) => a.waypointId + "\u0000" + a.diagramId);
    check(() => assert.deepEqual(ak, [...ak].sort(), `${name} appearances out of order`), `${name} appearances sorted`);
  }
}

// The files whose text differs from `was`.
const changed = (was) => { const now = texts(); return Object.keys(now).filter((n) => now[n] !== was[n]); };

const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const port = await freePort();
const server = spawn(process.execPath, [join(repo, "server.mjs"), "--map", dir, "--port", String(port)], { stdio: ["ignore", "pipe", "inherit"] });
const banner = String(await new Promise((ok) => server.stdout.once("data", ok)));
const mapName = basename(dir);

const post = async (route, body) => {
  const r = await fetch(`http://127.0.0.1:${port}/declare/api/${route}`, { method: "POST", body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};

try {
  const original = texts();
  wellFormed();

  // ── the ping the viewer asks before offering editing, and again every few seconds.
  const ping = await fetch(`http://127.0.0.1:${port}/declare/api/ping`);
  check(() => assert.equal(ping.status, 200), "ping answers");
  const pong = await ping.json();
  check(() => assert.deepEqual(Object.keys(pong), ["ok", "map", "changed"]), "ping says ok, the map and when it changed");
  check(() => assert.deepEqual([pong.ok, pong.map], [true, mapName]), "ping names the map folder");
  check(() => assert.ok(Number.isFinite(pong.changed) && pong.changed > 0), "ping's changed is a time");
  const changedNow = async () => (await (await fetch(`http://127.0.0.1:${port}/declare/api/ping`)).json()).changed;

  // ── the map folder, outside the repo, is served at /maps/<its name>/: reads and writes are one folder.
  check(() => assert.ok(!dir.startsWith(repo), "the scratch map is outside the repo"), "a map outside the repo");
  check(() => assert.ok(banner.includes(`/declare/?map=${mapName}`), `the banner names the page with ?map=: ${banner}`), "banner has ?map=");
  const served = await fetch(`http://127.0.0.1:${port}/maps/${mapName}/d-map.json`);
  check(() => assert.equal(served.status, 200), "the map's file is served");
  await checkAsync(async () => assert.equal(await served.text(), readFileSync(join(dir, "d-map.json"), "utf-8")), "the file served is the map folder's");
  await checkAsync(async () => assert.equal((await fetch(`http://127.0.0.1:${port}/maps/${mapName}/d-nope.json`)).status, 404), "a missing map file is 404");
  const escape = await fetch(`http://127.0.0.1:${port}/maps/${mapName}/..%2f..%2f..%2fetc%2fhosts`);
  check(() => assert.equal(escape.status, 403), "a path out of the map folder is refused");
  await checkAsync(async () => assert.equal((await fetch(`http://127.0.0.1:${port}/declare/app.declare`)).status, 200), "the repo is still served");

  // ── the list of every diagram file, for the viewer to load those no door reaches.
  const list = await fetch(`http://127.0.0.1:${port}/declare/api/diagrams`);
  check(() => assert.equal(list.status, 200), "diagrams answers");
  const listed = await list.json();
  const onDisk = readdirSync(dir).filter((n) => n.endsWith(".json")).sort().map((n) => n.slice(0, -5));
  check(() => assert.deepEqual(listed, { ok: true, map: mapName, diagrams: onDisk }), "diagrams lists every file, by id, sorted");
  check(() => assert.ok(listed.diagrams.includes("d-screencast"), "Screencast, which no door opens, is listed"), "a diagram no door opens");
  check(() => assert.ok(!listed.diagrams.some((id) => id.startsWith(".")), "a dotfile is listed"), "no dotfiles");
  const all = parsed();
  const files = Object.values(all);
  const waypoints = files.flatMap((f) => f.waypoints);
  const homeName = (id) => Object.keys(all).find((n) => all[n].waypoints.some((w) => w.id === id));

  // ── retitled, and back: one line changes, then none.
  const w0 = all["d-map.json"].waypoints[1];
  const quiet = await changedNow();
  await checkAsync(async () => assert.equal(await changedNow(), quiet), "changed holds still while nothing changes");
  let r = await post("retitle", { waypointId: w0.id, label: "A new title" });
  check(() => assert.equal(r.ok, true), "retitle ok");
  // A write answers when the map changed just before it and just after: the viewer's own writes are
  // told apart from another's by these.
  check(() => assert.equal(r.before, quiet), "a write's before is the map's last change");
  check(() => assert.ok(r.changed > r.before, "a write moves changed"), "a write moves changed");
  await checkAsync(async () => assert.equal(await changedNow(), r.changed), "ping answers the write's changed");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "retitle touches its home file only");
  const diff = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.equal(diff.length, 1), "retitle changes one line");
  check(() => assert.equal(JSON.parse(diff[0].replace(/,$/, "")).label, "A new title"), "the line carries the title");
  wellFormed();
  const back = await post("retitle", { waypointId: w0.id, label: w0.label });
  check(() => assert.deepEqual(texts(), original), "retitled back: as it was");
  check(() => assert.equal(back.before, r.changed), "the next write's before is the last write's changed");
  // A change made outside the server (git, an editor) moves changed too.
  const later = new Date(Date.now() + 5000);
  utimesSync(join(dir, "d-podcast.json"), later, later);
  await checkAsync(async () => assert.ok(await changedNow() > back.changed, "a file touched outside the server moves changed"), "outside change seen");
  let j = journal();
  check(() => assert.equal(j.length, 1), "two retitles within a minute are one line");
  check(() => assert.deepEqual(Object.keys(j[0]), ["at", "diagram", "what", "waypoint", "ids"]), "journal fields in order");
  check(() => assert.deepEqual([j[0].what, j[0].waypoint, j[0].ids], ["retitled", w0.label, [w0.id, "d-map"]]), "retitled line");

  // ── described, and back.
  r = await post("describe", { waypointId: w0.id, description: "Some **words**." });
  check(() => assert.equal(parsed()["d-map.json"].waypoints[1].description, "Some **words**."), "described");
  wellFormed();
  await post("describe", { waypointId: w0.id, description: w0.description ?? "" });
  check(() => assert.deepEqual(texts(), original), "described back: as it was");
  check(() => assert.equal(journal().at(-1).what, "described"), "described line");

  // ── retyped, and back: the record's one line changes, then none.
  const newType = "Persona";
  r = await post("set-type", { waypointId: w0.id, type: newType });
  check(() => assert.equal(r.ok, true), "set-type ok");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "set-type touches its home file only");
  const typed = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.equal(typed.length, 1), "set-type changes one line");
  check(() => assert.deepEqual(JSON.parse(typed[0].replace(/,$/, "")), { ...w0, type: newType }), "the line differs only in its type");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "waypoint", "type", "ids"]), "retyped fields in order");
  check(() => assert.deepEqual([j.at(-1).what, j.at(-1).waypoint, j.at(-1).type, j.at(-1).ids],
    ["retyped", w0.label, newType, [w0.id, "d-map"]]), "retyped line");
  for (const type of ["Repo", "Issue", "Branch", "Worktree", "Pull Request"]) { // the newest types: the server takes each
    r = await post("set-type", { waypointId: w0.id, type });
    check(() => assert.equal(r.ok, true), `set-type takes ${type}`);
  }
  await post("set-type", { waypointId: w0.id, type: w0.type });
  check(() => assert.deepEqual(texts(), original), "retyped back: as it was");
  check(() => assert.equal(journal().at(-1).type, w0.type), "two retypes within a minute are one line, the last type");

  // ── crossed out, and back: one field at the end of one line, then none.
  r = await post("set-crossed-out", { waypointId: w0.id, crossedOut: true });
  check(() => assert.equal(r.ok, true), "set-crossed-out ok");
  const xed = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.deepEqual(xed.map((l) => l.replace(/,$/, "")), [JSON.stringify({ ...w0, crossedOut: true })]), "the X is one field at the record's end");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).waypoint], ["crossed out", w0.label]), "crossed out line");
  const withX = texts();
  r = await post("delete-waypoint", { waypointId: w0.id });
  await post("undo", {});
  check(() => assert.deepEqual(texts(), withX), "deleted and restored: the X is kept");
  await post("set-crossed-out", { waypointId: w0.id, crossedOut: false });
  check(() => assert.deepEqual(texts(), original), "the X removed: as it was");
  check(() => assert.equal(journal().at(-1).what, "removed the X"), "removed the X line");

  // ── the description on the box, and off it: one field at the end of one line, then none.
  r = await post("set-show-description", { waypointId: w0.id, showDescription: true });
  check(() => assert.equal(r.ok, true), "set-show-description ok");
  const shown = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.deepEqual(shown.map((l) => l.replace(/,$/, "")), [JSON.stringify({ ...w0, showDescription: true })]), "it is one field at the record's end");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).waypoint], ["showed the description", w0.label]), "showed the description line");
  await post("set-show-description", { waypointId: w0.id, showDescription: false });
  check(() => assert.deepEqual(texts(), original), "hidden: as it was");
  check(() => assert.equal(journal().at(-1).what, "hid the description"), "hid the description line");

  // ── replaced: the X, a new waypoint of the same type and the link to it, in one write.
  const swap = { waypointId: w0.id, id: "w-1797000000000-swap01", edgeId: "e-1797000000000-swap01", label: "New waypoint",
    position: { x: 5, y: 6 }, sourceHandle: "right", targetHandle: "left" };
  for (const [body, status] of [
    [{ ...swap, waypointId: "w-nope" }, 404],
    [{ ...swap, id: w0.id }, 409],
    [{ ...swap, edgeId: "e-bad" }, 400],
    [{ ...swap, targetHandle: "middle" }, 400],
    [{ ...swap, position: { x: 5 } }, 400],
  ]) {
    r = await post("replace-waypoint", body);
    check(() => assert.equal(r.status, status, JSON.stringify(body)), "replace-waypoint refused");
    check(() => assert.deepEqual(texts(), original), "a refused replace changes nothing");
  }
  r = await post("replace-waypoint", swap);
  check(() => assert.equal(r.ok, true), "replace-waypoint ok");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "a replace touches the home file only");
  wellFormed();
  const swapped = parsed()["d-map.json"];
  check(() => assert.equal(swapped.waypoints.find((w) => w.id === w0.id).crossedOut, true), "the old one is crossed out");
  check(() => assert.deepEqual(swapped.waypoints.find((w) => w.id === swap.id),
    { id: swap.id, label: "New waypoint", type: w0.type, position: { x: 5, y: 6 }, diagramId: "d-map", opensDiagramId: null }), "the new one has its type");
  check(() => assert.deepEqual(swapped.edges.find((e) => e.id === swap.edgeId),
    { id: swap.edgeId, source: w0.id, target: swap.id, sourceHandle: "right", targetHandle: "left", label: "replaced by", endMarker: "arrow" }), "linked, replaced by");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).waypoint], ["replaced", w0.label]), "replaced line");
  const replaced = texts();
  r = await post("replace-waypoint", { ...swap, id: "w-1797000000000-swap02", edgeId: "e-1797000000000-swap02" });
  check(() => assert.equal(r.status, 409), "a crossed-out waypoint isn't replaced again");
  check(() => assert.deepEqual(texts(), replaced), "that refusal changes nothing");
  await post("delete-waypoint", { waypointId: swap.id });
  await post("set-crossed-out", { waypointId: w0.id, crossedOut: false });
  check(() => assert.deepEqual(texts(), original), "a replace taken back: as it was");

  // ── a door set and cleared (opensDiagramId): one field of one line.
  const plain = all["d-map.json"].waypoints.find((w) => !w.opensDiagramId);
  check(() => assert.equal(plain.opensDiagramId, null), "a waypoint on Overview that opens nothing");
  r = await post("set-door", { waypointId: plain.id, opensDiagramId: "d-screencast" });
  check(() => assert.equal(r.ok, true), "set-door ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before), "set-door answers before and changed");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "set-door touches its home file only");
  const doorLines = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.equal(doorLines.length, 1), "set-door changes one line");
  check(() => assert.deepEqual(JSON.parse(doorLines[0].replace(/,$/, "")), { ...plain, opensDiagramId: "d-screencast" }), "the line differs only in what it opens");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "waypoint", "opens", "ids"]), "set a door: fields in order");
  check(() => assert.deepEqual([j.at(-1).what, j.at(-1).waypoint, j.at(-1).opens, j.at(-1).ids],
    ["set a door", plain.label, "Screencast", [plain.id, "d-map"]]), "set a door line");
  const doorSet = texts();
  for (const [body, status] of [
    [{ waypointId: plain.id, opensDiagramId: "d-nope" }, 400],              // no such diagram
    [{ waypointId: plain.id, opensDiagramId: "d-map" }, 400],               // its own home
    [{ waypointId: "w-nope", opensDiagramId: "d-podcast" }, 404],         // no such waypoint
    [{ waypointId: plain.id }, 400],                                         // nothing said
    [{ waypointId: plain.id, opensDiagramId: 7 }, 400],                      // not a diagram id
  ]) {
    r = await post("set-door", body);
    check(() => assert.equal(r.status, status, `set-door ${JSON.stringify(body)}`), "set-door refused");
  }
  check(() => assert.deepEqual(texts(), doorSet), "set-door refusals: as it was");
  r = await post("set-door", { waypointId: plain.id, opensDiagramId: "" });
  check(() => assert.equal(r.ok, true), "set-door cleared with \"\"");
  check(() => assert.deepEqual(texts(), original), "a door set then cleared: every file as it was");
  check(() => assert.equal(journal().at(-1).opens, null), "a cleared door's line opens null");
  check(() => assert.equal(journal().length, j.length), "set and cleared within a minute are one line");
  await post("set-door", { waypointId: plain.id, opensDiagramId: "d-screencast" });
  r = await post("set-door", { waypointId: plain.id, opensDiagramId: null });
  check(() => assert.deepEqual(texts(), original), "cleared with null: as it was");
  // A door to a diagram it appears on takes the appearance away: it is the frame box there.
  const shownFile = Object.keys(all).find((n) => all[n].appearances.length > 0);
  const visit = all[shownFile].appearances[0];
  const shownW = waypoints.find((w) => w.id === visit.waypointId);
  check(() => assert.ok(shownW && shownW.id !== plain.id), "a waypoint shown on another diagram");
  r = await post("set-door", { waypointId: visit.waypointId, opensDiagramId: visit.diagramId });
  check(() => assert.equal(r.ok, true), "set-door to a diagram it appears on ok");
  check(() => assert.ok(!parsed()[shownFile].appearances.some((a) => a.waypointId === visit.waypointId && a.diagramId === visit.diagramId)),
    "its appearance there is gone");
  check(() => assert.equal(Object.values(parsed()).flatMap((f) => f.waypoints).find((w) => w.id === visit.waypointId).opensDiagramId, visit.diagramId), "it opens that diagram");
  wellFormed();
  await post("set-door", { waypointId: visit.waypointId, opensDiagramId: shownW.opensDiagramId ?? null });
  await post("add-appearance", { waypointId: visit.waypointId, diagramId: visit.diagramId, position: visit.position });
  check(() => assert.deepEqual(texts(), original), "door cleared and appearance put back: as it was");

  // ── added on a diagram, where it sorts, then deleted.
  const podcast = all["d-podcast.json"];
  const id = "w-1797000000000-abc123";              // sorts between existing ids
  r = await post("add-waypoint", { id, label: "New waypoint", type: "Feature", position: { x: 10, y: 20 }, diagramId: podcast.diagram.id });
  check(() => assert.equal(r.ok, true), "add ok");
  check(() => assert.deepEqual(changed(original), ["d-podcast.json"]), "added to its home diagram's file");
  const added = parsed()["d-podcast.json"].waypoints.find((w) => w.id === id);
  check(() => assert.deepEqual(added, { id, label: "New waypoint", type: "Feature", position: { x: 10, y: 20 }, diagramId: podcast.diagram.id, opensDiagramId: null }), "the record a new waypoint is");
  wellFormed();
  r = await post("add-waypoint", { id, label: "x", type: "Feature", position: { x: 0, y: 0 }, diagramId: "d-map" });
  check(() => assert.equal(r.status, 409), "an id is taken once");
  r = await post("delete-waypoint", { waypointId: id });
  check(() => assert.deepEqual(r.removed.waypoints.map((w) => w.id), [id]), "delete answers what it removed");
  check(() => assert.deepEqual(texts(), original), "added then deleted: as it was");

  // ── linked, in the source's home file, then unlinked.
  const [a, b] = all["d-map.json"].waypoints;
  const eid = "e-1797000000000-abc123";
  r = await post("add-link", { id: eid, source: a.id, target: b.id, sourceHandle: "right", targetHandle: "left" });
  check(() => assert.equal(r.ok, true), "link ok");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "the link goes in its source's home file");
  check(() => assert.deepEqual(parsed()["d-map.json"].edges.find((e) => e.id === eid), { id: eid, source: a.id, target: b.id, sourceHandle: "right", targetHandle: "left" }), "the link record");
  wellFormed();
  check(() => assert.equal(journal().at(-1).link, `${a.label} → ${b.label}`), "linked line names both ends");
  r = await post("delete-link", { edgeId: eid });
  check(() => assert.deepEqual(texts(), original), "linked then unlinked: as it was");
  check(() => assert.equal(journal().at(-1).what, "unlinked"), "unlinked line");

  // ── deleted with everything that names it, then restored: every file as it was.
  const refs = (w) => [files.flatMap((f) => f.edges).filter((e) => e.source === w.id || e.target === w.id).length,
    files.flatMap((f) => f.appearances).filter((x) => x.waypointId === w.id).length,
    files.flatMap((f) => f.tours).flatMap((t) => t.stops).filter((s) => s.waypointId === w.id).length];
  const victim = waypoints.filter((w) => refs(w).every((n) => n > 0))
    .sort((p, q) => refs(q).reduce((x, y) => x + y) - refs(p).reduce((x, y) => x + y))[0];
  check(() => assert.ok(victim, "no waypoint has links, appearances and stops"), "a waypoint to delete");
  r = await post("delete-waypoint", { waypointId: victim.id });
  check(() => assert.equal(r.ok, true), "delete ok");
  check(() => assert.ok(r.removed.edges.length > 0 && r.removed.appearances.length > 0 && r.removed.stops.length > 0,
    `the test waypoint (${victim.label}) has links, appearances and stops`), "a waypoint with everything");
  const after = Object.values(parsed());
  check(() => assert.ok(!JSON.stringify(after).includes(`"${victim.id}"`), "something still names the deleted waypoint"), "nothing names it");
  check(() => assert.ok(changed(original).length >= 2, "the cascade reaches other files"), "cascade across files");
  wellFormed();
  r = await post("undo", {});
  check(() => assert.equal(r.ok, true), "restore ok");
  check(() => assert.deepEqual(texts(), original), "deleted then restored: every file as it was");

  // ── several moved in one write: those at home here, and one shown here from elsewhere.
  const hostFile = Object.keys(all).find((n) => all[n].appearances.length > 0 && all[n].waypoints.length > 1);
  const hostD = all[hostFile], visitor = hostD.appearances[0];
  const trio = [...hostD.waypoints.slice(0, 2).map((w) => w.id), visitor.waypointId];
  const moves = trio.map((waypointId, i) => ({ waypointId, x: 1000 + i, y: -50 - i }));
  r = await post("move-many", { diagramId: hostD.diagram.id, moves });
  check(() => assert.equal(r.ok, true), "move-many ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before), "move-many answers before and changed");
  check(() => assert.deepEqual(changed(original), [hostFile]), "only the diagram's own file: the visitor's home is left alone");
  const shifted = structuredClone(hostD);
  shifted.waypoints.slice(0, 2).forEach((w, i) => { w.position = { x: 1000 + i, y: -50 - i }; });
  shifted.appearances[0].position = { x: 1002, y: -52 };
  check(() => assert.equal(texts()[hostFile], render(shifted)), "three positions changed, two at home and an appearance, and nothing else");
  const titleOf = (id) => waypoints.find((w) => w.id === id).label;
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).diagram, journal().at(-1).waypoint, journal().at(-1).ids],
    ["moved several", hostD.diagram.name, trio.map(titleOf).join(", "), [...trio, hostD.diagram.id]]), "moved several line");
  const stranger = waypoints.find((w) => w.diagramId !== hostD.diagram.id && !hostD.appearances.some((x) => x.waypointId === w.id));
  const movedTexts = texts(), movedLines = journal().length;
  for (const [body, status] of [
    [{ diagramId: hostD.diagram.id, moves: [{ ...moves[0], x: 1 }, { waypointId: "w-nope", x: 1, y: 1 }] }, 404],
    [{ diagramId: hostD.diagram.id, moves: [{ ...moves[0], x: 1 }, { waypointId: stranger.id, x: 1, y: 1 }] }, 404],   // not on this diagram
    [{ diagramId: hostD.diagram.id, moves: [{ ...moves[0], x: 1 }, { ...moves[1], y: "2" }] }, 400],
    [{ diagramId: hostD.diagram.id, moves: [{ ...moves[0], x: 1 }, { ...moves[0], x: 2 }] }, 400],                    // one named twice
    [{ diagramId: hostD.diagram.id, moves: [{ ...moves[0], x: 1 }, null] }, 400],
    [{ diagramId: hostD.diagram.id, moves: [] }, 400],
    [{ diagramId: hostD.diagram.id }, 400],
    [{ diagramId: "d-nope", moves }, 404],
  ]) {
    r = await post("move-many", body);
    check(() => assert.equal(r.status, status, `move-many ${JSON.stringify(body)}`), "move-many refused");
    check(() => assert.deepEqual(texts(), movedTexts), "a refused move-many moves none of them");
  }
  check(() => assert.equal(journal().length, movedLines), "a refusal is not journalled");
  await post("move-many", { diagramId: hostD.diagram.id, moves: trio.map((waypointId) => {
    const { position } = hostD.waypoints.find((w) => w.id === waypointId) ?? visitor;
    return { waypointId, ...position };
  }) });
  check(() => assert.deepEqual(texts(), original), "moved back: as it was");

  // ── a move that frees links set by hand: those set on that diagram, in the same write; one undo
  //    puts back the position and the mark. Any other id is passed over.
  const rope = hostD.edges[0], ropeOf = () => parsed()[hostFile].edges.find((e) => e.id === rope.id);
  const turned = { sourceHandle: rope.sourceHandle === "top-left" ? "left-top" : "top-left", targetHandle: rope.targetHandle === "bottom-right" ? "right" : "bottom-right" };
  for (const [route, body] of [["move", moves[0]], ["move-many", { moves }]]) {
    await post("set-link", { edgeId: rope.id, handlesDiagramId: hostD.diagram.id });
    const handSet = texts();
    r = await post(route, { diagramId: hostD.diagram.id, ...body, ends: [{ edgeId: rope.id, ...turned }, { edgeId: "e-nope", ...turned }] });
    check(() => assert.equal(r.ok, true), `${route} with ends ok`);
    check(() => assert.ok(!("handlesDiagramId" in ropeOf())), `${route} frees the link`);
    check(() => assert.deepEqual([ropeOf().sourceHandle, ropeOf().targetHandle], [turned.sourceHandle, turned.targetHandle]), "and gives it its ends");
    await post("undo", {});
    check(() => assert.deepEqual(texts(), handSet), `${route} undone: the position and the mark, byte for byte`);
    for (const ends of ["e-1", [1], null, [{ edgeId: rope.id, sourceHandle: "middle", targetHandle: "left" }], [{ edgeId: rope.id, sourceHandle: "left" }]]) {
      r = await post(route, { diagramId: hostD.diagram.id, ...body, ends });
      check(() => assert.equal(r.status, 400), `${route} refuses ends ${JSON.stringify(ends)}`);
    }
    check(() => assert.deepEqual(texts(), handSet), "and nothing changed");
    await post("set-link", { edgeId: rope.id, handlesDiagramId: rope.handlesDiagramId ?? null });
  }
  check(() => assert.deepEqual(texts(), original), "as it was");

  // ── several deleted in one write, and all back with one undo, byte for byte: two linked to each
  //    other, the one with links, appearances and stops, and neighbouring stops of a tour.
  const joined = files.flatMap((f) => f.edges).find((e) => ![e.source, e.target].includes(victim.id)
    && [e.source, e.target].every((x) => waypoints.some((w) => w.id === x)));
  const longest = files.flatMap((f) => f.tours).sort((p, q) => q.stops.length - p.stops.length)[0];
  const batch = [...new Set([joined.target, joined.source, victim.id, ...longest.stops.slice(0, 3).map((s) => s.waypointId)])];
  r = await post("delete-waypoints", { waypointIds: batch });
  check(() => assert.equal(r.ok, true), "delete-waypoints ok");
  check(() => assert.deepEqual(r.removed.waypoints.map((w) => w.id).sort(), [...batch].sort()), "one answer holds them all");
  check(() => assert.equal(r.removed.edges.filter((e) => e.id === joined.id).length, 1), "a link between two of them is there once");
  check(() => assert.ok(r.removed.appearances.length > 0 && r.removed.stops.length >= 3), "with their appearances and stops");
  check(() => assert.ok(!batch.some((x) => JSON.stringify(Object.values(parsed())).includes(`"${x}"`))), "nothing names any of them");
  wellFormed();
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).waypoint, journal().at(-1).ids.slice(0, -1)],
    ["deleted several", batch.map(titleOf).join(", "), batch]), "deleted several line");
  r = await post("undo", {});
  check(() => assert.equal(r.ok, true), "one undo for them all");
  check(() => assert.deepEqual(texts(), original), "several deleted then undone: every file as it was");
  r = await post("delete-waypoints", { waypointIds: waypoints.map((w) => w.id) });
  check(() => assert.equal(Object.values(parsed()).flatMap((f) => [...f.waypoints, ...f.appearances, ...f.edges]).length, 0), "every waypoint in the map deleted at once");
  await post("undo", {});
  check(() => assert.deepEqual(texts(), original), "and every one back: every file as it was");
  const beforeRefusals = journal().length;
  for (const [body, status] of [
    [{ waypointIds: [joined.source, "w-nope"] }, 404],
    [{ waypointIds: [joined.source, 7] }, 400],
    [{ waypointIds: [joined.source, joined.source] }, 400],
    [{ waypointIds: [] }, 400],
    [{ waypointIds: joined.source }, 400],
    [{}, 400],
  ]) {
    r = await post("delete-waypoints", body);
    check(() => assert.equal(r.status, status, `delete-waypoints ${JSON.stringify(body)}`), "delete-waypoints refused");
    check(() => assert.deepEqual(texts(), original), "a refused delete-waypoints deletes none of them");
  }
  check(() => assert.equal(journal().length, beforeRefusals), "nor is it journalled");

  // ── an existing link deleted and restored.
  const edge = all["d-map.json"].edges[0];
  r = await post("delete-link", { edgeId: edge.id });
  await post("undo", {});
  check(() => assert.deepEqual(texts(), original), "link deleted then restored: as it was");

  // ── a diagram made with its door, in one write: a file of its own, and the door where it sorts.
  const did = "d-1797000000000-abc123", door = "w-1797000000000-door01";
  const doorBody = { id: door, label: "Signal flow", type: "Tour", position: { x: 40, y: 60 }, diagramId: podcast.diagram.id };
  r = await post("add-diagram", { diagram: { id: did, name: "  Signal flow  " }, door: doorBody });
  check(() => assert.equal(r.ok, true), "add-diagram ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before, "add-diagram answers before and changed"), "add-diagram before/changed");
  check(() => assert.deepEqual(changed(original).sort(), [`${did}.json`, "d-podcast.json"].sort()), "the new file and the door's file, nothing else");
  const made = parsed()[`${did}.json`];
  check(() => assert.equal(texts()[`${did}.json`], render(made)), "the new diagram's file is in the format");
  check(() => assert.deepEqual(Object.keys(made.diagram), ["id", "name", "createdAt"]), "the diagram record's fields");
  check(() => assert.deepEqual([made.diagram.id, made.diagram.name], [did, "Signal flow"]), "the name trimmed");
  check(() => assert.ok(!Number.isNaN(Date.parse(made.diagram.createdAt))), "createdAt is a time");
  check(() => assert.deepEqual([made.waypoints, made.appearances, made.edges, made.tours], [[], [], [], []]), "with nothing on it");
  check(() => assert.deepEqual(parsed()["d-podcast.json"].waypoints.find((w) => w.id === door),
    { ...doorBody, opensDiagramId: did }), "the door, opening the new diagram");
  wellFormed();
  const listedNow = await (await fetch(`http://127.0.0.1:${port}/declare/api/diagrams`)).json();
  check(() => assert.ok(listedNow.diagrams.includes(did), "api/diagrams lists the new diagram at once"), "new diagram listed");
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "waypoint", "ids"]), "made-a-diagram fields in order");
  check(() => assert.deepEqual([j.at(-1).diagram, j.at(-1).what, j.at(-1).waypoint, j.at(-1).ids],
    ["Signal flow", "made a diagram", "Signal flow", [did, podcast.diagram.id]]), "made-a-diagram line");
  // Each refusal leaves every file as it was, and makes no file.
  const withDiagram = texts();
  for (const [body, status] of [
    [{ diagram: { id: "d-1797000000001-aaaaaa", name: "   " }, door: { ...doorBody, id: "w-1797000000001-aaaaaa" } }, 400],
    [{ diagram: { id: "d-1797000000001-aaaaaa" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa" } }, 400],
    [{ diagram: { id: did, name: "Again" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa" } }, 409],
    [{ diagram: { id: "d-podcast", name: "Again" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa" } }, 409],
    [{ diagram: { id: "d-1797000000001-aaaaaa", name: "X" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa", diagramId: "d-nope" } }, 404],
    [{ diagram: { id: "d-1797000000001-aaaaaa", name: "X" }, door: { ...doorBody, id: door } }, 409],
    [{ diagram: { id: "d-1797000000001-aaaaaa", name: "X" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa", type: "Widget" } }, 400],
    [{ diagram: { id: "../escape", name: "X" }, door: { ...doorBody, id: "w-1797000000001-aaaaaa" } }, 400],
    [{ diagram: { id: "d-1797000000001-aaaaaa", name: "X" } }, 400],
  ]) {
    r = await post("add-diagram", body);
    check(() => assert.equal(r.status, status, `add-diagram ${JSON.stringify(body)}`), "add-diagram refused");
  }
  check(() => assert.deepEqual(texts(), withDiagram), "add-diagram refusals: as it was, and no file made");

  // ── renamed, trimmed: one line changes; renamed back, none. Refusals change nothing.
  r = await post("rename-diagram", { diagramId: did, name: " Signals " });
  check(() => assert.equal(r.ok, true), "rename-diagram ok");
  const renamedLines = texts()[`${did}.json`].split("\n").filter((l, i) => l !== withDiagram[`${did}.json`].split("\n")[i]);
  check(() => assert.equal(renamedLines.length, 1), "rename changes one line");
  check(() => assert.equal(parsed()[`${did}.json`].diagram.name, "Signals"), "the new name, trimmed");
  check(() => assert.deepEqual(Object.keys(parsed()[`${did}.json`].diagram), ["id", "name", "createdAt"]), "the record keeps its fields in order");
  wellFormed();
  r = await post("rename-diagram", { diagramId: did, name: "Signal flow" });
  check(() => assert.deepEqual(texts(), withDiagram), "renamed back: as it was");
  j = journal();
  check(() => assert.deepEqual([j.at(-1).diagram, j.at(-1).what, j.at(-1).ids], ["Signal flow", "renamed a diagram", [did, did]]),
    "two renames within a minute are one line, the last name");
  for (const [body, status] of [
    [{ diagramId: did, name: "  " }, 400],
    [{ diagramId: did }, 400],
    [{ diagramId: "d-nope", name: "X" }, 404],
  ]) {
    r = await post("rename-diagram", body);
    check(() => assert.equal(r.status, status, `rename-diagram ${JSON.stringify(body)}`), "rename-diagram refused");
  }
  check(() => assert.deepEqual(texts(), withDiagram), "rename refusals: as it was");
  // ── deleted with its waypoints and cross-diagram references, then restored byte-for-byte.
  const dw = "w-1797000000002-inside", de = "e-1797000000002-cross";
  await post("add-waypoint", { id: dw, label: "Inside signal", type: "Feature", position: { x: 10, y: 20 }, diagramId: did });
  await post("add-appearance", { waypointId: dw, diagramId: podcast.diagram.id, position: { x: 30, y: 40 } });
  await post("add-link", { id: de, source: door, target: dw, sourceHandle: "right", targetHandle: "left" });
  const beforeDeleteDiagram = texts();
  for (const [body, status] of [
    [{ diagramId: "d-map" }, 400],
    [{ diagramId: "" }, 400],
    [{}, 400],
    [{ diagramId: "d-nope" }, 404],
  ]) {
    r = await post("delete-diagram", body);
    check(() => assert.equal(r.status, status, `delete-diagram ${JSON.stringify(body)}`), "delete-diagram refused");
  }
  check(() => assert.deepEqual(texts(), beforeDeleteDiagram), "delete-diagram refusals: as it was");
  r = await post("delete-diagram", { diagramId: did });
  check(() => assert.equal(r.ok, true), "delete-diagram ok");
  check(() => assert.ok(!existsSync(join(dir, `${did}.json`)), "diagram file removed"), "diagram file gone");
  check(() => assert.equal(parsed()["d-podcast.json"].waypoints.find((w) => w.id === door).opensDiagramId, null), "door cleared");
  check(() => assert.ok(!JSON.stringify(parsed()).includes(`"${dw}"`), "cross-diagram references cleared"), "no dangling refs");
  check(() => assert.equal(r.removed.diagrams.length, 1), "removed carries diagram");
  check(() => assert.deepEqual(r.removed.doors, [{ waypointId: door, opensDiagramId: did }]), "removed carries door");
  check(() => assert.equal(r.removed.appearances.length, 1), "removed carries appearance");
  check(() => assert.equal(r.removed.edges.length, 1), "removed carries cross-diagram edge");
  check(() => assert.equal(journal().at(-1).what, "deleted a diagram"), "deleted-a-diagram journal line");
  wellFormed();
  r = await post("undo", {});
  check(() => assert.equal(r.ok, true), "restore diagram ok");
  check(() => assert.deepEqual(texts(), beforeDeleteDiagram), "diagram deleted then restored: byte for byte");
  check(() => assert.equal(journal().at(-1).what, "undid"), "restored diagram journal line");

  // ── the opening diagram: a mark on one diagram's record, d-map by no mark. Refusals change
  // nothing; the diagram the map opens on can't be deleted, whichever it is; set back, no trace.
  for (const [body, status] of [[{}, 400], [{ diagramId: "" }, 400], [{ diagramId: "d-nope" }, 404]]) {
    r = await post("set-opening", body);
    check(() => assert.equal(r.status, status, `set-opening ${JSON.stringify(body)}`), "set-opening refused");
  }
  check(() => assert.deepEqual(texts(), beforeDeleteDiagram), "set-opening refusals: as it was");
  const marked = () => Object.values(parsed()).filter((f) => f.diagram.opensMap === true).map((f) => f.diagram.id);
  r = await post("set-opening", { diagramId: did });
  check(() => assert.equal(r.ok, true), "set-opening ok");
  check(() => assert.deepEqual(marked(), [did]), "the diagram is marked");
  check(() => assert.ok(readFileSync(join(dir, `${did}.json`), "utf-8").split("\n")[1].endsWith(',"opensMap":true},')), "the mark at the record's end");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).ids], ["set the opening diagram", [did, did]]), "set-opening journal line");
  r = await post("delete-diagram", { diagramId: did });
  check(() => assert.equal(r.status, 400), "the opening diagram can't be deleted");
  r = await post("set-opening", { diagramId: podcast.diagram.id });
  check(() => assert.deepEqual(marked(), [podcast.diagram.id]), "one mark at a time");
  r = await post("set-opening", { diagramId: "d-map" });
  check(() => assert.deepEqual(marked(), []), "d-map opens by no mark");
  check(() => assert.deepEqual(texts(), beforeDeleteDiagram), "opening set and set back: byte for byte");
  wellFormed();
  // Now delete the test diagram and its door waypoint so the map returns to original.
  await post("delete-diagram", { diagramId: did });
  await post("delete-waypoint", { waypointId: door });
  check(() => assert.deepEqual(texts(), original), "diagram and door deleted: as it was");

  // ── a tour made on a diagram, in that diagram's file.
  const tid = "t-1797000000000-abc123";
  r = await post("add-tour", { id: tid, name: "A walk", diagramId: podcast.diagram.id });
  check(() => assert.equal(r.ok, true), "add-tour ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before), "add-tour answers before and changed");
  check(() => assert.deepEqual(changed(original), ["d-podcast.json"]), "the tour goes in its diagram's file");
  const madeTour = parsed()["d-podcast.json"].tours.find((t) => t.id === tid);
  check(() => assert.deepEqual(Object.keys(madeTour), ["id", "name", "description", "createdAt", "updatedAt", "diagramId", "stops"]),
    "the tour record's fields, in order");
  check(() => assert.deepEqual([madeTour.name, madeTour.description, madeTour.diagramId, madeTour.stops], ["A walk", "", podcast.diagram.id, []]),
    "a name, no description, no stops");
  check(() => assert.ok(!Number.isNaN(Date.parse(madeTour.createdAt)) && madeTour.updatedAt === madeTour.createdAt), "createdAt and updatedAt");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "tour", "ids"]), "tour journal fields in order");
  check(() => assert.deepEqual([j.at(-1).diagram, j.at(-1).what, j.at(-1).tour, j.at(-1).ids],
    [podcast.diagram.name, "made a tour", "A walk", [tid, podcast.diagram.id]]), "made-a-tour line");
  const withTour = texts();
  for (const [body, status] of [
    [{ id: "t-1797000000001-aaaaaa", diagramId: "d-map" }, 400],
    [{ id: "t-1797000000001-aaaaaa", name: "  ", diagramId: "d-map" }, 400],
    [{ id: "nope", name: "X", diagramId: "d-map" }, 400],
    [{ id: "t-1797000000001-aaaaaa", name: "X", diagramId: "d-nope" }, 400],
    [{ id: tid, name: "X", diagramId: "d-map" }, 409],
    [{ id: all["d-map.json"].tours[0].id, name: "X", diagramId: "d-map" }, 409],
  ]) {
    r = await post("add-tour", body);
    check(() => assert.equal(r.status, status, `add-tour ${JSON.stringify(body)}`), "add-tour refused");
  }
  check(() => assert.deepEqual(texts(), withTour), "add-tour refusals: as it was");

  // ── its name, description and stops set; each save stamps updatedAt; stops kept as storedStops keeps them.
  r = await post("set-tour", { tourId: tid, name: "A longer walk" });
  check(() => assert.equal(r.ok, true), "set-tour ok");
  r = await post("set-tour", { tourId: tid, description: "Through the **podcast**." });
  r = await post("set-tour", { tourId: tid, stops: [{ waypointId: a.id }, { waypointId: b.id, narrative: "  " }, { waypointId: w0.id, narrative: " Here. ", extra: 1 }] });
  check(() => assert.deepEqual(changed(original), ["d-podcast.json"]), "set-tour touches the tour's file only");
  const setLines = texts()["d-podcast.json"].split("\n").filter((l, i) => l !== withTour["d-podcast.json"].split("\n")[i]);
  check(() => assert.equal(setLines.length, 1), "set-tour changes one line");
  const walked = parsed()["d-podcast.json"].tours.find((t) => t.id === tid);
  check(() => assert.deepEqual(Object.keys(walked), Object.keys(madeTour)), "the record keeps its fields in order");
  check(() => assert.deepEqual([walked.name, walked.description, walked.createdAt], ["A longer walk", "Through the **podcast**.", madeTour.createdAt]),
    "name and description set, createdAt kept");
  check(() => assert.deepEqual(walked.stops, [{ waypointId: a.id }, { waypointId: b.id }, { waypointId: w0.id, narrative: "Here." }]),
    "stops in order, a narrative only when it has words");
  check(() => assert.ok(Date.parse(walked.updatedAt) >= Date.parse(madeTour.updatedAt)), "updatedAt stamped");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual([j.at(-1).what, j.at(-1).tour, j.at(-2).what], ["changed a tour", "A longer walk", "made a tour"]),
    "three set-tours within a minute are one line, with the tour's new name");
  const walkedTexts = texts();
  for (const [body, status] of [
    [{ tourId: "t-nope", name: "X" }, 404],
    [{ name: "X" }, 400],
    [{ tourId: tid, name: "  " }, 400],
    [{ tourId: tid, description: 3 }, 400],
    [{ tourId: tid, stops: "a" }, 400],
    [{ tourId: tid, stops: [{ narrative: "no waypoint" }] }, 400],
  ]) {
    r = await post("set-tour", body);
    check(() => assert.equal(r.status, status, `set-tour ${JSON.stringify(body)}`), "set-tour refused");
  }
  check(() => assert.deepEqual(texts(), walkedTexts), "set-tour refusals: as it was");

  // ── deleted, answering what it took; undone, byte for byte; deleted for good.
  r = await post("delete-tour", { tourId: tid });
  check(() => assert.equal(r.ok, true), "delete-tour ok");
  check(() => assert.deepEqual(r.removed, { waypoints: [], appearances: [], edges: [], stops: [], tours: [walked] }), "delete-tour answers the tour as removed");
  check(() => assert.ok(!parsed()["d-podcast.json"].tours.some((t) => t.id === tid)), "the tour is gone");
  check(() => assert.deepEqual(texts()["d-podcast.json"], original["d-podcast.json"]), "and its file is as it was before the tour");
  check(() => assert.deepEqual(journal().at(-1).what, "deleted a tour"), "deleted-a-tour line");
  r = await post("undo", {});
  check(() => assert.equal(r.ok, true), "restore a tour ok");
  check(() => assert.deepEqual(texts(), walkedTexts), "deleted then restored: byte for byte");
  j = journal();
  check(() => assert.deepEqual([j.at(-1).what, j.at(-1).tour, j.at(-1).ids], ["undid", "A longer walk", [tid, podcast.diagram.id]]), "restored-a-tour line");
  r = await post("delete-tour", { tourId: tid });
  check(() => assert.deepEqual(texts(), original), "deleted for good: as it was");
  r = await post("delete-tour", { tourId: tid });
  check(() => assert.equal(r.status, 404), "a deleted tour is not there to delete");
  // A tour the map had, with its stops, deleted and restored.
  const studioTour = all["d-map.json"].tours[0];
  r = await post("delete-tour", { tourId: studioTour.id });
  check(() => assert.equal(r.removed.tours[0].stops.length, studioTour.stops.length), "the removed tour keeps its stops");
  await post("undo", {});
  check(() => assert.deepEqual(texts(), original), "the map's tour deleted then restored: as it was");
  await post("redo", {});
  check(() => assert.ok(!parsed()["d-map.json"].tours.some((t) => t.id === studioTour.id)), "redo deletes it again");
  await post("undo", {});
  check(() => assert.deepEqual(texts(), original), "and undo brings it back");

  // ── a link's label, end symbols and line (set-link): a field set where it is, a new field at the
  //    record's end, an empty one taken off; set and taken off, as it was.
  const allEdges = files.flatMap((f) => f.edges);
  const titleIn = (id) => waypoints.find((w) => w.id === id)?.label ?? id;
  const linkNameOf = (e) => `${titleIn(e.source)} → ${titleIn(e.target)}`;
  const edgeFile = (id) => Object.keys(all).find((n) => all[n].edges.some((e) => e.id === id));
  const bare = allEdges.find((e) => "label" in e && !("startMarker" in e) && !("endMarker" in e) && !("lineStyle" in e));
  const unlabelled = allEdges.find((e) => !("label" in e));
  check(() => assert.ok(bare && unlabelled, "the map has a link with no symbols and one with no label"), "links to style");
  const edgeNow = (id) => parsed()[edgeFile(id)].edges.find((e) => e.id === id);
  const oneLine = (name) => texts()[name].split("\n").filter((l, i) => l !== original[name].split("\n")[i]).length;
  r = await post("set-link", { edgeId: bare.id, startMarker: "diamond", endMarker: "bar", lineStyle: "dotted" });
  check(() => assert.equal(r.ok, true), "set-link ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before), "set-link answers before and changed");
  check(() => assert.deepEqual(changed(original), [edgeFile(bare.id)]), "set-link touches the link's file only");
  check(() => assert.equal(oneLine(edgeFile(bare.id)), 1), "set-link changes one line");
  check(() => assert.deepEqual(Object.keys(edgeNow(bare.id)), [...Object.keys(bare), "startMarker", "endMarker", "lineStyle"]),
    "new fields at the record's end, in order");
  check(() => assert.deepEqual(edgeNow(bare.id), { ...bare, startMarker: "diamond", endMarker: "bar", lineStyle: "dotted" }), "the symbols and line set");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "link", "ids"]), "changed-a-link fields in order");
  check(() => assert.deepEqual([j.at(-1).diagram, j.at(-1).what, j.at(-1).link, j.at(-1).ids],
    [all[edgeFile(bare.id)].diagram.name, "changed a link", linkNameOf(bare), [bare.id, all[edgeFile(bare.id)].diagram.id]]), "changed-a-link line");
  r = await post("set-link", { edgeId: bare.id, endMarker: "socket" });
  check(() => assert.deepEqual(Object.keys(edgeNow(bare.id)), [...Object.keys(bare), "startMarker", "endMarker", "lineStyle"]), "a field changed stays where it is");
  check(() => assert.equal(edgeNow(bare.id).endMarker, "socket"), "the end symbol changed");
  check(() => assert.equal(edgeNow(bare.id).startMarker, "diamond"), "a field left out stays");
  for (const m of ["none", "arrow", "diamond", "circle", "socket", "bar"]) {
    r = await post("set-link", { edgeId: bare.id, startMarker: m });
    check(() => assert.equal(edgeNow(bare.id).startMarker, m), `start symbol ${m}`);
  }
  for (const s of ["solid", "dashed", "dotted", "double"]) {
    r = await post("set-link", { edgeId: bare.id, lineStyle: s });
    check(() => assert.equal(edgeNow(bare.id).lineStyle, s), `line ${s}`);
  }
  r = await post("set-link", { edgeId: bare.id, startMarker: null, endMarker: "", lineStyle: null });
  check(() => assert.deepEqual(texts(), original), "symbols and line taken off: as it was");
  r = await post("set-link", { edgeId: bare.id, label: "Another label" });
  check(() => assert.equal(oneLine(edgeFile(bare.id)), 1), "a new label changes one line");
  check(() => assert.deepEqual(Object.keys(edgeNow(bare.id)), Object.keys(bare)), "a label changed stays where it is");
  r = await post("set-link", { edgeId: bare.id, label: bare.label });
  check(() => assert.deepEqual(texts(), original), "label set back: as it was");
  r = await post("set-link", { edgeId: unlabelled.id, label: "runs on" });
  check(() => assert.deepEqual(Object.keys(edgeNow(unlabelled.id)), [...Object.keys(unlabelled), "label"]), "a new label at the record's end");
  check(() => assert.equal(edgeNow(unlabelled.id).label, "runs on"), "the label set");
  r = await post("set-link", { edgeId: unlabelled.id, label: "" });
  check(() => assert.deepEqual(texts(), original), "an empty label takes the label off: as it was");
  r = await post("set-link", { edgeId: unlabelled.id, label: "x" });
  r = await post("set-link", { edgeId: unlabelled.id, label: null });
  check(() => assert.deepEqual(texts(), original), "a null label takes it off too");
  j = journal();
  check(() => assert.deepEqual(j.slice(-3).map((l) => [l.what, l.ids[0]]),
    [["undid", j.at(-3).ids[0]], ["changed a link", bare.id], ["changed a link", unlabelled.id]]), "set-links within a minute on one link are one line");
  // ── its sides, set by hand on a diagram (handlesDiagramId); unpinned and set back, as it was.
  const loose = allEdges.find((e) => !("handlesDiagramId" in e) && "label" in e);
  const pin = { sourceHandle: loose.sourceHandle === "left" ? "right-top" : "left", targetHandle: "bottom-right", handlesDiagramId: "d-map" };
  r = await post("set-link", { edgeId: loose.id, ...pin });
  check(() => assert.equal(r.ok, true), "sides set");
  check(() => assert.equal(oneLine(edgeFile(loose.id)), 1), "sides change one line");
  check(() => assert.deepEqual(edgeNow(loose.id), { ...loose, ...pin }), "the sides and the pin saved");
  check(() => assert.deepEqual(Object.keys(edgeNow(loose.id)), [...Object.keys(loose), "handlesDiagramId"]), "the pin at the record's end");
  wellFormed();
  r = await post("set-link", { edgeId: loose.id, sourceHandle: loose.sourceHandle, targetHandle: loose.targetHandle, handlesDiagramId: null });
  check(() => assert.deepEqual(texts(), original), "unpinned and set back: as it was");
  for (const [body, status] of [
    [{ edgeId: bare.id, sourceHandle: "middle" }, 400],
    [{ edgeId: bare.id, targetHandle: null }, 400],
    [{ edgeId: bare.id, sourceHandle: "left", handlesDiagramId: "d-nope" }, 404],
    [{ edgeId: bare.id, handlesDiagramId: 3 }, 400],
    [{ edgeId: bare.id, startMarker: "star" }, 400],
    [{ edgeId: bare.id, endMarker: "Arrow" }, 400],
    [{ edgeId: bare.id, lineStyle: "wavy" }, 400],
    [{ edgeId: bare.id, label: 3 }, 400],
    [{ label: "x" }, 400],
    [{ edgeId: "e-nope", label: "x" }, 404],
    [{ edgeId: "e-nope", lineStyle: "wavy" }, 400],                // the style is checked first
    [{ edgeId: bare.id, label: "x", lineStyle: "wavy" }, 400],    // and nothing of a refused body is kept
  ]) {
    r = await post("set-link", body);
    check(() => assert.equal(r.status, status, `set-link ${JSON.stringify(body)}`), "set-link refused");
  }
  check(() => assert.deepEqual(texts(), original), "set-link refusals: as it was");

  // ── an end moved to another waypoint (set-link source, target): the record keeps every other
  //    field and its place in the key order; the link goes to its new starting waypoint's file when
  //    that differs; each move and its way back leave the files as they were, byte for byte.
  {
    const mover = allEdges.find((e) => "label" in e && e.source !== e.target);
    const here = edgeFile(mover.id);
    const target2 = waypoints.find((w) => w.id !== mover.source && w.id !== mover.target && homeName(w.id) === here);
    const away = waypoints.find((w) => w.id !== mover.source && w.id !== mover.target && homeName(w.id) !== here);
    check(() => assert.ok(target2 && away, "waypoints to move an end to, in this file and in another"), "waypoints to move ends to");
    const faced = { sourceHandle: "top", targetHandle: "bottom", handlesDiagramId: null };
    r = await post("set-link", { edgeId: mover.id, target: target2.id, ...faced });
    check(() => assert.equal(r.ok, true), "target moved");
    check(() => assert.deepEqual(changed(original), [here]), "a target moved in the same file touches that file only");
    check(() => assert.deepEqual(Object.keys(edgeNow(mover.id)), Object.keys(mover).filter((k) => k !== "handlesDiagramId")), "the keys stay in order");
    check(() => assert.deepEqual(edgeNow(mover.id), { ...Object.fromEntries(Object.entries(mover).filter(([k]) => k !== "handlesDiagramId")),
      target: target2.id, sourceHandle: "top", targetHandle: "bottom" }), "the target moved, the rest kept");
    wellFormed();
    r = await post("set-link", { edgeId: mover.id, target: mover.target, sourceHandle: mover.sourceHandle, targetHandle: mover.targetHandle,
      ...("handlesDiagramId" in mover ? { handlesDiagramId: mover.handlesDiagramId } : {}) });
    check(() => assert.deepEqual(texts(), original), "the target moved back: as it was");
    r = await post("set-link", { edgeId: mover.id, source: away.id, ...faced });
    check(() => assert.equal(r.ok, true), "source moved to another file");
    check(() => assert.deepEqual(changed(original).sort(), [here, homeName(away.id)].sort()), "a source moved to another home touches both files");
    check(() => assert.ok(parsed()[homeName(away.id)].edges.some((e) => e.id === mover.id)), "the link is in its new starting waypoint's file");
    const nowThere = parsed()[homeName(away.id)].edges.find((e) => e.id === mover.id);
    check(() => assert.equal(nowThere.source, away.id), "the source moved");
    check(() => assert.equal(nowThere.label, mover.label), "the label kept");
    wellFormed();
    r = await post("set-link", { edgeId: mover.id, source: mover.source, sourceHandle: mover.sourceHandle, targetHandle: mover.targetHandle,
      ...("handlesDiagramId" in mover ? { handlesDiagramId: mover.handlesDiagramId } : {}) });
    check(() => assert.deepEqual(texts(), original), "the source moved back: as it was");
    for (const [body, status] of [
      [{ edgeId: mover.id, source: "w-nope" }, 404],
      [{ edgeId: mover.id, target: "w-nope" }, 404],
      [{ edgeId: mover.id, source: mover.target }, 400],
      [{ edgeId: mover.id, target: mover.source }, 400],
      [{ edgeId: mover.id, source: 3 }, 400],
      [{ edgeId: mover.id, label: "x", source: "w-nope" }, 404],
    ]) {
      r = await post("set-link", body);
      check(() => assert.equal(r.status, status, `set-link ${JSON.stringify(body)}`), "an end move refused");
    }
    check(() => assert.deepEqual(texts(), original), "refused end moves: as it was");
  }

  // ── a waypoint shown on another diagram (add-appearance), where it sorts in that diagram's
  //    file; removed (remove-appearance), answering what it took; undone byte for byte.
  const onPodcast = (id) => podcast.appearances.some((a) => a.waypointId === id);
  const guest = all["d-map.json"].waypoints.find((w) => !w.opensDiagramId && !onPodcast(w.id));
  const pod = podcast.diagram.id;
  r = await post("add-appearance", { waypointId: guest.id, diagramId: pod, position: { x: 12.5, y: -40 } });
  check(() => assert.equal(r.ok, true), "add-appearance ok");
  check(() => assert.ok(Number.isFinite(r.before) && r.changed >= r.before), "add-appearance answers before and changed");
  check(() => assert.deepEqual(changed(original), ["d-podcast.json"]), "the appearance goes in the file of the diagram it is on");
  const shownThere = parsed()["d-podcast.json"].appearances.find((a) => a.waypointId === guest.id);
  check(() => assert.deepEqual(Object.keys(shownThere), ["waypointId", "diagramId", "position"]), "the appearance's fields, in order");
  check(() => assert.deepEqual(shownThere, { waypointId: guest.id, diagramId: pod, position: { x: 12.5, y: -40 } }), "the appearance record");
  check(() => assert.equal(texts()["d-podcast.json"].split("\n").length - original["d-podcast.json"].split("\n").length,
    podcast.appearances.length ? 1 : 2), "one record added");
  wellFormed();
  j = journal();
  check(() => assert.deepEqual(Object.keys(j.at(-1)), ["at", "diagram", "what", "waypoint", "ids"]), "showed-elsewhere fields in order");
  check(() => assert.deepEqual([j.at(-1).diagram, j.at(-1).what, j.at(-1).waypoint, j.at(-1).ids],
    [podcast.diagram.name, "showed elsewhere", guest.label, [guest.id, pod]]), "showed-elsewhere line");
  const withGuest = texts();
  const door0 = waypoints.find((w) => w.opensDiagramId);
  for (const [body, status] of [
    [{ waypointId: guest.id, diagramId: pod, position: { x: 0, y: 0 } }, 400],              // twice
    [{ waypointId: guest.id, diagramId: "d-map", position: { x: 0, y: 0 } }, 400],          // its home
    [{ waypointId: door0.id, diagramId: door0.opensDiagramId, position: { x: 0, y: 0 } }, 400],   // the diagram a door opens
    [{ waypointId: "w-nope", diagramId: pod, position: { x: 0, y: 0 } }, 400],
    [{ waypointId: guest.id, diagramId: "d-nope", position: { x: 0, y: 0 } }, 400],
    [{ waypointId: guest.id, diagramId: "d-screencast" }, 400],
    [{ waypointId: guest.id, diagramId: "d-screencast", position: { x: "1", y: 0 } }, 400],
    [{ diagramId: "d-screencast", position: { x: 0, y: 0 } }, 400],
  ]) {
    r = await post("add-appearance", body);
    check(() => assert.equal(r.status, status, `add-appearance ${JSON.stringify(body)}`), "add-appearance refused");
  }
  check(() => assert.deepEqual(texts(), withGuest), "add-appearance refusals: as it was");
  r = await post("remove-appearance", { waypointId: guest.id, diagramId: pod });
  check(() => assert.equal(r.ok, true), "remove-appearance ok");
  check(() => assert.deepEqual(r.removed, { waypoints: [], appearances: [shownThere], edges: [], stops: [] }), "remove-appearance answers it as removed");
  check(() => assert.deepEqual(texts(), original), "shown and removed: as it was");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).ids], ["unshowed", [guest.id, pod]]), "unshowed line");
  r = await post("undo", {});
  check(() => assert.equal(r.ok, true), "restore an appearance ok");
  check(() => assert.deepEqual(texts(), withGuest), "removed then restored: byte for byte");
  check(() => assert.deepEqual([journal().at(-1).what, journal().at(-1).waypoint, journal().at(-1).ids],
    ["undid", guest.label, [guest.id, pod]]), "restored-an-appearance line");
  await post("redo", {});
  check(() => assert.deepEqual(texts(), original), "redone: gone again");
  await post("undo", {});
  check(() => assert.deepEqual(texts(), withGuest), "and undone again");
  await post("remove-appearance", { waypointId: guest.id, diagramId: pod });
  check(() => assert.deepEqual(texts(), original), "removed for good: as it was");
  // An appearance the map had, removed: only its record goes (its links and tour stops stay),
  // and restored, byte for byte.
  const [had, hadFile] = Object.entries(all).flatMap(([n, f]) => f.appearances.map((a) => [a, n]))[0];
  r = await post("remove-appearance", { waypointId: had.waypointId, diagramId: had.diagramId });
  check(() => assert.deepEqual(r.removed.appearances, [had]), "the map's appearance removed");
  check(() => assert.deepEqual(changed(original), [hadFile]), "only its own file changes");
  check(() => assert.deepEqual(parsed()[hadFile].appearances, all[hadFile].appearances.filter((a) => a !== had)), "only that record goes");
  const kept = Object.values(parsed());
  check(() => assert.equal(JSON.stringify(kept.flatMap((f) => f.edges)), JSON.stringify(files.flatMap((f) => f.edges))), "links are left as they were");
  check(() => assert.equal(JSON.stringify(kept.flatMap((f) => f.tours)), JSON.stringify(files.flatMap((f) => f.tours))), "tour stops are left as they were");
  await post("undo", {});
  check(() => assert.deepEqual(texts(), original), "the map's appearance removed then restored: as it was");
  for (const [body, status] of [
    [{ waypointId: guest.id, diagramId: pod }, 404],
    [{ waypointId: had.waypointId }, 400],
    [{ diagramId: had.diagramId }, 400],
  ]) {
    r = await post("remove-appearance", body);
    check(() => assert.equal(r.status, status, `remove-appearance ${JSON.stringify(body)}`), "remove-appearance refused");
  }
  check(() => assert.deepEqual(texts(), original), "remove-appearance refusals: as it was");

  // ── refusals change nothing.
  for (const [route, body, status] of [
    ["retitle", { waypointId: "w-nope", label: "x" }, 404],
    ["retitle", { waypointId: w0.id, label: "  " }, 400],
    ["set-type", { waypointId: w0.id, type: "Widget" }, 400],
    ["set-type", { waypointId: w0.id, type: "feature" }, 400],
    ["set-type", { waypointId: w0.id }, 400],
    ["set-type", { waypointId: "w-nope", type: "Feature" }, 404],
    ["set-crossed-out", { waypointId: w0.id }, 400],
    ["set-crossed-out", { waypointId: w0.id, crossedOut: "yes" }, 400],
    ["set-crossed-out", { waypointId: "w-nope", crossedOut: true }, 404],
    ["set-show-description", { waypointId: w0.id }, 400],
    ["set-show-description", { waypointId: w0.id, showDescription: "yes" }, 400],
    ["set-show-description", { waypointId: "w-nope", showDescription: true }, 404],
    ["add-link", { id: "e-1-a", source: a.id, target: b.id, sourceHandle: "middle", targetHandle: "left" }, 400],
    ["add-link", { id: "e-1-a", source: a.id, target: a.id, sourceHandle: "right", targetHandle: "left" }, 400],
    ["add-waypoint", { id: "w-1-a", label: "x", type: "Feature", position: { x: 0, y: 0 }, diagramId: "d-nope" }, 404],
    ["delete-link", { edgeId: "e-nope" }, 404],
    ["nope", {}, 404],
  ]) {
    r = await post(route, body);
    check(() => assert.equal(r.status, status, `${route} ${JSON.stringify(body)}`), `${route} refused`);
  }
  check(() => assert.deepEqual(texts(), original), "refusals: as it was");

  j = journal();
  check(() => assert.deepEqual(j.map((l) => l.what),
    ["retitled", "described", "retyped", "crossed out", "deleted", "undid", "removed the X", "showed the description", "hid the description", "replaced", "deleted", "removed the X", "set a door", "set a door", "showed elsewhere", "added", "deleted", "linked", "unlinked", "deleted", "undid",
      "moved several", "changed a link", "moved", "undid", "changed a link", "moved several", "undid", "changed a link",
      "deleted several", "undid", "deleted several", "undid", "unlinked", "undid",
      "made a diagram", "renamed a diagram", "added", "showed elsewhere", "linked", "deleted a diagram", "undid",
      "set the opening diagram", "set the opening diagram", "set the opening diagram", "deleted a diagram", "deleted",
      "made a tour", "changed a tour", "deleted a tour", "undid", "deleted a tour", "deleted a tour", "undid", "redid", "undid",
      "changed a link", "changed a link", "changed a link", "changed a link", "changed a link",
      "showed elsewhere", "unshowed", "undid", "redid", "undid", "unshowed", "unshowed", "undid"]), "the journal");
  check(() => assert.ok(j.every((l) => (/several/.test(l.edit ?? l.what) ? l.ids.length > 2 : l.ids.length === 2) && typeof l.diagram === "string")), "every line has ids and a diagram");

  // ── the log: one line per event, `<ISO> [<category>] op=<name> key=value …` (README "Log vocabulary").
  const logFile = join(dir, ".server.log");
  const pause = () => new Promise((ok) => setTimeout(ok, 60));   // a request's exit is written as its answer finishes
  // Each line as { at, category, op, fields }, a quoted value unquoted; a line not in the form fails.
  const parseLine = (l) => {
    const m = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) \[([a-z]+)\] op=([A-Za-z0-9-]+)((?: [A-Za-z][\w-]*=(?:"(?:[^"\\]|\\.)*"|[^\s"=]+))*)$/.exec(l);
    assert.ok(m, `a line not in the form: ${l}`);
    const fields = {};
    for (const [, k, v] of m[4].matchAll(/ ([A-Za-z][\w-]*)=("(?:[^"\\]|\\.)*"|[^\s"=]+)/g)) fields[k] = v.startsWith('"') ? JSON.parse(v) : v;
    return { at: m[1], category: m[2], op: m[3], fields };
  };
  const logText = () => (existsSync(logFile) ? readFileSync(logFile, "utf-8") : "");
  const logged = () => logText().split("\n").filter(Boolean).map(parseLine);
  const of = (category) => logged().filter((l) => l.category === category);
  await pause();
  check(() => assert.ok(logged().length > 40), "the log has lines");
  check(() => assert.ok(logText().split("\n").filter(Boolean).every((l) => /^\S+Z \[[a-z]+\] op=/.test(l))), "every line: time, [category], op");

  // .gitignore: the copied one had only the journal's line; the log's is added, once.
  const gitignore = readFileSync(join(dir, ".gitignore"), "utf-8").split("\n");
  check(() => assert.ok(gitignore.includes(".journal.jsonl") && gitignore.includes(".server.log*") && gitignore.includes(".history.db*"), `${gitignore}`), "the log's and the history's lines added to an existing .gitignore");
  check(() => assert.equal(gitignore.filter((l) => l === ".server.log*").length, 1), "the log's line is there once");
  check(() => assert.deepEqual(of("server").filter((l) => l.op === "gitignore").map((l) => l.fields.added), [".server.log*,.history.db*"]),
    "[server] op=gitignore says what it added");

  // [server] op=start: the port, the map, the folder, the process.
  const started = of("server").find((l) => l.op === "start");
  check(() => assert.deepEqual([started.fields.port, started.fields.map, started.fields.dir], [String(port), mapName, dir]), "[server] op=start");
  check(() => assert.ok(/^\d+$/.test(started.fields.pid) && started.fields.node.startsWith("v")), "start names the pid and node");

  // [route]: an entry and an exit per request, with one id; ping not logged.
  const routeLines = of("route");
  check(() => assert.ok(routeLines.every((l) => l.op === "request" && ["entry", "exit"].includes(l.fields.phase))), "[route] op=request phase=entry|exit");
  const entries = routeLines.filter((l) => l.fields.phase === "entry"), exits = routeLines.filter((l) => l.fields.phase === "exit");
  check(() => assert.ok(entries.every((l) => /^\d+$/.test(l.fields.id) && ["GET", "POST"].includes(l.fields.method) && l.fields.path.startsWith("/declare/api/"))),
    "an entry: id, method, path");
  check(() => assert.ok(exits.every((l) => /^\d+$/.test(l.fields.id) && /^\d{3}$/.test(l.fields.status) && /^\d+$/.test(l.fields.ms))), "an exit: id, status, ms");
  const exitIds = new Set(exits.map((l) => l.fields.id));
  check(() => assert.deepEqual(entries.filter((l) => !exitIds.has(l.fields.id)), []), "every entry has its exit");
  check(() => assert.equal(entries.length, exits.length), "as many exits as entries");
  check(() => assert.ok(!entries.some((l) => l.fields.path.endsWith("/ping"))), "a ping is not logged");
  const n0 = logged().length;
  await fetch(`http://127.0.0.1:${port}/declare/api/ping`);
  await fetch(`http://127.0.0.1:${port}/declare/api/ping`);
  await pause();
  check(() => assert.equal(logged().length, n0), "pings add nothing");

  // [write]: the route, the request's id, the ids from its journal line, the files written.
  const firstRetitle = entries.find((l) => l.fields.path.endsWith("/retitle"));
  const wrote = of("write").find((l) => l.fields.id === firstRetitle.fields.id);
  check(() => assert.deepEqual([wrote.op, wrote.fields.ids, wrote.fields.files], ["retitle", `${w0.id},d-map`, "d-map.json"]), "[write] op=retitle id ids files");
  check(() => assert.ok(!logText().includes("A new title") && !logText().includes("Some **words**")), "no words in the log");
  const delWrite = of("write").filter((l) => l.op === "delete-waypoint").sort((p, q) => q.fields.removed - p.fields.removed)[0];
  check(() => assert.ok(Number(delWrite.fields.removed) > 0 && delWrite.fields.files.includes(",")), "[write] a delete says how many records it removed, and the files");

  // [refuse]: the route, the request's id, the status, why, and the ids it named.
  const refusedLink = of("refuse").find((l) => l.op === "add-link" && l.fields.status === "400");
  check(() => assert.ok(refusedLink && /handles must be/.test(refusedLink.fields.error) && refusedLink.fields.ids.split(",").includes(a.id), JSON.stringify(refusedLink)),
    "[refuse] op=add-link status error ids");
  check(() => assert.ok(exits.some((l) => l.fields.id === refusedLink.fields.id && l.fields.status === "400")), "a refusal's exit has its status");
  const nope = of("refuse").find((l) => l.op === "nope");
  check(() => assert.deepEqual([nope.fields.status, nope.fields.error], ["404", 'no route "nope"']), "an unknown route: [refuse] 404");
  const unknownGet = await fetch(`http://127.0.0.1:${port}/declare/api/whatever`);
  await pause();
  check(() => assert.equal(unknownGet.status, 404), "an unknown GET route is 404");
  check(() => assert.deepEqual([logged().at(-2).category, logged().at(-2).op, logged().at(-1).fields.phase], ["refuse", "whatever", "exit"]), "and logged");
  const badJson = await fetch(`http://127.0.0.1:${port}/declare/api/retitle`, { method: "POST", body: "{nope" });
  await pause();
  check(() => assert.deepEqual([badJson.status, logged().at(-2).fields.error], [400, "invalid JSON"]), "bad JSON is refused and logged");

  // [viewer] and [reload] from api/log: fields as sent, quoted where needed, capped; never journalled.
  const journalBefore = journal().length;
  const quietLog = await changedNow();
  let before = logged().length;
  r = await post("log", { op: "write-failed", fields: { route: "retitle", why: "rejected 400: label must be a non-empty string" } });
  check(() => assert.deepEqual(r, { status: 200, ok: true }), "api/log answers ok, with no before or changed");
  let L = logged();
  check(() => assert.equal(L.length, before + 1), "api/log adds one line, and no [route] lines for itself");
  check(() => assert.deepEqual([L.at(-1).category, L.at(-1).op, L.at(-1).fields], ["viewer", "write-failed",
    { route: "retitle", why: "rejected 400: label must be a non-empty string" }]), "[viewer] op=write-failed, a value with spaces quoted");
  check(() => assert.ok(logText().trimEnd().endsWith('route=retitle why="rejected 400: label must be a non-empty string"')), "unquoted where it can be");
  r = await post("log", { category: "reload", op: "done", fields: { reason: "changed", files: 8, ms: 41, dropped: null, nested: { a: 1 } } });
  L = logged();
  check(() => assert.deepEqual([L.at(-1).category, L.at(-1).op, L.at(-1).fields], ["reload", "done", { reason: "changed", files: "8", ms: "41", nested: '{"a":1}' }]),
    "[reload] op=done; a null field left out, an object as JSON");
  r = await post("log", { op: "boot", fields: { why: "x".repeat(5000), "bad key": 1, op: "sneaky" } });
  L = logged();
  check(() => assert.ok(L.at(-1).fields.why.length <= 2049 && !("bad key" in L.at(-1).fields)), "a value cut to 2 KB; a bad field name dropped");
  check(() => assert.equal(L.at(-1).op, "boot"), "a field can't change the op");
  before = logged().length;
  for (const [body, why] of [[{ op: "Bad Op" }, "a bad op"], [{ category: "server", op: "start" }, "a category the viewer may not use"], [{ fields: {} }, "no op"]]) {
    r = await post("log", body);
    check(() => assert.equal(r.status, 400), `api/log refuses ${why}`);
  }
  await pause();
  L = logged();
  check(() => assert.deepEqual(L.slice(before).map((l) => l.category), ["route", "refuse", "route", "route", "refuse", "route", "route", "refuse", "route"]),
    "a refused api/log is logged as a request: entry, refuse, exit");
  check(() => assert.equal(journal().length, journalBefore), "api/log is never journalled");
  check(() => assert.deepEqual(texts(), original), "api/log changes no map file");
  await checkAsync(async () => assert.equal(await changedNow(), quietLog), "logging doesn't move changed");

  // An entry with no exit, as a server that died inside a request leaves it, is found.
  const torn = logText() + `${new Date().toISOString()} [route] op=request phase=entry id=99999 method=POST path=/declare/api/retitle\n`;
  const tornLines = torn.split("\n").filter(Boolean).map(parseLine).filter((l) => l.category === "route");
  const done = new Set(tornLines.filter((l) => l.fields.phase === "exit").map((l) => l.fields.id));
  check(() => assert.deepEqual(tornLines.filter((l) => l.fields.phase === "entry" && !done.has(l.fields.id)).map((l) => l.fields.id), ["99999"]),
    "an entry with no exit is found");

  // Kept to about 1 MB: past it the log becomes .server.log.1, and the new log says so first.
  writeFileSync(logFile, `${new Date().toISOString()} [server] op=old filler=${"z".repeat(1024 * 1024)}\n`);
  await post("log", { op: "after-the-turn" });
  check(() => assert.ok(existsSync(logFile + ".1")), "the full log is kept as .server.log.1");
  check(() => assert.ok(readFileSync(logFile + ".1", "utf-8").includes("op=old")), ".server.log.1 is the old log");
  L = logged();
  check(() => assert.deepEqual(L.map((l) => [l.category, l.op]), [["server", "log-rotated"], ["viewer", "after-the-turn"]]), "the new log: log-rotated, then the line");
  check(() => assert.ok(Number(L[0].fields.bytes) > 1024 * 1024 && L[0].fields.kept === ".server.log.1"), "log-rotated says how big the old log was");
  writeFileSync(logFile, `${new Date().toISOString()} [server] op=older filler=${"z".repeat(1024 * 1024)}\n`);
  await post("log", { op: "again" });
  check(() => assert.ok(readFileSync(logFile + ".1", "utf-8").includes("op=older")), "one old copy: the next turn replaces it");
  check(() => assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith(".server.log")).sort(), [".server.log", ".server.log.1"]), "two files at most");
  await checkAsync(async () => assert.equal(await changedNow(), quietLog), "turning the log over doesn't move changed");

  // ── a map folder that isn't there yet: the server makes it, with an empty Overview, and starts.
  const fresh = join(spare, "nested", "newmap");
  const port2 = await freePort();
  const second = spawn(process.execPath, [join(repo, "server.mjs"), "--map", fresh, "--port", String(port2)], { stdio: ["ignore", "pipe", "inherit"] });
  try {
    const said = String(await new Promise((ok) => second.stdout.once("data", ok)));
    check(() => assert.ok(said.includes(`:${port2}/declare/?map=newmap`), `banner: ${said}`), "a fresh map's banner has ?map=newmap");
    check(() => assert.deepEqual(readdirSync(fresh).sort(), [".gitignore", ".server.log", "d-map.json"]),
      "the folder is made, with d-map.json, and the log and its .gitignore");
    const startLines = readFileSync(join(fresh, ".server.log"), "utf-8").split("\n").filter(Boolean).map(parseLine);
    check(() => assert.deepEqual(startLines.map((l) => `[${l.category}] ${l.op}`),
      ["[server] gitignore", "[server] folder-made", "[server] dmap-made", "[server] start"]), "a fresh map's log: what the server made, then its start");
    const text = readFileSync(join(fresh, "d-map.json"), "utf-8");
    const root = JSON.parse(text);
    check(() => assert.equal(text, render(root)), "the new d-map is in the file format");
    check(() => assert.deepEqual(Object.keys(root.diagram), ["id", "name", "createdAt"]), "the d-map record's fields");
    check(() => assert.deepEqual([root.diagram.id, root.diagram.name], ["d-map", "Overview"]), "an empty Overview");
    check(() => assert.deepEqual([root.waypoints, root.appearances, root.edges, root.tours], [[], [], [], []]), "with nothing on it");
    const at2 = (p, options) => fetch(`http://127.0.0.1:${port2}${p}`, options);
    const list2 = await (await at2("/declare/api/diagrams")).json();
    check(() => assert.deepEqual(list2, { ok: true, map: "newmap", diagrams: ["d-map"] }), "it lists d-map");
    const w = await (await fetch(`http://127.0.0.1:${port2}/declare/api/add-waypoint`, { method: "POST",
      body: JSON.stringify({ id: "w-1797000000000-first1", label: "First", type: "Product", position: { x: 0, y: 0 }, diagramId: "d-map" }) })).json();
    check(() => assert.equal(w.ok, true), "a waypoint added to the fresh map");
    const readBack = await (await at2("/maps/newmap/d-map.json")).json();
    check(() => assert.deepEqual(readBack.waypoints.map((x) => x.label), ["First"]), "read back through the server from the folder written");
    await checkAsync(async () => assert.equal((await (await at2("/declare/api/ping")).json()).map, "newmap"), "ping names it");
    // A folder with no .gitignore gets one ignoring the journal, the log and the history.
    check(() => assert.equal(readFileSync(join(fresh, ".gitignore"), "utf-8"), ".journal.jsonl\n.server.log*\n.history.db*\n"), "a new .gitignore names all three");
    const freshLog = readFileSync(join(fresh, ".server.log"), "utf-8").split("\n").filter(Boolean).map(parseLine);
    check(() => assert.deepEqual(freshLog.filter((l) => l.category === "write").map((l) => [l.op, l.fields.files]), [["add-waypoint", "d-map.json"]]),
      "the fresh map's log has its write");

    // The review reads a nested map and its own Git history without changing the journal.
    const review = async () => (await at2("/declare/api/commit-review")).json();
    const outside = await review();
    check(() => assert.match(outside.warning, /Git/), "review identifies an unavailable Git comparison");
    check(() => assert.match(outside.summary, /^• added: First \(Overview\)$/m), "outside Git the journal gives recent activity");
    const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.org",
      "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: spare });
    git("init", "-q");
    const file = join(fresh, "d-map.json");
    const previous = join(fresh, "d-old.json");
    writeFileSync(previous, render({ ...root, diagram: { ...root.diagram, id: "d-old", name: "Old" } }));
    git("add", "--", file, previous);
    git("commit", "-qm", "Map before editing");
    const clean = await review();
    check(() => assert.ok(clean.ok && clean.clean && clean.journaled), "stale journal entries do not imply pending changes");
    const move = x => at2("/declare/api/move", { method: "POST", body: JSON.stringify({
      diagramId: "d-map", waypointId: readBack.waypoints[0].id, x, y: 0 }) });
    await move(10);
    await move(20);
    const moved = await review();
    check(() => assert.match(moved.summary, /^• moved: First$/m), "review names the moved waypoint, as moved");
    check(() => assert.equal(moved.summary.match(/First/g).length, 1), "two moves count once");
    await move(0);
    await checkAsync(async () => assert.equal((await review()).clean, true), "a move undone leaves no change");
    // The review says what changed, field by field (Dec 14): a type as before → after, a
    // description as edited with its size, a link's label and symbols, a tour's stops by name.
    const post = (route, body) => at2(`/declare/api/${route}`, { method: "POST", body: JSON.stringify(body) });
    const first = readBack.waypoints[0].id;
    await post("set-type", { waypointId: first, type: "Goal" });
    await post("describe", { waypointId: first, description: "Four words, no more." });
    await post("retitle", { waypointId: first, label: "First, retitled" });
    await post("add-waypoint", { id: "w-1797000000000-third1", label: "Third", type: "Risk", position: { x: 300, y: 0 }, diagramId: "d-map" });
    await post("add-link", { id: "e-1797000000000-link01", source: first, target: "w-1797000000000-third1", sourceHandle: "right", targetHandle: "left" });
    await post("set-link", { edgeId: "e-1797000000000-link01", label: "feeds", endMarker: "diamond", lineStyle: "dashed" });
    await post("add-tour", { id: "t-1797000000000-tour01", name: "A look", diagramId: "d-map" });
    await post("set-tour", { tourId: "t-1797000000000-tour01", stops: [{ waypointId: first }, { waypointId: "w-1797000000000-third1" }] });
    await post("set-crossed-out", { waypointId: first, crossedOut: true });
    await post("set-show-description", { waypointId: first, showDescription: true });
    const detailed = (await review()).summary;
    for (const [what, re] of [
      ["a retype as before → after", /^• retyped: First, retitled \(Product → Goal\)$/m],
      ["a description as edited, with its size", /^• described: First, retitled \(0 → 4 words\)$/m],
      ["a retitle as the old title", /^• retitled: First, retitled \(was “First”\)$/m],
      ["an X as crossed out", /^• crossed out: First, retitled$/m],
      ["a description put on its box", /^• description shown on the box: First, retitled$/m],
      ["an added waypoint with its type", /^• added: Third \(Risk\)$/m],
      ["an added link by its ends", /^• added: link First, retitled → Third$/m],
      ["an added tour with its stops", /^• added: tour A look \(2 stops\)$/m],
    ]) check(() => assert.match(detailed, re, detailed), "review says " + what);
    git("add", "--", file);
    git("commit", "-qm", "Map with a link and a tour");
    await post("set-crossed-out", { waypointId: first, crossedOut: false });
    await post("set-link", { edgeId: "e-1797000000000-link01", label: "drives", endMarker: "arrow", lineStyle: "solid" });
    await post("set-tour", { tourId: "t-1797000000000-tour01", stops: [{ waypointId: first }] });
    const relinked = (await review()).summary;
    const says = (text, ...lines) => { for (const line of lines) check(() => assert.ok(text.split("\n").includes("• " + line), `${line}\n—\n${text}`), "review says " + line); };
    says(relinked, "relabelled: link First, retitled → Third (“feeds” → “drives”)", "changed the end symbol: link First, retitled → Third (Diamond → Arrow)",
      "changed the line: link First, retitled → Third (Dashed → Solid)", "removed the X: First, retitled", "changed the stops: tour A look (2 → 1: − “Third”)");
    check(() => assert.equal(relinked.split("\n").length, 6, relinked), "a line for each change, under the diagram's name");
    check(() => assert.ok(!relinked.includes("—"), relinked), "the verb first, never after a dash");
    await post("add-waypoint", { id: "w-1797000000000-fourth", label: "Fourth", type: "Risk", position: { x: 600, y: 0 }, diagramId: "d-map" });
    await post("set-link", { edgeId: "e-1797000000000-link01", target: "w-1797000000000-fourth", targetHandle: "top" });
    const moved2 = (await review()).summary;
    says(moved2, "moved the end: link First, retitled → Fourth (“Third” → “Fourth”)", "re-attached: link First, retitled → Fourth");
    // The other kinds, each from a map just committed.
    const look = "t-1797000000000-tour01", rope = "e-1797000000000-link01", third = "w-1797000000000-third1";
    const settle = () => { git("add", "--", join(fresh, "*.json")); git("commit", "-qm", "So far"); };
    await post("set-tour", { tourId: look, stops: [{ waypointId: first }, { waypointId: third }] });
    settle();
    await post("set-link", { edgeId: rope, label: "", startMarker: "circle", handlesDiagramId: "d-map" });
    await post("set-tour", { tourId: look, name: "Another look", stops: [{ waypointId: third }, { waypointId: first }] });
    await post("set-door", { waypointId: third, opensDiagramId: "d-old" });
    says((await review()).summary, "removed the label: link First, retitled → Fourth (was “drives”)", "changed the start symbol: link First, retitled → Fourth (None → Circle)",
      "attached by hand: link First, retitled → Fourth", "renamed: tour Another look (was “A look”)", "reordered the stops: tour Another look", "set a door: Third (opens “Old”)");
    settle();
    await post("set-link", { edgeId: rope, label: "leads to" });
    await post("move", { diagramId: "d-map", waypointId: first, x: 5, y: 5 });
    await post("set-link", { edgeId: rope, handlesDiagramId: null });
    await post("set-door", { waypointId: third, opensDiagramId: null });
    await post("delete-tour", { tourId: look });
    await post("add-appearance", { waypointId: third, diagramId: "d-old", position: { x: 0, y: 0 } });
    await post("rename-diagram", { diagramId: "d-old", name: "Older" });
    await post("set-opening", { diagramId: "d-old" });
    const rest = (await review()).summary;
    says(rest, "labelled: link First, retitled → Fourth (“leads to”)", "freed: link First, retitled → Fourth (no longer attached by hand)", "moved: First, retitled",
      "removed the door: Third (opened “Older”)", "removed: tour Another look", "added: appearance Third", "set the opening diagram: Older");
    check(() => assert.ok(rest.split("\n").includes("renamed: diagram Older (was “Old”)"), rest), "review says a diagram renamed");
    git("reset", "-q", "--hard", "HEAD~2");
    git("checkout", "-q", "--", file);
    git("reset", "-q", "--hard", "HEAD~1");
    await checkAsync(async () => assert.equal((await review()).clean, true), "back to the map before editing");
    rmSync(previous);
    const revised = structuredClone(readBack);
    revised.waypoints.push({ ...revised.waypoints[0], id: "w-second", label: "Second" });
    revised.edges.push({ id: "e-test", source: revised.waypoints[0].id, target: "w-second" });
    revised.tours.push({ id: "t-test", name: "Walkthrough", stops: [] });
    writeFileSync(file, render(revised));
    git("add", "--", file);
    writeFileSync(join(fresh, "d-new.json"), render({ ...root, diagram: { ...root.diagram, id: "d-new", name: "New" } }));
    const jf = join(fresh, ".journal.jsonl");
    const logBeforeReview = readFileSync(jf, "utf8");
    const summary = await review();
    check(() => assert.ok(!summary.clean && summary.journaled && !summary.warning), "review sees external changes with a journal");
    for (const name of ["Overview", "removed: diagram Old", "added: diagram New", "First → Second", "Walkthrough"]) {
      check(() => assert.ok(summary.summary.includes(name), summary.summary), "review includes " + name);
    }
    check(() => assert.equal(readFileSync(jf, "utf8"), logBeforeReview), "review preserves the journal");
    rmSync(jf);
    const noJournal = await review();
    check(() => assert.ok(!noJournal.journaled && noJournal.summary.includes("Walkthrough")), "Git comparison works without a journal");
    writeFileSync(jf, "{");
    await checkAsync(async () => assert.match((await review()).warning, /journal/), "review flags an unreadable journal");

    // ── Commit: this map's files and nothing else, exactly as reviewed. On the state left above: a
    //    diagram changed, one new, one deleted, and the folder's .gitignore not yet in git.
    const hooks = join(spare, ".git", "test-hooks");
    mkdirSync(hooks);
    for (const [k, v] of [["user.name", "Test"], ["user.email", "test@example.org"], ["commit.gpgSign", "false"], ["core.hooksPath", hooks]]) git("config", k, v);
    writeFileSync(join(spare, "code.txt"), "staged by someone else\n");
    writeFileSync(join(spare, "loose.txt"), "not staged\n");
    git("add", "--", join(spare, "code.txt"));
    const branch = String(git("symbolic-ref", "--short", "HEAD")).trim();
    const head = () => String(git("rev-parse", "HEAD")).trim();
    const status = () => String(git("status", "--porcelain", "--untracked-files=all"));
    const commit = async (digest) => { const r = await post("commit", { digest }); return { status: r.status, ...(await r.json()) }; };
    let ready = await review();
    check(() => assert.ok(ready.branch === branch && /^[0-9a-f]{64}$/.test(ready.digest) && spare.endsWith(ready.repo)), "review says where a commit goes, with a digest");
    const headWas = head(), statusWas = status();
    for (const [digest, want, stale] of [[undefined, 400, undefined], ["nope", 409, true]]) {
      const r = await commit(digest);
      check(() => assert.deepEqual([r.ok, r.status, r.stale], [false, want, stale]), `commit refused: digest ${digest}`);
    }
    writeFileSync(join(fresh, "d-new.json"), render({ ...root, diagram: { ...root.diagram, id: "d-new", name: "Newer" } }));
    let refused = await commit(ready.digest);
    check(() => assert.ok(refused.status === 409 && refused.stale), "a map changed since the review isn't committed");
    ready = await review();
    writeFileSync(join(hooks, "pre-commit"), "#!/bin/sh\necho no tabs allowed >&2\nexit 1\n", { mode: 0o755 });
    refused = await commit(ready.digest);
    check(() => assert.ok(refused.status === 409 && !refused.stale && refused.error.includes("no tabs allowed"), JSON.stringify(refused)), "a hook's refusal comes back in its own words");
    check(() => assert.deepEqual([head(), status()], [headWas, statusWas]), "refusals commit nothing and leave the index as it was");
    check(() => assert.equal(readFileSync(jf, "utf8"), "{"), "and the journal");
    rmSync(join(hooks, "pre-commit"));
    const made = await commit(ready.digest);
    check(() => assert.ok(made.ok && made.branch === branch && head().startsWith(made.sha) && head() !== headWas, JSON.stringify(made)), "committed");
    check(() => assert.ok(Number.isFinite(made.before) && made.changed >= made.before), "commit answers before and changed");
    check(() => assert.deepEqual(String(git("show", "--no-renames", "--name-status", "--format=", "HEAD")).trim().split("\n").sort(),
      ["A\tnested/newmap/.gitignore", "A\tnested/newmap/d-new.json", "D\tnested/newmap/d-old.json", "M\tnested/newmap/d-map.json"]), "changed, new and deleted diagrams in one commit, and nothing else");
    check(() => assert.match(status(), /^A  code\.txt$/m), "another staged file is still staged");
    check(() => assert.match(status(), /^\?\? loose\.txt$/m), "an untracked file is still untracked");
    const message = () => String(git("log", "-1", "--format=%B"));
    check(() => assert.match(message(), /^Map: 3 diagrams \(\d+ changes\)\n\n/, message()), "the subject counts the diagrams and changes");
    check(() => assert.ok(message().includes("added: diagram Newer") && message().includes("removed: diagram Old")), "the body is the review's list");
    check(() => assert.equal(readFileSync(jf, "utf8"), ""), "the journal is emptied after a commit");
    check(() => assert.ok(readFileSync(join(fresh, ".server.log"), "utf-8").split("\n").some((l) => l.includes("[write] op=commit") && l.includes("sha=" + made.sha))), "and logged");
    await checkAsync(async () => assert.equal((await (await at2("/declare/api/ping")).json()).dirty, false), "the ping says clean");
    refused = await commit(ready.digest);
    check(() => assert.ok(refused.status === 409 && /no map changes/.test(refused.error)), "nothing to commit is refused");
    // One diagram is named, and a title can't close an issue.
    await post("retitle", { waypointId: first, label: "fixes #4" });
    ready = await review();
    await commit(ready.digest);
    check(() => assert.match(message(), /^Map: Overview \(1 change\)\n\n[^]*retitled: fixes issue #4 \(was /, message()), "one diagram named; a closing keyword defused");
    // No branch checked out: listed, with a warning and no digest, and not committed.
    git("checkout", "-q", "--detach");
    await post("retitle", { waypointId: first, label: "On no branch" });
    const adrift = await review();
    check(() => assert.ok(!adrift.clean && !adrift.digest && /No branch/.test(adrift.warning)), "review warns when no branch is checked out");
    const at = head();
    refused = await commit("x");
    check(() => assert.ok(refused.status === 409 && /No branch/.test(refused.error) && head() === at), "and commit refuses");
  } finally {
    second.kill();
  }
  // A second start leaves an existing d-map alone.
  const before2 = readFileSync(join(fresh, "d-map.json"), "utf-8");
  const port3 = await freePort();
  const third = spawn(process.execPath, [join(repo, "server.mjs"), "--map", fresh, "--port", String(port3)], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok) => third.stdout.once("data", ok));
  third.kill();
  check(() => assert.equal(readFileSync(join(fresh, "d-map.json"), "utf-8"), before2), "an existing d-map is left as it is");

  // ── the history: every edit undone and redone.
  {
    const home = mkdtempSync(join(tmpdir(), "ct-undo-")), map = join(home, "maps", "undone"), db = join(map, ".history.db");
    const running = new Set();
    const start = async (...nodeArgs) => {
      const p = await freePort();
      const child = spawn(process.execPath, [...nodeArgs, join(repo, "server.mjs"), "--map", map, "--port", String(p)], { stdio: ["ignore", "pipe", "pipe"] });
      const s = { child, err: "", at: (path) => fetch(`http://127.0.0.1:${p}${path}`) };
      running.add(child);
      child.stderr.on("data", (d) => { s.err += d; });
      await new Promise((ok) => child.stdout.once("data", ok));
      s.post = async (route, body = {}) => { const r = await fetch(`http://127.0.0.1:${p}/declare/api/${route}`, { method: "POST", body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
      s.history = async () => (await s.at("/declare/api/history")).json();
      s.steps = async () => (await s.history()).steps;
      s.stop = () => new Promise((ok) => { running.delete(child); child.once("exit", ok); child.kill(); });
      return s;
    };
    const now = () => Object.fromEntries(readdirSync(map).filter((n) => n.endsWith(".json")).sort().map((n) => [n, readFileSync(join(map, n), "utf-8")]));
    const put = (name, change) => { const f = JSON.parse(readFileSync(join(map, name), "utf-8")); change(f); writeFileSync(join(map, name), render(f)); };
    const same = (want, what) => check(() => assert.deepEqual(now(), want, what), what);
    const ok = async (promise, what) => { const r = await promise; check(() => assert.equal(r.ok, true, `${what}: ${JSON.stringify(r)}`), what); return r; };
    const refused = async (promise, re, what) => { const r = await promise; check(() => assert.ok(r.status === 409 && re.test(r.error), `${what}: ${JSON.stringify(r)}`), what); };
    cpSync(join(repo, "maps", "fixture"), map, { recursive: true, filter: (p) => !p.endsWith(".journal.jsonl") });
    try {
      let s = await start();
      const pristine = now();
      check(() => assert.ok(!existsSync(db)), "no history until there is an edit");
      await checkAsync(async () => assert.deepEqual(await s.history(), { ok: true, available: true, steps: [] }), "an empty history");
      check(() => assert.ok(!existsSync(db)), "and asking makes none");
      await refused(s.post("undo"), /nothing to undo/, "nothing to undo");
      await refused(s.post("redo"), /nothing to redo/, "nothing to redo");

      // Every route server.mjs has, so one added later has to be tried here too.
      const source = readFileSync(join(repo, "server.mjs"), "utf-8");
      const listed = source.slice(source.indexOf("const ROUTES = {") + 16);
      const routes = listed.slice(0, listed.indexOf("\n};")).split(",").map((r) => r.split(":")[0].replace(/['\s]/g, "")).filter(Boolean);
      check(() => assert.ok(routes.includes("move") && routes.includes("set-link") && routes.length >= 20, `${routes}`), "the routes read from server.mjs");
      const at = { x: 5, y: 6 }, sides = { sourceHandle: "right", targetHandle: "left" };
      const [one, two] = [a.id, b.id], three = all["d-map.json"].waypoints.find((w) => w.id !== one && w.id !== two && w.id !== plain.id).id, N = (k) => `1797000000000-hist0${k}`;
      const edits = [
        ["move", { diagramId: "d-map", waypointId: one, ...at }],
        ["move", { diagramId: visit.diagramId, waypointId: visit.waypointId, ...at }],
        ["move-many", { diagramId: "d-map", moves: [{ waypointId: one, x: 1, y: 1 }, { waypointId: two, x: 2, y: 2 }] }],
        ["retitle", { waypointId: one, label: "Retitled" }],
        ["describe", { waypointId: one, description: "Other words" }],
        ["set-type", { waypointId: one, type: "Risk" }],
        ["set-crossed-out", { waypointId: one, crossedOut: true }],
        ["set-crossed-out", { waypointId: one, crossedOut: false }],
        ["set-show-description", { waypointId: one, showDescription: true }],
        ["set-show-description", { waypointId: one, showDescription: false }],
        ["set-door", { waypointId: plain.id, opensDiagramId: "d-screencast" }],
        ["set-door", { waypointId: visit.waypointId, opensDiagramId: visit.diagramId }],       // its appearance goes
        ["add-waypoint", { id: `w-${N(1)}`, label: "New", type: "Feature", position: at, diagramId: "d-podcast" }],
        ["replace-waypoint", { waypointId: two, id: `w-${N(2)}`, edgeId: `e-${N(2)}`, label: "Next", position: at, ...sides }],
        ["add-link", { id: `e-${N(3)}`, source: one, target: two, ...sides }],
        ["set-link", { edgeId: `e-${N(3)}`, label: "leads to", lineStyle: "dotted" }],
        ["set-link", { edgeId: `e-${N(3)}`, source: `w-${N(1)}`, target: two }],                 // to another file, where a server can
        ["delete-link", { edgeId: edge.id }],
        ["add-appearance", { waypointId: `w-${N(1)}`, diagramId: "d-map", position: at }],
        ["remove-appearance", { waypointId: `w-${N(1)}`, diagramId: "d-map" }],
        ["add-diagram", { diagram: { id: `d-${N(4)}`, name: "Made" }, door: { id: `w-${N(4)}`, label: "Made", type: "Tour", position: at, diagramId: "d-map" } }],
        ["rename-diagram", { diagramId: `d-${N(4)}`, name: "Renamed" }],
        ["add-waypoint", { id: `w-${N(5)}`, label: "Inside", type: "Feature", position: at, diagramId: `d-${N(4)}` }],
        ["set-opening", { diagramId: "d-podcast" }],
        ["set-opening", { diagramId: `d-${N(4)}` }],
        ["set-opening", { diagramId: "d-podcast" }],
        ["add-tour", { id: `t-${N(6)}`, name: "A walk", diagramId: "d-map" }],
        ["set-tour", { tourId: `t-${N(6)}`, stops: [{ waypointId: one }, { waypointId: `w-${N(5)}` }, { waypointId: two }] }],
        ["delete-diagram", { diagramId: `d-${N(4)}` }],
        ["delete-tour", { tourId: `t-${N(6)}` }],
        ["delete-waypoints", { waypointIds: [one, two] }],
        ["delete-waypoint", { waypointId: victim.id }],
        ["delete-diagram", { diagramId: "d-map" }],
      ].filter(([route]) => routes.includes(route));
      check(() => assert.deepEqual(routes.filter((r) => !edits.some(([e]) => e === r)), []), "every route is tried");
      const snaps = [pristine], did = [];
      for (const [route, body] of edits) {
        const r = await s.post(route, body);
        if (route === "delete-waypoint" && r.status === 404) continue;    // the one before took it
        check(() => assert.ok(r.ok && !("undoable" in r), `${route}: ${JSON.stringify(r)}`), `${route} made`);
        if (JSON.stringify(now()) === JSON.stringify(snaps.at(-1))) continue;
        snaps.push(now());
        did.push(route);
      }
      let list = await s.steps();
      check(() => assert.equal(list.length, did.length), "one step for each edit");
      check(() => assert.ok(list.every((x) => !x.undone && x.label && x.place && !Number.isNaN(Date.parse(x.at)) && x.touched)), "each with its words, place, time and what it touched");
      check(() => assert.equal(list.at(-1).label, `Moved “${a.label.slice(0, 59)}…”`), "a step says what it was, a long title cut");
      check(() => assert.ok(!list.some((x) => /undefined|null|NaN/.test(JSON.stringify([x.label, x.place, x.touched])))), "no step names nothing");
      for (let i = did.length - 1; i >= 0; i--) {
        const r = await ok(s.post("undo"), `undo ${did[i]}`);
        same(snaps[i], `undo ${did[i]}: byte for byte`);
        check(() => assert.deepEqual(r.steps, [{ id: list[did.length - 1 - i].id, label: list[did.length - 1 - i].label }]), "and says which");
        check(() => assert.ok(r.diagramId === null || `${r.diagramId}.json` in now(), r.diagramId), "and a diagram that is there");
      }
      await refused(s.post("undo"), /nothing to undo/, "the end of it");
      for (let i = 1; i <= did.length; i++) {
        await ok(s.post("redo"), `redo ${did[i - 1]}`);
        same(snaps[i], `redo ${did[i - 1]}: byte for byte`);
      }
      const lastLine = JSON.parse(readFileSync(join(map, ".journal.jsonl"), "utf-8").trim().split("\n").at(-1));
      check(() => assert.deepEqual([lastLine.what, lastLine.edit, Object.keys(lastLine).slice(0, 4)], ["redid", "deleted a diagram", ["at", "diagram", "what", "edit"]]), "the journal says redid, and what");

      // Back, or forward, to any step, in one go.
      const mid = list[4], oldest = list.at(-1);
      await ok(s.post("undo", { id: mid.id, count: 5 }), "undo back to a step");
      same(snaps[did.length - 5], "five undone at once");
      await refused(s.post("undo", { id: oldest.id, count: 3 }), /has changed/, "a list that is out of date does nothing");
      await refused(s.post("undo", { id: mid.id }), /has changed/, "nor one already undone");
      same(snaps[did.length - 5], "and changes nothing");
      await ok(s.post("undo", { id: oldest.id }), "all the way back");
      same(pristine, "every file as it began");
      await ok(s.post("redo", { id: list[0].id, count: did.length }), "all the way forward");
      same(snaps.at(-1), "every file as it ended");
      await ok(s.post("undo", { id: oldest.id }), "and back");

      // A new edit discards the undone ones; one that changes nothing doesn't.
      await ok(s.post("retitle", { waypointId: one, label: a.label }), "the same title again");
      await checkAsync(async () => assert.equal((await s.steps()).filter((x) => x.undone).length, did.length), "no change, no step");
      await ok(s.post("retitle", { waypointId: one, label: "First" }), "a new edit");
      await checkAsync(async () => assert.deepEqual((await s.steps()).map((x) => [x.label, x.undone]), [["Retitled “First”", false]]), "the undone ones are gone");
      check(() => assert.ok(!list.some((x) => x.label === "Retitled “First”")), "and it is new");
      await refused(s.post("redo"), /nothing to redo/, "nothing left to redo");

      // Changed by hand since: refused by name, and nothing changes; another record may have.
      await ok(s.post("retitle", { waypointId: two, label: "Second" }), "a second edit");
      put("d-map.json", (f) => { f.waypoints.find((w) => w.id === one).description = "By hand"; });
      put("d-map.json", (f) => { f.waypoints.find((w) => w.id === three).label = "By hand too"; });
      const byHand = now();
      const held = await s.steps();
      await refused(s.post("undo", { id: held[1].id, count: 2 }), /“First” has changed since.*Nothing was changed/, "a changed record is refused by name, part way through");
      same(byHand, "and nothing changes, the steps before it neither");
      await checkAsync(async () => assert.deepEqual(await s.steps(), held), "nor the history");
      await ok(s.post("undo"), "the newest alone, its file changed elsewhere");
      check(() => assert.deepEqual(JSON.parse(now()["d-map.json"]).waypoints.find((w) => w.id === two), b), "goes back");
      check(() => assert.ok(now()["d-map.json"].includes("By hand too")), "and the hand edit beside it stays");
      await refused(s.post("undo"), /“First” has changed since/, "the changed one is refused");
      put("d-map.json", (f) => { f.waypoints = f.waypoints.filter((w) => w.id !== one); });
      await refused(s.post("undo"), /“First” has been deleted since/, "a deleted one too");
      for (const [n, t] of Object.entries(pristine)) writeFileSync(join(map, n), t);
      // The records already as undo would have them (a crash after the files, before the mark): marked.
      await ok(s.post("undo"), "already undone in the files");
      same(pristine, "the files stay");
      await checkAsync(async () => assert.ok((await s.steps()).every((x) => x.undone)), "and the step is marked");
      await ok(s.post("add-diagram", edits.find(([r]) => r === "add-diagram")[1]), "a diagram");
      put(`d-${N(4)}.json`, (f) => { f.waypoints.push({ id: "w-9-hand", label: "Drawn by hand", type: "Goal", position: at, diagramId: `d-${N(4)}`, opensDiagramId: null }); });
      const drawnOn = now();
      await refused(s.post("undo"), /“Drawn by hand”/, "a new diagram with something added by hand isn't taken away");
      same(drawnOn, "and stays");
      put(`d-${N(4)}.json`, (f) => { f.waypoints = []; });
      await ok(s.post("undo"), "without it, it is");
      same(pristine, "byte for byte");

      // A file in another order and layout, with a field the server doesn't know.
      const odd = JSON.parse(pristine["d-podcast.json"]);
      odd.waypoints.reverse();
      odd.waypoints[0].notes = { "2": "b", "1": "a" };
      writeFileSync(join(map, "d-podcast.json"), JSON.stringify(odd, null, 2));
      const oddly = now(), oddOne = odd.waypoints[1].id;
      await ok(s.post("retitle", { waypointId: oddOne, label: "Odd" }), "an edit of a file laid out by hand");
      const tidied = now();
      await ok(s.post("delete-waypoint", { waypointId: oddOne }), "and another, of a list out of order");
      await ok(s.post("retitle", { waypointId: one, label: "Elsewhere" }), "and one of another file");
      await ok(s.post("undo"), "undo"); await ok(s.post("undo"), "undo");
      same(tidied, "the record back in its place, out of order");
      await ok(s.post("undo"), "undo");
      same(oddly, "and the file as it was laid out");
      writeFileSync(join(map, "d-podcast.json"), pristine["d-podcast.json"]);

      // A write that fails part way: no file half edited, no step.
      const stepsWere = await s.steps();
      const both = { waypointId: visit.waypointId, opensDiagramId: visit.diagramId };
      const files2 = [homeName(visit.waypointId), shownFile].sort();
      const block = join(map, `${files2[1]}.${s.child.pid}.tmp`);
      mkdirSync(block);
      const broken = await s.post("set-door", both);
      check(() => assert.equal(broken.status, 500), "a file that can't be written fails the edit");
      same(pristine, "in every file it touches");
      await checkAsync(async () => assert.deepEqual(await s.steps(), stepsWere), "and it is no step");
      rmSync(block, { recursive: true });
      await ok(s.post("set-door", both), "an edit of two files");
      const doored = now();
      mkdirSync(block);
      check(() => assert.notDeepEqual(doored, pristine), "both changed");
      const brokenUndo = await s.post("undo");
      check(() => assert.equal(brokenUndo.status, 500), "so too an undo");
      same(doored, "which leaves both files");
      rmSync(block, { recursive: true });
      await ok(s.post("undo"), "and can be tried again");
      same(pristine, "undone");

      // Two servers on one map, and a restart: one history.
      await ok(s.post("retitle", { waypointId: one, label: "Kept" }), "an edit");
      const t = await start();
      const kept = await s.steps();
      await checkAsync(async () => assert.deepEqual(await t.steps(), kept), "a second server shows the same history");
      await ok(t.post("retitle", { waypointId: two, label: "From the other" }), "an edit through it");
      await checkAsync(async () => assert.equal((await s.steps())[0].label, "Retitled “From the other”"), "shows in the first");
      await Promise.all([s.post("retitle", { waypointId: one, label: "At once" }), t.post("retitle", { waypointId: three, label: "Also" })]);
      await checkAsync(async () => assert.equal((await s.steps()).length, kept.length + 3), "edits made at once are both kept");
      await t.stop();
      await s.stop();
      s = await start();
      await ok(s.post("undo", { id: kept[0].id, count: 4 }), "undone after a restart");
      same(pristine, "byte for byte");

      // Git: ignored, not reviewed, not committed; the history outlives the commit. Nor served.
      const git = (...args) => String(execFileSync("git", args, { cwd: home }));
      git("init", "-q");
      for (const [k, v] of [["user.name", "Test"], ["user.email", "test@example.org"], ["commit.gpgSign", "false"], ["core.hooksPath", "/dev/null"]]) git("config", k, v);
      git("add", "."); git("commit", "-qm", "The map");
      check(() => assert.ok(existsSync(db) && !/history/.test(git("ls-files"))), "git add . leaves the history out");
      writeFileSync(`${db}-journal`, "");
      await ok(s.post("retitle", { waypointId: one, label: "Committed" }), "an edit");
      const ready = await (await s.at("/declare/api/commit-review")).json();
      check(() => assert.ok(!/history/i.test(JSON.stringify(ready)) && ready.summary.includes("Committed"), ready.summary), "the review doesn't list it");
      await ok(s.post("commit", { digest: ready.digest }), "committed");
      check(() => assert.equal(git("show", "--name-only", "--format=", "HEAD").trim(), "maps/undone/d-map.json"), "the commit is the map's file alone");
      check(() => assert.equal(git("status", "--porcelain", "--untracked-files=all"), ""), "and git sees nothing else");
      await ok(s.post("undo"), "undone after the commit");
      same(pristine, "byte for byte");
      await checkAsync(async () => assert.equal((await (await s.at("/declare/api/ping")).json()).dirty, true), "which is a change to commit");
      const changedAt = async () => (await (await s.at("/declare/api/ping")).json()).changed;
      const still = await changedAt(), soon = new Date(Date.now() + 9000);
      utimesSync(db, soon, soon);
      writeFileSync(`${db}-journal`, "");
      for (const name of [".history.db", ".history.db-journal", ".HISTORY.DB", "%2ehistory.db", "x/../.history.db", ".hi%C5%BFtory.db"]) {
        const status = (await s.at(`/maps/undone/${name}`)).status;
        check(() => assert.ok(status === 403 || (status === 404 && /HIS|BF/.test(name)), `${name}: ${status}`), `${name} isn't served`);
      }
      rmSync(`${db}-journal`);
      await checkAsync(async () => assert.equal(await changedAt(), still), "a history write isn't a change to the map");
      const listing = await (await s.at("/declare/api/diagrams")).json();
      check(() => assert.ok(!listing.diagrams.some((d) => /history/.test(d))), "nor a diagram");

      // A history that can't be read: edits are saved, and say so; with the file gone, it starts again.
      writeFileSync(db, "not a database, and longer than a header would be ".repeat(40));
      const unkept = await ok(s.post("retitle", { waypointId: one, label: "Saved anyway" }), "an edit with a broken history");
      check(() => assert.equal(unkept.undoable, false), "says it can't be undone");
      check(() => assert.ok(now()["d-map.json"].includes("Saved anyway")), "and is saved");
      check(() => assert.match(s.err, /edits are saved, but can't be undone: .+/), "the server says why");
      check(() => assert.match(readFileSync(join(map, ".server.log"), "utf-8"), /\[server\] op=history-failed why=/), "in its log too");
      await refused(s.post("undo"), /history isn't available/, "undo is refused");
      await checkAsync(async () => { const h = await s.history(); assert.ok(h.available === false && h.why && h.steps.length === 0); }, "the list says why");
      rmSync(db);
      await ok(s.post("retitle", { waypointId: one, label: a.label }), "the file deleted, editing goes on");
      await checkAsync(async () => assert.equal((await s.steps()).length, 1), "with a new history");

      // The last 500.
      for (let i = 0; i < 505; i++) await s.post("move", { diagramId: "d-map", waypointId: one, x: i, y: 0 });
      list = await s.steps();
      check(() => assert.equal(list.length, 500), "the last 500 are kept");
      await ok(s.post("undo", { id: list.at(-1).id, count: 500 }), "all 500 undone at once");
      check(() => assert.equal(JSON.parse(now()["d-map.json"]).waypoints.find((w) => w.id === one).position.x, 4), "back to before the oldest kept");
      check(() => assert.equal(s.err.trim().split("\n").length, 1, s.err), "nothing else on the console");
      await s.stop();

      // A Node without node:sqlite: editing as it was, no undo.
      s = await start("--no-experimental-sqlite");
      const bare = await ok(s.post("retitle", { waypointId: one, label: "No SQLite" }), "an edit without node:sqlite");
      check(() => assert.equal(bare.undoable, false), "says it can't be undone");
      await checkAsync(async () => assert.match((await s.history()).why, /no node:sqlite/), "the list says why");
      await refused(s.post("undo"), /no node:sqlite/, "undo is refused");
      await s.stop();
    } finally {
      for (const child of running) child.kill();
      rmSync(home, { recursive: true, force: true });
    }
  }

  // The engine. A scratch folder stands in for the Declare checkout.
  const checkout = mkdtempSync(join(tmpdir(), "ct-engine-"));
  mkdirSync(join(checkout, "bundles"));
  mkdirSync(join(checkout, "library"));
  mkdirSync(join(checkout, "tools"));
  writeFileSync(join(checkout, "bundles", "declare-boot.js"), "export default async () => {};\n");
  writeFileSync(join(checkout, "bundles", ".hidden.js"), "hidden\n");
  writeFileSync(join(checkout, "library", "card.declare"), "class Card [ ]\n");
  writeFileSync(join(checkout, "tools", "secret.mjs"), "not served\n");
  writeFileSync(join(checkout, "service-worker.js"), "the checkout's own worker\n");
  const withEngine = async (args, home) => {
    const p = await freePort();
    const child = spawn(process.execPath, [join(repo, "server.mjs"), "--map", fresh, "--port", String(p), ...args],
      { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DECLARE_HOME: home } });
    let out = "";
    await new Promise((ok) => child.stdout.on("data", (d) => { out += d; if (/Declare engine: /.test(out)) ok(); }));
    const at = (path) => fetch(`http://127.0.0.1:${p}${path}`);
    return { child, out, at, text: async (path) => (await at(path)).text(), status: async (path) => (await at(path)).status };
  };
  const local = await withEngine([], checkout);
  try {
    check(() => assert.match(local.out, new RegExp("Declare engine: " + checkout.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))), "the start line names the local checkout");
    await checkAsync(async () => {
      const page = await local.text("/declare/");
      assert.match(page, /import\("\/declare-engine\/bundles\/declare-boot\.js"\)/);
      assert.doesNotMatch(page, /https:\/\/[^"]+declare-boot\.js/);
    }, "the page names the local engine");
    check(() => assert.match(readFileSync(join(repo, "declare", "index.html"), "utf-8"), /https:\/\/[^"]+\/bundles\/declare-boot\.js/), "declare/index.html itself still names the published engine");
    await checkAsync(async () => {
      const r = await local.at("/declare-engine/bundles/declare-boot.js");
      assert.equal(r.status, 200);
      assert.equal(r.headers.get("cache-control"), "no-store");
      assert.equal(await r.text(), "export default async () => {};\n");
    }, "the engine's bundle is served, never cached");
    await checkAsync(async () => assert.equal(await local.text("/declare-engine/library/card.declare"), "class Card [ ]\n"), "the checkout's library is served");
    await checkAsync(async () => assert.equal(await local.status("/declare-engine/tools/secret.mjs"), 403), "a folder not on the list is refused");
    await checkAsync(async () => assert.equal(await local.status("/declare-engine/bundles/.hidden.js"), 403), "a dotfile is refused");
    await checkAsync(async () => assert.equal(await local.status("/declare-engine/bundles/%2e%2e/tools/secret.mjs"), 403), "a path out of a served folder is refused");
    await checkAsync(async () => assert.equal(await local.status("/declare-engine/bundles/missing.js"), 404), "a file that isn't there is not found");
    await checkAsync(async () => {
      const worker = await local.text("/declare-engine/service-worker.js");
      assert.match(worker, /registration\.unregister\(\)/);
      assert.doesNotMatch(worker, /the checkout's own worker/);
    }, "the worker served unregisters itself; it is not the checkout's");
  } finally {
    local.child.kill();
  }
  for (const [args, home, what] of [[[], join(checkout, "nowhere"), "no checkout"], [["--compiled"], checkout, "--compiled"]]) {
    const plain = await withEngine(args, home);
    try {
      check(() => assert.match(plain.out, /Declare engine: (compiled|published)/), `${what}: the start line says compiled or published`);
      await checkAsync(async () => assert.doesNotMatch(await plain.text("/declare/"), /declare-engine/), `${what}: the page does not name the local engine`);
      await checkAsync(async () => assert.equal(await plain.status("/declare-engine/bundles/declare-boot.js"), 403), `${what}: the engine route refuses`);
    } finally {
      plain.child.kill();
    }
  }
  rmSync(checkout, { recursive: true, force: true });

  console.log(`routes: ${checks} checks passed`);
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
  rmSync(spare, { recursive: true, force: true });
}
