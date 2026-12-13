// The write routes of server.mjs, against a scratch copy of maps/studio/ (the real map is never
// touched). Each edit is checked at the byte level: the files stay in map-files.ts's format,
// records stay sorted, a new record lands where it sorts in the right file, and an edit undone
// (retitled back, added then deleted, deleted then restored) leaves every file as it was.
// The journal gets one line per edit, with its own `what`.
//   node ~/cognitive-tours/declare/tests/routes.mjs

import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "ct-routes-"));
cpSync(join(repo, "maps", "studio"), dir, { recursive: true, filter: (p) => !p.endsWith(".journal.jsonl") });

// map-files.ts render(): the format every file must keep.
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

// Every file in the format, every list sorted as map-files.ts sorts it.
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
await new Promise((ok) => server.stdout.once("data", ok));

const post = async (route, body) => {
  const r = await fetch(`http://127.0.0.1:${port}/declare/api/${route}`, { method: "POST", body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};

try {
  const original = texts();
  wellFormed();

  // ── the ping the viewer asks before offering editing.
  const ping = await fetch(`http://127.0.0.1:${port}/declare/api/ping`);
  check(() => assert.equal(ping.status, 200), "ping answers");
  const pong = await ping.json();
  check(() => assert.deepEqual(pong, { ok: true }), "ping says ok");

  // ── the list of every diagram file, for the viewer to load those no door reaches.
  const list = await fetch(`http://127.0.0.1:${port}/declare/api/diagrams`);
  check(() => assert.equal(list.status, 200), "diagrams answers");
  const listed = await list.json();
  const onDisk = readdirSync(dir).filter((n) => n.endsWith(".json")).sort().map((n) => n.slice(0, -5));
  check(() => assert.deepEqual(listed, { ok: true, diagrams: onDisk }), "diagrams lists every file, by id, sorted");
  check(() => assert.ok(listed.diagrams.includes("d-screencast"), "Screencast, which no door opens, is listed"), "a diagram no door opens");
  check(() => assert.ok(!listed.diagrams.some((id) => id.startsWith(".")), "a dotfile is listed"), "no dotfiles");
  const all = parsed();
  const files = Object.values(all);
  const waypoints = files.flatMap((f) => f.waypoints);
  const homeName = (id) => Object.keys(all).find((n) => all[n].waypoints.some((w) => w.id === id));

  // ── retitled, and back: one line changes, then none.
  const w0 = all["d-map.json"].waypoints[1];
  let r = await post("retitle", { waypointId: w0.id, label: "A new title" });
  check(() => assert.equal(r.ok, true), "retitle ok");
  check(() => assert.deepEqual(changed(original), ["d-map.json"]), "retitle touches its home file only");
  const diff = texts()["d-map.json"].split("\n").filter((l, i) => l !== original["d-map.json"].split("\n")[i]);
  check(() => assert.equal(diff.length, 1), "retitle changes one line");
  check(() => assert.equal(JSON.parse(diff[0].replace(/,$/, "")).label, "A new title"), "the line carries the title");
  wellFormed();
  await post("retitle", { waypointId: w0.id, label: w0.label });
  check(() => assert.deepEqual(texts(), original), "retitled back: as it was");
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
  const newType = w0.type === "Operation" ? "Data" : "Operation";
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
  await post("set-type", { waypointId: w0.id, type: w0.type });
  check(() => assert.deepEqual(texts(), original), "retyped back: as it was");
  check(() => assert.equal(journal().at(-1).type, w0.type), "two retypes within a minute are one line, the last type");

  // ── added on a diagram, where it sorts, then deleted.
  const podcast = all["d-podcast.json"];
  const id = "w-1797000000000-abc123";              // sorts between existing ids
  r = await post("add-waypoint", { id, label: "New waypoint", type: "Feature", position: { x: 10, y: 20 }, diagramId: podcast.diagram.id });
  check(() => assert.equal(r.ok, true), "add ok");
  check(() => assert.deepEqual(changed(original), ["d-podcast.json"]), "added to its home diagram's file");
  const added = parsed()["d-podcast.json"].waypoints.find((w) => w.id === id);
  check(() => assert.deepEqual(added, { id, label: "New waypoint", type: "Feature", position: { x: 10, y: 20 }, diagramId: podcast.diagram.id, opensDiagramId: null }), "the record React would make");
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
  r = await post("restore", { removed: r.removed });
  check(() => assert.equal(r.ok, true), "restore ok");
  check(() => assert.deepEqual(texts(), original), "deleted then restored: every file as it was");

  // ── an existing link deleted and restored.
  const edge = all["d-map.json"].edges[0];
  r = await post("delete-link", { edgeId: edge.id });
  await post("restore", { removed: r.removed });
  check(() => assert.deepEqual(texts(), original), "link deleted then restored: as it was");

  // ── refusals change nothing.
  for (const [route, body, status] of [
    ["retitle", { waypointId: "w-nope", label: "x" }, 404],
    ["retitle", { waypointId: w0.id, label: "  " }, 400],
    ["set-type", { waypointId: w0.id, type: "Widget" }, 400],
    ["set-type", { waypointId: w0.id, type: "feature" }, 400],
    ["set-type", { waypointId: w0.id }, 400],
    ["set-type", { waypointId: "w-nope", type: "Feature" }, 404],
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
    ["retitled", "described", "retyped", "added","deleted", "linked", "unlinked", "deleted", "restored", "unlinked", "restored"]), "the journal");
  check(() => assert.ok(j.every((l) => l.ids.length === 2 && typeof l.diagram === "string")), "every line has ids and a diagram");
  console.log(`routes: ${checks} checks passed`);
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
