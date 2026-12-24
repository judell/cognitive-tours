#!/usr/bin/env node
// A small dependency-free server for the Declare viewer: it serves the repo
// root and takes the viewer's writes, one route per kind of edit:
//
//   POST /declare/api/move             { diagramId, waypointId, x, y, ends? }
//   POST /declare/api/move-many        { diagramId, moves: [{ waypointId, x, y }, …], ends? }   (all, or none)
//                                      ends: [{ edgeId, sourceHandle, targetHandle }, …], the points
//                                      the move gives its links; one set by hand there no longer is
//   POST /declare/api/retitle          { waypointId, label }
//   POST /declare/api/describe         { waypointId, description }
//   POST /declare/api/set-type         { waypointId, type }   (type: one of WAYPOINT_TYPES, below)
//   POST /declare/api/set-door         { waypointId, opensDiagramId }   (null or "" clears it; the
//                                      waypoint's appearance on that diagram, if any, goes)
//   POST /declare/api/set-crossed-out  { waypointId, crossedOut }   (true or false: the red X)
//   POST /declare/api/set-show-description { waypointId, showDescription }   (true or false: the description on
//                                      its box, under the title)
//   POST /declare/api/replace-waypoint { waypointId, id, edgeId, label, position: { x, y }, sourceHandle, targetHandle }
//                                      (crosses the waypoint out, adds `id` on its home diagram with its
//                                      type, and links the two, "replaced by"; all three, or none)
//   POST /declare/api/add-waypoint     { id, label, type, position: { x, y }, diagramId }
//   POST /declare/api/delete-waypoint  { waypointId }   → { ok, removed }
//   POST /declare/api/delete-waypoints { waypointIds: [id, …] }   → { ok, removed }   (all, or none; one
//                                      `removed` for them all, and one step to undo)
//   POST /declare/api/add-link         { id, source, target, sourceHandle, targetHandle }
//   POST /declare/api/delete-link      { edgeId }       → { ok, removed }
//   POST /declare/api/set-link         { edgeId, label?, startMarker?, endMarker?, lineStyle?,
//                                        sourceHandle?, targetHandle?, handlesDiagramId?,
//                                        source?, target? }
//                                      (a field left out stays; an empty label, or null, removes it;
//                                      a marker or style null or "" removes it; handlesDiagramId is the
//                                      diagram the sides were set on by hand, null to unpin them;
//                                      source and target move an end to another waypoint, the link
//                                      going to its new starting waypoint's file when that differs,
//                                      its other fields as they were)
//   POST /declare/api/add-appearance   { waypointId, diagramId, position: { x, y } }
//   POST /declare/api/remove-appearance { waypointId, diagramId }   → { ok, removed }   (removed.appearances)
//   POST /declare/api/add-diagram      { diagram: { id, name }, door: { id, label, type, position: { x, y }, diagramId } }
//                                      (the new diagram's file and the door to it on door.diagramId, or neither)
//   POST /declare/api/rename-diagram   { diagramId, name }
//   POST /declare/api/delete-diagram   { diagramId }   → { ok, removed }   (not the opening diagram; clears doors to it)
//   POST /declare/api/set-opening      { diagramId }   (the diagram the map opens on: THE OPENING DIAGRAM, below)
//   POST /declare/api/add-tour         { id, name, diagramId }   (no stops, no description yet)
//   POST /declare/api/set-tour         { tourId, name?, description?, stops?: [{ waypointId }, …] }
//   POST /declare/api/delete-tour      { tourId }       → { ok, removed }   (removed.tours: [the tour])
//   POST /declare/api/undo             { id?, count? }  → { ok, steps: [{ id, label }], diagramId }   (THE HISTORY,
//   POST /declare/api/redo             { id?, count? }     below: the newest edit, or every one back to `id`)
//   GET  /declare/api/history          → { ok: true, available, why?, steps: [{ id, at, label, place, diagramId,
//                                        touched, undone }] }   (newest first; read only)
//   POST /declare/api/log              { category, op, fields } → { ok: true }   (THE LOG, below)
//   GET  /declare/api/ping             → { ok: true, map, changed }   (the viewer offers editing only where
//                                        this answers, and only for the map named `map`)
//   POST /declare/api/commit           { digest }       → { ok, sha, repo, branch }   (THE COMMIT, below)
//   GET  /declare/api/commit-review    → { ok: true, summary, clean, journaled, warning?, subject?, repo?,
//                                        branch?, digest? }   (read only; the last four only where there
//                                        is something to commit and a branch to commit it on)
//   GET  /declare/api/diagrams         → { ok: true, map, diagrams: [id, …] }   (every diagram file in the
//                                        map folder, by id: its name less .json, sorted; the viewer loads
//                                        them all, not only those a door reaches)
//   GET  /maps/<map>/<file>            → a file of the map folder, wherever it is
//   GET  /declare-engine/<path>             → a file of the local Declare checkout (THE ENGINE, below)
//   GET  anything else                 → a file of the repo
//
//   node server.mjs [--map maps/architecture] [--port 8300] [--compiled] [--source]
//
// THE ENGINE the page runs is the local Declare checkout's, when there is one (Jon, Dec 18: this
// repo "should use our best current work at ~/declarelang both for editing and viewing"). The
// checkout is DECLARE_HOME, or ../declarelang beside this repo, as declare/build.mjs and
// declare/tests/run-verify.sh have it. Where it has bundles/declare-boot.js, declare/index.html
// is served with the engine's address replaced by /declare-engine/bundles/declare-boot.js (the file
// itself is not changed, so a plain file server still gets the published engine), and
// /declare-engine/ serves the checkout read-only, laid out as the checkout is because the engine
// finds its other files beside itself: only bundles/, library/, runtime/ and assets/, no
// dotfile, never cached. (Not /__declare/, tried first: Bram's app pane keeps paths that begin
// with __ for itself, so the page could not load its engine there.) /declare-engine/service-worker.js is not the checkout's: the engine registers
// a worker there on any host, and its real one caches the engine's files, so the answer is a
// worker that unregisters itself. The engine is the checkout's *built* bundles: a change to its source
// shows after `npm run build` there, and the start line says when they were built. The compiled
// page (declare/dist) is passed over, since its engine is whichever checkout built it last.
// With no checkout, or with --compiled, the page is as before: the compiled one when it is
// fresh, else declare/index.html and the published engine. --source serves the file untouched.
//
// THE MAP FOLDER may be anywhere (`--map /path/to/maps/architecture`); `map` is its
// folder name. It is served at /maps/<map>/, so the viewer, which reads ../maps/<map>/
// beside declare/ (its ?map=, default architecture), reads the folder the server writes. A
// folder that isn't there is made, and a map with no opening diagram (no d-map.json and no
// diagram marked `opensMap`) gets an empty Overview, so every map has a root diagram. The page's
// address, with ?map= when the folder isn't architecture, is printed at start.
//
// THE OPENING DIAGRAM is the one a map opens on, the root of the viewer's tree and trail: the
// diagram whose record says `"opensMap":true` (at the record's end), or d-map when none does.
// set-opening marks one diagram and unmarks every other; d-map is never marked (no mark means
// d-map), so setting it back leaves the files as they were. Doors are left alone: a door to the
// opening diagram still goes there. delete-diagram refuses the opening diagram, whichever it is.
//
// CHANGES: `changed` is when the map folder last changed, as a number that only grows
// (the latest mtime, in ms, of its *.json files, its journal, and the folder when a *.json
// file was made or removed; not the request log or .gitignore), so it moves
// for an edit from anywhere: this server, git, a hand edit. The viewer polls ping and
// re-reads the map when `changed` moves for a write it didn't send. Every write answers
// `before` and `changed`, the value just before and just after it, so the viewer can
// tell its own writes from another's.
//
// Each write answers { ok: true, before, changed } (a delete adds `removed`, and an edit the
// history couldn't take adds `undoable: false`) or
// { ok: false, error } with a 4xx status, and changes nothing when it refuses.
//
// File format: the rewrite is render() below, the definition of the format: one
// diagram file = { diagram, waypoints, appearances, edges, tours }, one record
// per line, the same key order. Records are sorted by id (appearances by
// waypoint id, then diagram id), so a new record is inserted where it sorts:
// a new waypoint in its home diagram's file, a new link in its source
// waypoint's home file. A tour's stops keep their order. Only files whose text
// changed are written, each through a temp file and a rename.
//
// Records are made like this (the shapes the viewer and the maps use):
//   waypoint  { id, label, type, position, diagramId, opensDiagramId: null }
//   door      { id, label, type, position, diagramId, opensDiagramId: <the new diagram> }
//             a crossed-out waypoint has `"crossedOut":true`, added at its record's end and
//             taken away again with the X, never false; `"showDescription":true`, the description on
//             its box, comes and goes the same way
//   diagram   { id, name, createdAt }, in a file of its own, <id>.json, with nothing on it
//   link      { id, source, target, sourceHandle, targetHandle }; set-link adds a field it sets
//             at the record's end (label, then startMarker,
//             endMarker, lineStyle, handlesDiagramId), with markers none, arrow, diamond, circle, socket, bar and
//             line styles solid, dashed, dotted, double (EDGE_MARKERS, LINE_STYLES below)
//   appearance { waypointId, diagramId, position }, in the file of the diagram it is on, :
//             refused (400) for an unknown waypoint or
//             diagram, the waypoint's home, the diagram it opens, or one it already appears on
//   tour      { id, name, description: "", createdAt, updatedAt, diagramId, stops: [] }, in its
//             diagram's file; set-tour keeps the key order and stamps updatedAt on every save,
//             and keeps stops as { waypointId, narrative? }
// with ids `w-<ms>-<6 random>`, `d-<ms>-<6 random>`, `e-<ms>-<6 random>` and
// `t-<ms>-<6 random>`, made by the viewer. A diagram id must be a safe file name (d- then
// letters, digits and dashes).
//
// Refusals: a taken id is 409; set-tour refuses an empty name and a malformed list of stops
// (400); a door's unknown diagram is 404, as add-waypoint's is; set-link takes the label,
// the style, the sides (HANDLES below) and the waypoints at its ends (an unknown waypoint is 404,
// a link to itself 400), and an unknown diagram to pin them on is 404; set-door sets opensDiagramId alone, with its
// rules and nothing more (an unknown waypoint is 404 and an unknown diagram 400), and requires
// the field.
//
// Deleting a waypoint takes with it everything that names it, in any file:
// its appearances, the links to and from it, and its stops in every tour.
// The answer's `removed` holds all of it ({ waypoints, appearances, edges,
// stops: [{ tourId, index, stop }] }; a deleted tour answers { …, tours: [tour] }; a removed
// appearance answers { …, appearances: [it] }, and its links and tour stops stay).
//
// THE HISTORY (Jon, Dec 18: "full undo"): every edit made through this server can be undone and
// redone. It is <map folder>/.history.db, a SQLite file (node:sqlite, nothing to install): one row
// per edit, the last HISTORY_MAX of them, kept through restarts and commits. The map stays in its
// JSON files; delete the database and only the history is lost. It is git-ignored, never
// committed and never served (nor are SQLite's files beside it).
//   What a row holds is found by comparing the files' records before and after the edit, in
// recordEdit(), so a route needs nothing of its own to be undoable. Each change is one record in
// one file (its text before and after, null for none); or a file's whole text, for a file made or
// deleted, and for one the records alone wouldn't give back byte for byte (written by hand in
// another order or layout).
//   undo takes the newest edit not undone, puts its records back and marks the row undone; redo
// takes the oldest undone one. With `id`, every edit from there to the newest (undo), or from the
// oldest undone to there (redo), all or none; `count` is how many the caller expects that to be,
// and another number is refused (409), so a list that is out of date does nothing. A new edit
// discards the undone ones.
//   Each record must be as that edit left it (or already as it is to be), or the undo is refused
// (409), naming it, and nothing changes: a hand edit or a `git pull` is never overwritten.
// Other records of the same file may have changed; they stay.
//   The order of the writes: the database is locked, the map read, the row added, the files
// written, the row committed. A refusal or a failed file write leaves neither. A crash between
// the last two leaves the edit saved with no row, or the undo done and its row not marked; the
// same undo then finds its records already back, and only marks it. Two servers on one map take
// turns by the lock. Where the history can't be opened or written (or this Node has no
// node:sqlite), the edit is saved without it, and the console and the log say so.
//
// THE COMMIT (Jon, Dec 18: "skip the worklist it is too much ceremony … just 'commit'"): one git
// commit of this map, in the repo it lives in, on the branch checked out there: its diagram files,
// changed, new or deleted, and the folder's .gitignore. Anything else in the repo, staged or not,
// stays as it is. `digest` is commit-review's, over the files, the branch and its head; if any of
// them has changed since, nothing is committed (409, stale: true), so what is committed is what was
// shown. The message is made from the review. Hooks run. A refusal answers git's own words (409)
// and leaves the index as it was. The journal is emptied after a commit. Nothing is pushed.
//
// EDIT JOURNAL: every write appends one line to <map folder>/.journal.jsonl
// (git-ignored through <map folder>/.gitignore, which the server creates).
// One JSON object per line, with fields, in this order:
//   at        ISO timestamp of the write
//   diagram   title (name) of the diagram that changed (for a link, its
//             source waypoint's home; for "made a diagram" and "renamed a
//             diagram", the diagram made or renamed, by its new name; for a
//             tour, the diagram it belongs to)
//   what      the kind of edit: "moved", "retitled", "described", "retyped",
//             "added", "deleted", "linked", "unlinked", "undid", "redid",
//             "made a diagram", "renamed a diagram", "set the opening diagram", "made a tour",
//             "changed a tour", "deleted a tour", "changed a link",
//             "showed elsewhere" or "unshowed" (an appearance added, removed;
//             `diagram` is the diagram it is shown on), "set a door" (what a
//             waypoint opens, set or cleared; `diagram` is its home), "crossed out",
//             "removed the X", "replaced" (by a new waypoint; `waypoint` is the old one),
//             "showed the description" or "hid the description" (on the waypoint's box),
//             "moved several", "deleted several" (one write; `diagram` is the one they were moved on,
//             or the first one's home)
//   edit      for "undid" and "redid", the `what` of the edit undone or redone; the other fields
//             are that edit's
//   waypoint  for an edit to a waypoint, its title (the new one, for "retitled"); for several,
//             their titles, joined with commas
//   type      for "retyped", the waypoint's new type
//   opens     for "set a door", the name of the diagram it now opens, or null
//   link      for an edit to a link, "<source title> → <target title>"
//   tour      for an edit to a tour, its name (the new one, after a rename)
//   ids       [record id, diagramId], so a reader can find the records (for
//             "made a diagram", [new diagram id, the door's diagram id]; for
//             "renamed a diagram" and "set the opening diagram", [diagram id, diagram id]; for
//             several waypoints, each one's id, then the diagramId)
// An edit of the same kind to the same record within 60 s of the journal's
// last line replaces that line instead of adding one, so a run of moves or
// retitles is one line.
// This is the format the commit-map skill reads.
//
// THE LOG: <map folder>/.server.log, for diagnosing what the server and the viewer did
// (git-ignored, like the journal: the server adds `.server.log*` to the folder's .gitignore,
// appending it to one that lacks it). Shaped after Bram's trace log: one line per event,
//   <ISO time> [<category>] op=<name> key=value …
// a value quoted only when it holds a space, a quote or `=`. Grep the bracketed form
// (`grep '\[refuse\]'`). declare/README.md's "Log vocabulary" lists every category and op:
//   [server]  op=start | folder-made | dmap-made | log-rotated | gitignore | history-failed (why)
//   [route]   op=request phase=entry id method path, then phase=exit id status ms (same id;
//             an entry with no exit is a request the server died or hung in)
//   [write]   op=<route> id ids files removed? undoable=false?   (what a write changed: never words or bodies);
//             op=commit id sha repo branch files; op=undo | redo id steps ids files
//   [refuse]  op=<route> id status error ids?
//   [viewer], [reload]   lines the viewer sends: POST /declare/api/log { category, op, fields }
//             → { ok: true }. category is viewer (the default) or reload; op a short lowercase
//             name; at most 20 fields, each cut to 2 KB. Never journalled; it changes no map
//             file, so it answers no before or changed.
// The ping the viewer asks every 2 seconds, and api/log's own request, are written only when
// they fail. The log is kept to about 1 MB: past that it becomes .server.log.1 (replacing the
// one there), and the new log begins with [server] op=log-rotated. Writing the log never fails
// a request. The log, its old copy and the .gitignore are not counted in `changed`: only a
// diagram file made or removed, a diagram file's own change and the journal's are, so a log
// line never makes the viewer re-read.

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { compiledPage } from './declare/build.mjs';

// THE HISTORY's database, where this Node has it. An older one says "SQLite is an experimental
// feature" as it loads, which is no news to the person editing.
const warn = process.emitWarning;
process.emitWarning = (w, ...rest) => { if (!/SQLite/.test(String(w?.message ?? w))) warn.call(process, w, ...rest); };
const sqlite = await import('node:sqlite').catch(() => null);
process.emitWarning = warn;

const root = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const mapDir = path.resolve(root, arg('map', 'maps/architecture'));
const mapName = path.basename(mapDir);
const port = Number(arg('port', '8300'));
const sourceOnly = process.argv.includes('--source'); // Declare inspector and development tests
// THE ENGINE (above): the local checkout, the folders of it served, and the page that uses it.
const engineHome = path.resolve(process.env.DECLARE_HOME || path.join(root, '../declarelang'));
const engineBoot = path.join(engineHome, 'bundles/declare-boot.js');
const ENGINE_DIRS = ['bundles', 'library', 'runtime', 'assets'];
const ENGINE_URL = '/declare-engine/bundles/declare-boot.js';
const NO_WORKER = "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', () => self.registration.unregister());\n";
const PUBLISHED_ENGINE = /https:\/\/[^"'\s]+\/bundles\/declare-boot\.js/;
const localEngine = () => !sourceOnly && !process.argv.includes('--compiled') && fs.existsSync(engineBoot);
function localEnginePage() {
  if (!localEngine()) return null;
  const template = fs.readFileSync(path.join(root, 'declare/index.html'), 'utf8');
  return PUBLISHED_ENGINE.test(template) ? template.replace(PUBLISHED_ENGINE, ENGINE_URL) : null;
}

// Git sees staged, unstaged, deleted and new diagrams, even after an external
// commit that leaves file times unchanged. Outside Git, omit the unknown state.
function mapStatus(done) {
  execFile('git', ['--no-optional-locks', 'status', '--porcelain', '--untracked-files=all', '--', ':(glob)*.json'],
    { cwd: mapDir, timeout: 1500 }, (error, output) => done(error ? undefined : output.length > 0));
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

// HANDLE_IDS, the definition: a waypoint's twelve attachment points.
const HANDLES = ['top-left', 'top', 'top-right', 'right-top', 'right', 'right-bottom',
  'bottom-right', 'bottom', 'bottom-left', 'left-bottom', 'left', 'left-top'];
const MAP = 'd-map';
// WAYPOINT_TYPES, the definition: the types a waypoint may have.
const WAYPOINT_TYPES = ['Persona', 'Goal', 'Product', 'User Need', 'Feature', 'Decision', 'Code Component', 'Operation',
  'Model', 'Data', 'Test', 'Repo', 'Issue', 'Branch', 'Worktree', 'Pull Request', 'Risk', 'AI Instruction', 'Open Question', 'Deprecated', 'Tour'];

// render(), the definition of the file format, for one file.
const lines = records => (records.length === 0 ? '[]' : '[\n' + records.map(r => JSON.stringify(r)).join(',\n') + '\n]');
const render = f => [
  '{',
  `"diagram": ${JSON.stringify(f.diagram)},`,
  `"waypoints": ${lines(f.waypoints ?? [])},`,
  `"appearances": ${lines(f.appearances ?? [])},`,
  `"edges": ${lines(f.edges ?? [])},`,
  `"tours": ${lines(f.tours ?? [])}`,
  '}',
].join('\n') + '\n';

// The orders records are kept in.
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const byAppearance = (a, b) =>
  a.waypointId === b.waypointId ? (a.diagramId < b.diagramId ? -1 : 1) : a.waypointId < b.waypointId ? -1 : 1;
const insertSorted = (list, record, order) => {
  const i = list.findIndex(r => order(record, r) < 0);
  if (i < 0) list.push(record); else list.splice(i, 0, record);
};

// The whole map, every file, with the text it was read from.
function readFiles() {
  const out = [];
  for (const name of fs.readdirSync(mapDir).filter(n => n.endsWith('.json')).sort()) {
    const text = fs.readFileSync(path.join(mapDir, name), 'utf-8');
    const file = JSON.parse(text);
    for (const k of ['waypoints', 'appearances', 'edges']) file[k] ??= [];
    out.push({ name, text, file });
  }
  return out;
}

function writeAtomic(name, content) {
  const file = path.join(mapDir, name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

// Write every file whose rendering no longer matches what was read, and remove deleted ones.
// `textOf` says what a file is to hold (null for none). If one can't be written, those already
// written go back to what was read, so an edit is in every file it touches or in none.
const rendered = f => (f.deleted ? null : render(f.file));
function writeChanged(files, textOf = rendered) {
  const put = (f, text) => { if (text === null) fs.rmSync(path.join(mapDir, f.name), { force: true }); else writeAtomic(f.name, text); };
  const tried = [];
  try {
    for (const f of files) {
      const out = textOf(f);
      if (out === (f.text || null)) continue;
      tried.push(f);
      put(f, out);
    }
  } catch (e) {
    for (const f of tried) { try { put(f, f.text || null); } catch { /* as it is */ } }
    throw e;
  }
  return tried.map(f => f.name);
}

function journal(fields) {
  const entry = { at: new Date().toISOString(), ...fields };
  ignoreOwnFiles();
  const jf = path.join(mapDir, '.journal.jsonl');
  let all = fs.existsSync(jf) ? fs.readFileSync(jf, 'utf-8').split('\n').filter(Boolean) : [];
  const last = all.length ? JSON.parse(all[all.length - 1]) : null;
  if (last && last.what === entry.what && JSON.stringify(last.ids) === JSON.stringify(entry.ids)
      && Date.parse(entry.at) - Date.parse(last.at) <= 60000) all.pop();
  all.push(JSON.stringify(entry));
  fs.writeFileSync(jf, all.join('\n') + '\n');
}

// The files the server keeps beside the map, git-ignored through the folder's .gitignore: made
// with every line when it isn't there, and a line it lacks appended (a .gitignore of the
// journal's alone, from before the log and the history, gets theirs).
const OWN_FILES = ['.journal.jsonl', '.server.log*', '.history.db*'];
function ignoreOwnFiles() {
  const gi = path.join(mapDir, '.gitignore');
  const had = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf-8') : '';
  const missing = OWN_FILES.filter(l => !had.split(/\r?\n/).includes(l));
  if (missing.length > 0) fs.writeFileSync(gi, had + (had === '' || had.endsWith('\n') ? '' : '\n') + missing.join('\n') + '\n');
  return missing;
}

// When the map folder last changed: the latest mtime of its *.json files, its journal, and
// the folder itself when the set of *.json files changed (one made or removed). The folder's
// own mtime moves for any file, the log and the .gitignore too, so it counts only then. A
// file that goes between the listing and its stat is skipped.
let jsonNames = null;
let namesChangedAt = 0;
function changedAt() {
  const names = fs.readdirSync(mapDir);
  const set = names.filter(n => n.endsWith('.json')).sort().join('\n');
  if (set !== jsonNames) { jsonNames = set; namesChangedAt = Math.max(namesChangedAt, fs.statSync(mapDir).mtimeMs); }
  let t = namesChangedAt;
  for (const n of names) {
    if (!n.endsWith('.json') && n !== '.journal.jsonl') continue;
    try { t = Math.max(t, fs.statSync(path.join(mapDir, n)).mtimeMs); } catch { /* gone */ }
  }
  return t;
}

// The log (THE LOG, above). One line per event: `<ISO time> [<category>] op=<name> key=value …`,
// a value quoted (as JSON) only when it holds a space, a quote or an `=`, a list joined with
// commas, a field that is null or undefined left out. Past LOG_MAX the log becomes .server.log.1
// first, and the new log says so. A failure to write is said on the console and goes no further.
const LOG_MAX = 1024 * 1024;
const CAP = 2048;
const cut = v => (v.length > CAP ? v.slice(0, CAP) + '…' : v);
const logValue = v => {
  const s = cut(Array.isArray(v) ? v.join(',') : String(v));
  return s === '' || /[\s"=]/.test(s) ? JSON.stringify(s) : s;
};
const formatLine = (category, op, fields = {}) =>
  [new Date().toISOString(), `[${category}]`, `op=${op}`,
    ...Object.entries(fields).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${logValue(v)}`)].join(' ') + '\n';
function log(category, op, fields) {
  try {
    const lf = path.join(mapDir, '.server.log');
    let turned = 0;
    if (fs.existsSync(lf) && fs.statSync(lf).size > LOG_MAX) { turned = fs.statSync(lf).size; fs.renameSync(lf, `${lf}.1`); }
    const added = ignoreOwnFiles();
    let text = '';
    if (turned) text += formatLine('server', 'log-rotated', { bytes: turned, kept: '.server.log.1' });
    if (added.length) text += formatLine('server', 'gitignore', { added });
    fs.appendFileSync(lf, text + formatLine(category, op, fields));
  } catch (e) {
    console.error(`server.mjs: couldn't write the log: ${e.message}`);
  }
}
let requests = 0;   // the id an entry and its exit share

// The record ids a write's body names, for its log line: never its words.
function idsOf(body) {
  if (!body || typeof body !== 'object') return [];
  const out = [];
  const add = v => { if (typeof v === 'string' && v !== '' && !out.includes(v)) out.push(v); };
  for (const k of ['waypointId', 'diagramId', 'edgeId', 'tourId', 'id', 'source', 'target']) add(body[k]);
  if (body.diagram && typeof body.diagram === 'object') add(body.diagram.id);
  if (body.door && typeof body.door === 'object') { add(body.door.id); add(body.door.diagramId); }
  if (Array.isArray(body.waypointIds)) body.waypointIds.forEach(add);
  if (Array.isArray(body.moves)) body.moves.forEach(m => add(m?.waypointId));
  return out.slice(0, 20);
}

// A line the viewer sends (POST api/log { category, op, fields }): its category, viewer or
// reload; its op, a name; and at most 20 fields, each a name and a string, number or boolean
// (anything else written as JSON), cut to 2 KB. Answers [category, op, fields], or an error.
const VIEWER_CATEGORIES = ['viewer', 'reload'];
function viewerLine(body) {
  if (!body || typeof body !== 'object') return { error: 'body must be { category, op, fields }' };
  const category = body.category ?? 'viewer';
  if (!VIEWER_CATEGORIES.includes(category)) return { error: `category must be one of ${VIEWER_CATEGORIES.join(', ')}` };
  if (!isString(body.op) || !/^[a-z][a-z0-9-]{0,39}$/.test(body.op)) return { error: 'op must be a short lowercase name' };
  const fields = {};
  for (const [k, v] of Object.entries(body.fields && typeof body.fields === 'object' ? body.fields : {}).slice(0, 20)) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(k) || k === 'op' || v === undefined || v === null) continue;
    fields[k] = ['string', 'number', 'boolean'].includes(typeof v) ? v : JSON.stringify(v);
  }
  return { line: [category, body.op, fields] };
}

// A map folder that isn't there is made, and one with no opening diagram (no d-map, and no
// diagram marked opensMap) gets an empty Overview.
const folderMade = !fs.existsSync(mapDir);
fs.mkdirSync(mapDir, { recursive: true });
const dmapMade = !fs.existsSync(path.join(mapDir, `${MAP}.json`)) && !readFiles().some(f => f.file.diagram?.opensMap === true);
if (dmapMade) {
  writeAtomic(`${MAP}.json`, render({ diagram: { id: MAP, name: 'Overview', createdAt: new Date().toISOString() },
    waypoints: [], appearances: [], edges: [], tours: [] }));
}
if (folderMade) log('server', 'folder-made', { dir: mapDir });
if (dmapMade) log('server', 'dmap-made', { file: `${MAP}.json` });

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ── Finding things ──────────────────────────────────────────────────────────

const diagramFile = (files, id) => files.find(f => f.file.diagram?.id === id) ?? null;
const homeOf = (files, waypointId) => files.find(f => f.file.waypoints.some(w => w.id === waypointId)) ?? null;
const waypointOf = (files, id) => homeOf(files, id)?.file.waypoints.find(w => w.id === id) ?? null;
const titleOf = (files, id) => waypointOf(files, id)?.label ?? id;
const linkName = (files, e) => `${titleOf(files, e.source)} → ${titleOf(files, e.target)}`;
// The opening diagram's id: the one marked opensMap, or d-map.
const openingOf = files => files.find(f => !f.deleted && f.file.diagram?.opensMap === true)?.file.diagram.id ?? MAP;

const isString = v => typeof v === 'string';
const need = (cond, msg) => { if (!cond) throw new HttpError(400, msg); };
const mustWaypoint = (files, id) => {
  need(isString(id), 'waypointId must be a string');
  const home = homeOf(files, id);
  if (!home) throw new HttpError(404, `no waypoint "${id}"`);
  return { home, w: home.file.waypoints.find(x => x.id === id) };
};

// ── The writes ──────────────────────────────────────────────────────────────
// Each takes the files and the request body, changes the files in place and
// answers the journal line (without `at`) plus anything to add to the reply.

function move(files, { diagramId, waypointId, x, y, ends = [] }) {
  if (!isString(diagramId) || !isString(waypointId) || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new HttpError(400, 'body must be { diagramId, waypointId, x, y } with numeric x and y');
  }
  const on = diagramFile(files, diagramId);
  if (!on) throw new HttpError(404, `no diagram "${diagramId}"`);
  const { home, w } = mustWaypoint(files, waypointId);
  let record = w;
  if (home !== on) {
    record = on.file.appearances.find(a => a.waypointId === waypointId && a.diagramId === diagramId);
    if (!record) throw new HttpError(404, `waypoint "${waypointId}" is not on diagram "${diagramId}"`);
  }
  giveEnds(on, diagramId, ends);
  record.position = { x, y };
  return { journal: { diagram: on.file.diagram.name, what: 'moved', waypoint: w.label, ids: [waypointId, diagramId] } };
}

// The ends a move gives its links, on this diagram; a link set by hand here no longer is. One that
// is gone is passed over: the move is what was asked for.
function giveEnds(on, diagramId, ends) {
  need(Array.isArray(ends) && ends.every(x => x && isString(x.edgeId) && HANDLES.includes(x.sourceHandle) && HANDLES.includes(x.targetHandle)),
    'ends must be a list of { edgeId, sourceHandle, targetHandle }');
  for (const { edgeId, sourceHandle, targetHandle } of ends) {
    const e = on.file.edges.find(x => x.id === edgeId);
    if (!e) continue;
    Object.assign(e, { sourceHandle, targetHandle });
    if (e.handlesDiagramId === diagramId) delete e.handlesDiagramId;
  }
}

// Several waypoints on one diagram, each where `move` would put it. A refusal of any throws
// before anything is written.
function moveMany(files, { diagramId, moves, ends = [] }) {
  need(Array.isArray(moves) && moves.length > 0 && moves.every(m => m && typeof m === 'object'),
    'body must be { diagramId, moves: [{ waypointId, x, y }, …] }');
  const ids = moves.map(m => m.waypointId);
  need(new Set(ids).size === ids.length, 'moves must name each waypoint once');
  for (const { waypointId, x, y } of moves) move(files, { diagramId, waypointId, x, y });
  giveEnds(diagramFile(files, diagramId), diagramId, ends);
  return { journal: { diagram: diagramFile(files, diagramId).file.diagram.name, what: 'moved several',
    waypoint: ids.map(id => titleOf(files, id)).join(', '), ids: [...ids, diagramId] } };
}

function retitle(files, { waypointId, label }) {
  need(isString(label) && label.trim() !== '', 'label must be a non-empty string');
  const { home, w } = mustWaypoint(files, waypointId);
  w.label = label;
  return { journal: { diagram: home.file.diagram.name, what: 'retitled', waypoint: label, ids: [waypointId, home.file.diagram.id] } };
}

function describe(files, { waypointId, description }) {
  need(isString(description), 'description must be a string');
  const { home, w } = mustWaypoint(files, waypointId);
  w.description = description;
  return { journal: { diagram: home.file.diagram.name, what: 'described', waypoint: w.label, ids: [waypointId, home.file.diagram.id] } };
}

// Sets the type and nothing else.
function setType(files, { waypointId, type }) {
  need(WAYPOINT_TYPES.includes(type), `type must be one of ${WAYPOINT_TYPES.join(', ')}`);
  const { home, w } = mustWaypoint(files, waypointId);
  w.type = type;
  return { journal: { diagram: home.file.diagram.name, what: 'retyped', waypoint: w.label, type, ids: [waypointId, home.file.diagram.id] } };
}

// Sets opensDiagramId alone: null or "" clears it (stored as null);
// a diagram that isn't there is refused (400), and so is the waypoint's own home diagram (a door
// never opens its own diagram, 400). An appearance of the waypoint on the diagram it now opens
// goes (it is the frame box there). Nothing else is refused:
// Overview, a diagram another door opens, or one whose door would make a cycle of doors (the
// viewer's menu leaves those out; its tree puts a diagram caught in a cycle under Overview).
function setDoor(files, { waypointId, opensDiagramId }) {
  need(opensDiagramId === undefined || opensDiagramId === null || isString(opensDiagramId), 'opensDiagramId must be a string or null');
  need(opensDiagramId !== undefined, 'opensDiagramId is required (null or "" clears it)');
  const { home, w } = mustWaypoint(files, waypointId);
  const opens = opensDiagramId || null;
  const target = opens === null ? null : diagramFile(files, opens);
  need(opens === null || target, `Unknown diagram ${opens}`);
  need(opens === null || opens !== (w.diagramId ?? home.file.diagram.id), 'A door cannot open its own diagram');
  w.opensDiagramId = opens;
  if (target) target.file.appearances = target.file.appearances.filter(a => !(a.waypointId === waypointId && a.diagramId === opens));
  return { journal: { diagram: home.file.diagram.name, what: 'set a door', waypoint: w.label,
    opens: target ? target.file.diagram.name : null, ids: [waypointId, home.file.diagram.id] } };
}

function addWaypoint(files, { id, label, type, position, diagramId }) {
  need(isString(id) && /^w-\d+-[a-z0-9]+$/.test(id), 'id must be w-<ms>-<random>');
  need(isString(label) && label.trim() !== '', 'label must be a non-empty string');
  need(isString(type) && type !== '', 'type must be a non-empty string');
  need(position && Number.isFinite(position.x) && Number.isFinite(position.y), 'position must be { x, y }');
  need(isString(diagramId), 'diagramId must be a string');
  const home = diagramFile(files, diagramId);
  if (!home) throw new HttpError(404, `no diagram "${diagramId}"`);
  if (waypointOf(files, id)) throw new HttpError(409, `waypoint "${id}" already exists`);
  insertSorted(home.file.waypoints,
    { id, label, type, position: { x: position.x, y: position.y }, diagramId, opensDiagramId: null }, byId);
  return { journal: { diagram: home.file.diagram.name, what: 'added', waypoint: label, ids: [id, diagramId] } };
}

// The red X: what was true and has changed. The waypoint keeps everything else it has.
function setCrossedOut(files, { waypointId, crossedOut }) {
  need(typeof crossedOut === 'boolean', 'crossedOut must be true or false');
  const { home, w } = mustWaypoint(files, waypointId);
  if (crossedOut) w.crossedOut = true; else delete w.crossedOut;
  return { journal: { diagram: home.file.diagram.name, what: crossedOut ? 'crossed out' : 'removed the X', waypoint: w.label,
    ids: [waypointId, home.file.diagram.id] } };
}

// The description on the waypoint's box, on every diagram it is on. The words themselves are describe's.
function setShowDescription(files, { waypointId, showDescription }) {
  need(typeof showDescription === 'boolean', 'showDescription must be true or false');
  const { home, w } = mustWaypoint(files, waypointId);
  if (showDescription) w.showDescription = true; else delete w.showDescription;
  return { journal: { diagram: home.file.diagram.name, what: showDescription ? 'showed the description' : 'hid the description', waypoint: w.label,
    ids: [waypointId, home.file.diagram.id] } };
}

// The X, the replacement and the link to it, in one write. A refusal from any of the three
// throws before anything is written. The old waypoint's own links stay on it.
function replaceWaypoint(files, { waypointId, id, edgeId, label, position, sourceHandle, targetHandle }) {
  const { home, w } = mustWaypoint(files, waypointId);
  if (w.crossedOut) throw new HttpError(409, `waypoint "${waypointId}" is already crossed out`);
  w.crossedOut = true;
  addWaypoint(files, { id, label, type: w.type, position, diagramId: home.file.diagram.id });
  addLink(files, { id: edgeId, source: waypointId, target: id, sourceHandle, targetHandle });
  Object.assign(home.file.edges.find(e => e.id === edgeId), { label: 'replaced by', endMarker: 'arrow' });
  return { journal: { diagram: home.file.diagram.name, what: 'replaced', waypoint: w.label, ids: [waypointId, home.file.diagram.id] } };
}

// A new diagram and the door that opens it, in one write (not two calls with a
// rollback): the diagram's own file, and the door on the diagram it is placed on, or neither.
// The diagram is { id, name (trimmed), createdAt }; the door is a waypoint
// with opensDiagramId the new diagram.
function addDiagram(files, { diagram, door }) {
  need(diagram && typeof diagram === 'object' && door && typeof door === 'object', 'body must be { diagram, door }');
  const name = isString(diagram.name) ? diagram.name.trim() : '';
  need(name !== '', 'name is required');
  need(isString(diagram.id) && /^d-[A-Za-z0-9-]+$/.test(diagram.id), 'diagram id must be d-<ms>-<random>');
  const { id, label, type, position, diagramId } = door;
  need(isString(id) && /^w-\d+-[a-z0-9]+$/.test(id), 'door id must be w-<ms>-<random>');
  need(isString(label) && label.trim() !== '', 'door label must be a non-empty string');
  need(WAYPOINT_TYPES.includes(type), `door type must be one of ${WAYPOINT_TYPES.join(', ')}`);
  need(position && Number.isFinite(position.x) && Number.isFinite(position.y), 'door position must be { x, y }');
  need(isString(diagramId), 'door diagramId must be a string');
  if (diagramFile(files, diagram.id) || fs.existsSync(path.join(mapDir, `${diagram.id}.json`))) {
    throw new HttpError(409, `diagram "${diagram.id}" already exists`);
  }
  const home = diagramFile(files, diagramId);
  if (!home) throw new HttpError(404, `no diagram "${diagramId}"`);
  if (waypointOf(files, id)) throw new HttpError(409, `waypoint "${id}" already exists`);
  insertSorted(home.file.waypoints,
    { id, label, type, position: { x: position.x, y: position.y }, diagramId, opensDiagramId: diagram.id }, byId);
  files.push({ name: `${diagram.id}.json`, text: '',
    file: { diagram: { id: diagram.id, name, createdAt: new Date().toISOString() }, waypoints: [], appearances: [], edges: [], tours: [] } });
  return { journal: { diagram: name, what: 'made a diagram', waypoint: label, ids: [diagram.id, diagramId] } };
}

// A new name, trimmed and not empty.
function renameDiagram(files, { diagramId, name }) {
  const to = isString(name) ? name.trim() : '';
  need(to !== '', 'name is required');
  need(isString(diagramId), 'diagramId must be a string');
  const f = diagramFile(files, diagramId);
  if (!f) throw new HttpError(404, `no diagram "${diagramId}"`);
  f.file.diagram.name = to;
  return { journal: { diagram: to, what: 'renamed a diagram', ids: [diagramId, diagramId] } };
}

// The diagram the map opens on: marked on its record, every other unmarked; d-map by no mark.
function setOpening(files, { diagramId }) {
  need(isString(diagramId) && diagramId !== '', 'diagramId must be a string');
  const f = diagramFile(files, diagramId);
  if (!f) throw new HttpError(404, `no diagram "${diagramId}"`);
  for (const g of files) if (g.file.diagram) delete g.file.diagram.opensMap;
  if (diagramId !== MAP) f.file.diagram.opensMap = true;
  return { journal: { diagram: f.file.diagram.name, what: 'set the opening diagram', ids: [diagramId, diagramId] } };
}

// Delete a diagram that isn't the opening one (empty or not), clearing any doors that opened it and removing
// cross-diagram appearances, links and tour stops that reference waypoints whose home was here.
function deleteDiagram(files, { diagramId }) {
  need(isString(diagramId) && diagramId !== '', 'diagramId must be a string');
  need(diagramId !== openingOf(files), 'cannot delete the diagram the map opens on');
  const target = diagramFile(files, diagramId);
  if (!target) throw new HttpError(404, `no diagram "${diagramId}"`);
  const owned = new Set(target.file.waypoints.map(w => w.id));
  const removed = { diagrams: [target.file], doors: [], waypoints: [], appearances: [], edges: [], stops: [], tours: [] };
  target.deleted = true;
  for (const f of files) {
    if (f === target) continue;
    const file = f.file;
    for (const w of file.waypoints) {
      if (w.opensDiagramId === diagramId) {
        removed.doors.push({ waypointId: w.id, opensDiagramId: diagramId });
        w.opensDiagramId = null;
      }
    }
    if (owned.size > 0) {
      removed.appearances.push(...file.appearances.filter(a => owned.has(a.waypointId)));
      file.appearances = file.appearances.filter(a => !owned.has(a.waypointId));
      removed.edges.push(...file.edges.filter(e => owned.has(e.source) || owned.has(e.target)));
      file.edges = file.edges.filter(e => !owned.has(e.source) && !owned.has(e.target));
      for (const t of file.tours ?? []) {
        t.stops.forEach((stop, index) => { if (owned.has(stop.waypointId)) removed.stops.push({ tourId: t.id, index, stop }); });
        t.stops = t.stops.filter(s => !owned.has(s.waypointId));
      }
    }
  }
  return { journal: { diagram: target.file.diagram.name, what: 'deleted a diagram', ids: [diagramId, diagramId] },
    reply: { removed } };
}

function deleteWaypoint(files, { waypointId }) {
  const { home, w } = mustWaypoint(files, waypointId);
  const removed = { waypoints: [w], appearances: [], edges: [], stops: [] };
  home.file.waypoints = home.file.waypoints.filter(x => x !== w);
  for (const f of files) {
    const file = f.file;
    removed.appearances.push(...file.appearances.filter(a => a.waypointId === waypointId));
    file.appearances = file.appearances.filter(a => a.waypointId !== waypointId);
    removed.edges.push(...file.edges.filter(e => e.source === waypointId || e.target === waypointId));
    file.edges = file.edges.filter(e => e.source !== waypointId && e.target !== waypointId);
    for (const t of file.tours ?? []) {
      t.stops.forEach((stop, index) => { if (stop.waypointId === waypointId) removed.stops.push({ tourId: t.id, index, stop }); });
      t.stops = t.stops.filter(s => s.waypointId !== waypointId);
    }
  }
  return { journal: { diagram: home.file.diagram.name, what: 'deleted', waypoint: w.label, ids: [waypointId, home.file.diagram.id] },
    reply: { removed } };
}

// Several waypoints, with everything that names any of them, in one pass: a link between two of
// them is removed once, and each stop's index is the one it had before any of them went.
function deleteWaypoints(files, { waypointIds }) {
  need(Array.isArray(waypointIds) && waypointIds.length > 0, 'waypointIds must be a list of waypoint ids');
  const gone = new Set(waypointIds);
  need(gone.size === waypointIds.length, 'waypointIds must name each waypoint once');
  const { home } = waypointIds.map(id => mustWaypoint(files, id))[0];
  const titles = waypointIds.map(id => titleOf(files, id)).join(', ');
  const removed = { waypoints: [], appearances: [], edges: [], stops: [] };
  const take = (file, key, hit) => {
    removed[key].push(...file[key].filter(hit));
    file[key] = file[key].filter(x => !hit(x));
  };
  for (const { file } of files) {
    take(file, 'waypoints', w => gone.has(w.id));
    take(file, 'appearances', a => gone.has(a.waypointId));
    take(file, 'edges', e => gone.has(e.source) || gone.has(e.target));
    for (const t of file.tours ?? []) {
      t.stops.forEach((stop, index) => { if (gone.has(stop.waypointId)) removed.stops.push({ tourId: t.id, index, stop }); });
      t.stops = t.stops.filter(s => !gone.has(s.waypointId));
    }
  }
  return { journal: { diagram: home.file.diagram.name, what: 'deleted several', waypoint: titles, ids: [...waypointIds, home.file.diagram.id] },
    reply: { removed } };
}

function addLink(files, { id, source, target, sourceHandle, targetHandle }) {
  need(isString(id) && /^e-\d+-[a-z0-9]+$/.test(id), 'id must be e-<ms>-<random>');
  need(isString(source) && isString(target) && source !== target, 'source and target must be two waypoint ids');
  need(HANDLES.includes(sourceHandle) && HANDLES.includes(targetHandle), `handles must be one of ${HANDLES.join(', ')}`);
  const home = homeOf(files, source);
  if (!home) throw new HttpError(404, `no waypoint "${source}"`);
  if (!homeOf(files, target)) throw new HttpError(404, `no waypoint "${target}"`);
  if (files.some(f => f.file.edges.some(e => e.id === id))) throw new HttpError(409, `link "${id}" already exists`);
  const edge = { id, source, target, sourceHandle, targetHandle };
  insertSorted(home.file.edges, edge, byId);
  return { journal: { diagram: home.file.diagram.name, what: 'linked', link: linkName(files, edge), ids: [id, home.file.diagram.id] } };
}

function deleteLink(files, { edgeId }) {
  need(isString(edgeId), 'edgeId must be a string');
  const f = files.find(g => g.file.edges.some(e => e.id === edgeId));
  if (!f) throw new HttpError(404, `no link "${edgeId}"`);
  const edge = f.file.edges.find(e => e.id === edgeId);
  f.file.edges = f.file.edges.filter(e => e !== edge);
  return { journal: { diagram: f.file.diagram.name, what: 'unlinked', link: linkName(files, edge), ids: [edgeId, f.file.diagram.id] },
    reply: { removed: { waypoints: [], appearances: [], edges: [edge], stops: [] } } };
}

// What the viewer sends: the label (empty or null removes it) and
// the style fields, each checked here (null or "" removes
// the field) before the link is looked for. A field left out stays as it is.
const EDGE_MARKERS = ['none', 'arrow', 'diamond', 'circle', 'socket', 'bar'];
const LINE_STYLES = ['solid', 'dashed', 'dotted', 'double'];
function setLink(files, body) {
  const { edgeId, label } = body;
  need(isString(edgeId), 'edgeId must be a string');
  need(label === undefined || label === null || isString(label), 'label must be a string');
  const style = {};
  for (const [key, allowed] of [['startMarker', EDGE_MARKERS], ['endMarker', EDGE_MARKERS], ['lineStyle', LINE_STYLES]]) {
    const v = body[key];
    if (v === undefined) continue;
    if (v === null || v === '') style[key] = null;
    else if (allowed.includes(v)) style[key] = v;
    else throw new HttpError(400, `${key} must be one of ${allowed.join(', ')}`);
  }
  for (const key of ['sourceHandle', 'targetHandle']) {
    if (body[key] === undefined) continue;
    need(HANDLES.includes(body[key]), `${key} must be one of ${HANDLES.join(', ')}`);
    style[key] = body[key];
  }
  if (body.handlesDiagramId !== undefined) {
    const on = body.handlesDiagramId;
    need(on === null || isString(on), 'handlesDiagramId must be a string or null');
    if (on !== null && !diagramFile(files, on)) throw new HttpError(404, `no diagram "${on}"`);
    style.handlesDiagramId = on;
  }
  for (const key of ['source', 'target']) {
    if (body[key] !== undefined) need(isString(body[key]) && body[key] !== '', `${key} must be a waypoint id`);
  }
  let f = files.find(g => g.file.edges.some(e => e.id === edgeId));
  if (!f) throw new HttpError(404, `no link "${edgeId}"`);
  const edge = f.file.edges.find(e => e.id === edgeId);
  const source = body.source ?? edge.source, target = body.target ?? edge.target;
  if (body.source !== undefined || body.target !== undefined) {
    const home = homeOf(files, source);
    if (!home) throw new HttpError(404, `no waypoint "${source}"`);
    if (!homeOf(files, target)) throw new HttpError(404, `no waypoint "${target}"`);
    need(source !== target, 'a link needs two different waypoints');
    if (home !== f && body.source !== undefined) {
      f.file.edges = f.file.edges.filter(e => e !== edge);
      insertSorted(home.file.edges, edge, byId);
      f = home;
    }
  }
  if (label !== undefined) { if (label) edge.label = label; else delete edge.label; }
  if (body.source !== undefined) edge.source = body.source;
  if (body.target !== undefined) edge.target = body.target;
  for (const [k, v] of Object.entries(style)) { if (v === null) delete edge[k]; else edge[k] = v; }
  return { journal: { diagram: f.file.diagram.name, what: 'changed a link', link: linkName(files, edge), ids: [edgeId, f.file.diagram.id] } };
}

// ── Appearances. An appearance is kept in the file of the diagram it is on, sorted by waypoint id.

function addAppearance(files, { waypointId, diagramId, position }) {
  need(isString(waypointId) && waypointId !== '' && isString(diagramId) && diagramId !== ''
    && position && Number.isFinite(position.x) && Number.isFinite(position.y),
  'waypointId, diagramId and position {x, y} are required');
  const w = waypointOf(files, waypointId);
  need(w, `Unknown waypoint ${waypointId}`);
  const on = diagramFile(files, diagramId);
  need(on, `Unknown diagram ${diagramId}`);
  need((w.diagramId ?? MAP) !== diagramId && homeOf(files, waypointId) !== on, 'A waypoint cannot appear on its own home diagram');
  need(w.opensDiagramId !== diagramId, 'A door cannot appear on the diagram it opens');
  need(!files.some(f => f.file.appearances.some(a => a.waypointId === waypointId && a.diagramId === diagramId)),
    'This waypoint already appears on that diagram');
  insertSorted(on.file.appearances, { waypointId, diagramId, position: { x: position.x, y: position.y } }, byAppearance);
  return { journal: { diagram: on.file.diagram.name, what: 'showed elsewhere', waypoint: w.label, ids: [waypointId, diagramId] } };
}

function removeAppearance(files, { waypointId, diagramId }) {
  need(isString(waypointId) && isString(diagramId), 'waypointId and diagramId must be strings');
  const f = files.find(g => g.file.appearances.some(a => a.waypointId === waypointId && a.diagramId === diagramId));
  if (!f) throw new HttpError(404, 'Appearance not found');
  const gone = f.file.appearances.filter(a => a.waypointId === waypointId && a.diagramId === diagramId);
  f.file.appearances = f.file.appearances.filter(a => !gone.includes(a));
  return { journal: { diagram: f.file.diagram.name, what: 'unshowed', waypoint: titleOf(files, waypointId), ids: [waypointId, diagramId] },
    reply: { removed: { waypoints: [], appearances: gone, edges: [], stops: [] } } };
}

// ── Tours. A tour is kept in its diagram's file,
// sorted by id, as { id, name, description, createdAt, updatedAt, diagramId, stops }.

const tourOf = (files, id) => {
  need(isString(id), 'tourId must be a string');
  const f = files.find(g => (g.file.tours ?? []).some(t => t.id === id));
  if (!f) throw new HttpError(404, `no tour "${id}"`);
  return { f, t: f.file.tours.find(t => t.id === id) };
};
// Stops are stored: in order, each { waypointId }, a narrative only when it has words.
const storedStops = stops => stops.map(s => {
  const narrative = isString(s.narrative) ? s.narrative.trim() : '';
  return { waypointId: s.waypointId, ...(narrative ? { narrative } : {}) };
});
const tourLine = (f, t, what) => ({ diagram: f.file.diagram.name, what, tour: t.name, ids: [t.id, f.file.diagram.id] });

function addTour(files, { id, name, diagramId }) {
  need(isString(id) && /^t-\d+-[a-z0-9]+$/.test(id), 'id must be t-<ms>-<random>');
  need(isString(name) && name.trim() !== '', 'name must be a non-empty string');
  need(diagramId === undefined || isString(diagramId), 'diagramId must be a string');
  const f = diagramFile(files, diagramId || MAP);
  need(f, `unknown diagram ${diagramId}`);
  if (files.some(g => (g.file.tours ?? []).some(t => t.id === id))) throw new HttpError(409, `tour "${id}" already exists`);
  const stamp = new Date().toISOString();
  const tour = { id, name, description: '', createdAt: stamp, updatedAt: stamp, diagramId: f.file.diagram.id, stops: [] };
  insertSorted(f.file.tours ??= [], tour, byId);
  return { journal: tourLine(f, tour, 'made a tour') };
}

// A new name (not empty), description or list of stops; every save counts as a change.
function setTour(files, { tourId, name, description, stops }) {
  const { f, t } = tourOf(files, tourId);
  need(name === undefined || (isString(name) && name.trim() !== ''), 'name must be a non-empty string');
  need(description === undefined || isString(description), 'description must be a string');
  need(stops === undefined || (Array.isArray(stops) && stops.every(s => s && isString(s.waypointId))),
    'stops must be [{ waypointId }, …]');
  if (stops !== undefined) t.stops = storedStops(stops);
  if (name !== undefined) t.name = name;
  if (description !== undefined) t.description = description;
  t.updatedAt = new Date().toISOString();
  return { journal: tourLine(f, t, 'changed a tour') };
}

function deleteTour(files, { tourId }) {
  const { f, t } = tourOf(files, tourId);
  f.file.tours = f.file.tours.filter(x => x !== t);
  return { journal: tourLine(f, t, 'deleted a tour'),
    reply: { removed: { waypoints: [], appearances: [], edges: [], stops: [], tours: [t] } } };
}

const ROUTES = {
  move, retitle, describe, 'set-type': setType, 'set-door': setDoor,
  'set-crossed-out': setCrossedOut, 'set-show-description': setShowDescription, 'replace-waypoint': replaceWaypoint,
  'add-waypoint': addWaypoint, 'delete-waypoint': deleteWaypoint,
  'move-many': moveMany, 'delete-waypoints': deleteWaypoints,
  'add-link': addLink, 'delete-link': deleteLink, 'set-link': setLink,
  'add-appearance': addAppearance, 'remove-appearance': removeAppearance,
  'add-diagram': addDiagram, 'rename-diagram': renameDiagram, 'delete-diagram': deleteDiagram,
  'set-opening': setOpening,
  'add-tour': addTour, 'set-tour': setTour, 'delete-tour': deleteTour,
};

// ── The history (THE HISTORY, above) ────────────────────────────────────────

const HISTORY = '.history.db';
const HISTORY_MAX = 500;
let historyProblem = null;   // why the last edit wasn't recorded, or the list not read
function historyFailed(e) {
  if (historyProblem === e.message) return;   // said already
  historyProblem = e.message;
  console.error(`server.mjs: edits are saved, but can't be undone: ${e.message}`);
  log('server', 'history-failed', { why: e.message });
}

// Opened for each use, so deleting the file while the server runs loses only what it held.
function openHistory() {
  let db = null;
  try {
    if (!sqlite) throw new Error(`this Node (${process.version}) has no node:sqlite`);
    ignoreOwnFiles();   // before there is a file to ignore
    db = new sqlite.DatabaseSync(path.join(mapDir, HISTORY));
    db.exec(`PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS edits (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, label TEXT NOT NULL,
        place TEXT, diagramId TEXT, touched TEXT, line TEXT NOT NULL, changes TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0)`);
    return db;
  } catch (e) {
    try { db?.close(); } catch { /* not open */ }
    historyFailed(e);
    return null;
  }
}

// Run `change` while holding the database's write lock. It is given `use(fn)`, which runs fn with
// the database and answers whether that worked; once it hasn't, the history is left out and the
// change goes on. A throw from `change` leaves the database as it was.
function withHistory(change) {
  let db = openHistory();
  const close = () => { try { db?.close(); } catch { /* closed */ } db = null; };   // an open transaction is rolled back
  const use = fn => {
    if (!db) return false;
    try { fn(db); return true; } catch (e) { historyFailed(e); close(); return false; }
  };
  try {
    use(d => d.exec('BEGIN IMMEDIATE'));
    const out = change(use);
    const kept = use(d => d.exec('COMMIT'));
    if (kept) historyProblem = null;
    return { ...out, kept };
  } finally { close(); }
}

// A file's records, by kind: the diagram's own, and its four lists. A record is known by its id,
// an appearance by its waypoint and its diagram.
const KINDS = ['diagram', 'waypoints', 'appearances', 'edges', 'tours'];
const keyOf = r => (r.id ?? `${r.waypointId} ${r.diagramId}`);
const recordsOf = (file, kind) => (kind === 'diagram' ? [file?.diagram].filter(Boolean) : file?.[kind] ?? []);
const recordText = r => (r === undefined ? null : JSON.stringify(r));
function setRecord(file, kind, key, text) {
  const record = text === null ? null : JSON.parse(text);
  if (kind === 'diagram') { file.diagram = record; return; }
  const list = file[kind] ??= [];
  const i = list.findIndex(r => keyOf(r) === key);
  if (!record) list.splice(i, 1);
  else if (i >= 0) list[i] = record;
  else insertSorted(list, record, kind === 'appearances' ? byAppearance : byId);
}

// The records that differ between two files (either may be null: not there).
function differing(before, after) {
  const out = [];
  for (const kind of KINDS) {
    const was = new Map(recordsOf(before, kind).map(r => [keyOf(r), r])), now = new Map(recordsOf(after, kind).map(r => [keyOf(r), r]));
    for (const key of new Set([...was.keys(), ...now.keys()])) {
      const change = { kind, key, before: recordText(was.get(key)), after: recordText(now.get(key)) };
      if (change.before !== change.after) out.push(change);
    }
  }
  return out;
}

// What an edit changed, file by file: its records, where putting them back (and again) gives the
// file's exact text, else the whole text. `layout` is a file the write only laid out afresh.
function changesOf(files) {
  const changes = [];
  for (const f of files) {
    const before = f.text || null, after = rendered(f);
    if (before === after) continue;
    const a = before && JSON.parse(before), b = after && JSON.parse(after);
    const records = differing(a, b);
    if (before && after) {
      const there = JSON.parse(before), back = JSON.parse(after);
      for (const r of records) { setRecord(there, r.kind, r.key, r.after); setRecord(back, r.kind, r.key, r.before); }
      if (render(there) === after && render(back) === before) { changes.push({ file: f.name, records }); continue; }
    }
    changes.push({ file: f.name, before, after, ...(before && render(a) === after ? { layout: true } : {}) });
  }
  return changes;
}

// An edit in words, from its journal line. A kind not listed here is said as the journal says it,
// with the title it names.
const short = v => quote(String(v).length > 60 ? String(v).slice(0, 59) + '…' : v);
const STEP_WORDS = {
  described: l => `Changed the description of ${short(l.waypoint)}`,
  retyped: l => `Made ${short(l.waypoint)} a ${l.type}`,
  'removed the X': l => `Removed the X from ${short(l.waypoint)}`,
  'showed the description': l => `Showed the description on ${short(l.waypoint)}`,
  'hid the description': l => `Hid the description on ${short(l.waypoint)}`,
  'set a door': l => `Made ${short(l.waypoint)} open ${l.opens ? short(l.opens) : 'nothing'}`,
  'showed elsewhere': l => `Showed ${short(l.waypoint)} on ${short(l.diagram)}`,
  unshowed: l => `Removed ${short(l.waypoint)} from ${short(l.diagram)}`,
  unlinked: l => `Deleted the link ${short(l.link)}`,
  'changed a link': l => `Changed the link ${short(l.link)}`,
  'made a diagram': l => `Made the diagram ${short(l.diagram)}`,
  'renamed a diagram': l => `Renamed the diagram ${short(l.diagram)}`,
  'deleted a diagram': l => `Deleted the diagram ${short(l.diagram)}`,
  'set the opening diagram': l => `Made the map open on ${short(l.diagram)}`,
  'made a tour': l => `Made the tour ${short(l.tour)}`,
  'changed a tour': l => `Changed the tour ${short(l.tour)}`,
  'deleted a tour': l => `Deleted the tour ${short(l.tour)}`,
  'moved several': l => `Moved ${l.ids.length - 1} waypoints`,
  'deleted several': l => `Deleted ${l.ids.length - 1} waypoints`,
};
function stepLabel(line) {
  if (Object.hasOwn(STEP_WORDS, line.what)) return STEP_WORDS[line.what](line);
  const name = [line.waypoint, line.link, line.tour, line.diagram].find(v => isString(v) && v !== '');
  return cap(String(line.what ?? 'changed')) + (name ? ` ${short(name)}` : '');
}
// How much it touched: "1 waypoint, 3 links and 1 tour".
const KIND_WORDS = { diagram: ['diagram', 'diagrams'], waypoints: ['waypoint', 'waypoints'], appearances: ['place a waypoint is shown', 'places waypoints are shown'],
  edges: ['link', 'links'], tours: ['tour', 'tours'] };
function touchedBy(changes) {
  const records = changes.flatMap(c => c.records ?? differing(c.before && JSON.parse(c.before), c.after && JSON.parse(c.after)));
  const parts = KINDS.map(k => [records.filter(r => r.kind === k).length, KIND_WORDS[k]]).filter(([n]) => n > 0).map(([n, w]) => `${n} ${w[n === 1 ? 0 : 1]}`);
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

// Add an edit's row, and let go of the undone ones and those past HISTORY_MAX. One that changed no
// record (the same title again) is no step.
function recordEdit(db, line, files) {
  const changes = changesOf(files);
  if (changes.every(c => c.layout)) return;
  db.exec('DELETE FROM edits WHERE undone = 1');
  db.prepare('INSERT INTO edits (at, label, place, diagramId, touched, line, changes) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(new Date().toISOString(), stepLabel(line), line.diagram ?? null, line.ids?.at(-1) ?? null, touchedBy(changes), JSON.stringify(line), JSON.stringify(changes));
  db.exec(`DELETE FROM edits WHERE id NOT IN (SELECT id FROM edits ORDER BY id DESC LIMIT ${HISTORY_MAX})`);
}

// What a file is to hold as undo and redo leave it: untouched, the text it was read as.
const nowText = f => (f.deleted ? null : f.exact ?? (f.touched ? render(f.file) : f.text));

// A record named for a refusal.
function recordName(kind, r, files) {
  return kind === 'waypoints' ? quote(r.label) : kind === 'edges' ? `the link ${quote(linkName(files, r))}`
    : kind === 'tours' ? `the tour ${quote(r.name)}` : kind === 'diagram' ? `the diagram ${quote(r.name)}`
    : `${quote(titleOf(files, r.waypointId))} on ${quote(diagramNameOf(files, r.diagramId))}`;
}

// Put one edit's records in the files as they were before it ('before') or after it ('after').
function applyStep(files, step, to) {
  const from = to === 'before' ? 'after' : 'before';
  const live = files.filter(f => !f.deleted);
  const refuse = (kind, expected, found) => {
    const what = found === null ? 'has been deleted since' : expected === null ? 'is already there' : 'has changed since';
    throw new HttpError(409, `Couldn't ${to === 'before' ? 'undo' : 'redo'}: ${recordName(kind, JSON.parse(found ?? expected), live)} ${what} (${step.label}). Nothing was changed.`);
  };
  for (const c of step.changes) {
    const f = files.find(x => x.name === c.file), there = f && !f.deleted;
    if (c.records) {
      for (const r of c.records) {
        const found = there ? recordText(recordsOf(f.file, r.kind).find(x => r.kind === 'diagram' || keyOf(x) === r.key)) : null;
        if (there && found === r[to]) continue;
        if (!there || found !== r[from]) refuse(r.kind, r[from] ?? (there ? null : r[to]), found);
        setRecord(f.file, r.kind, r.key, r[to]);
        f.exact = undefined;
        f.touched = true;
      }
      continue;
    }
    const found = there ? nowText(f) : null;
    if (found === c[to]) continue;
    if (found !== c[from]) {
      if (c.layout) continue;
      const was = c[from] && JSON.parse(c[from]), now = found && JSON.parse(found);
      const other = differing(was, now);
      // The same records laid out another way are as that edit left them.
      if (!was || !now) refuse('diagram', recordText(was?.diagram), recordText(now?.diagram));
      if (other.length) refuse(other[0].kind, other[0].before, other[0].after);
    }
    if (c[to] === null) { f.deleted = true; continue; }
    const g = f ?? { name: c.file, text: '' };
    if (!f) files.push(g);
    Object.assign(g, { file: JSON.parse(c[to]), exact: c[to], deleted: false });
    for (const k of ['waypoints', 'appearances', 'edges']) g.file[k] ??= [];
  }
}

// undo and redo: the steps asked for, all or none.
function travel(route, { id: until, count }, request) {
  need(until === undefined || Number.isInteger(until), 'id must be a number');
  need(count === undefined || Number.isInteger(count), 'count must be a number');
  const undoing = route === 'undo';
  if (sqlite && !fs.existsSync(path.join(mapDir, HISTORY))) throw new HttpError(409, `There is nothing to ${route}.`);
  const { steps, lines, written, diagramId } = withHistory(use => {
    const cannot = () => new HttpError(409, `Couldn't ${route}: the history isn't available (${historyProblem}). Nothing was changed.`);
    let steps = [];
    if (!use(db => {
      const where = `undone = ${undoing ? 0 : 1}${until === undefined ? '' : ` AND id ${undoing ? '>=' : '<='} ?`}`;
      steps = db.prepare(`SELECT id, label, line, changes FROM edits WHERE ${where} ORDER BY id ${undoing ? 'DESC' : 'ASC'}${until === undefined ? ' LIMIT 1' : ''}`)
        .all(...(until === undefined ? [] : [until])).map(s => ({ ...s, line: JSON.parse(s.line), changes: JSON.parse(s.changes) }));
    })) throw cannot();
    if (until === undefined && steps.length === 0) throw new HttpError(409, `There is nothing to ${route}.`);
    if (until !== undefined && (steps.at(-1)?.id !== until || (count !== undefined && steps.length !== count)))
      throw new HttpError(409, `Couldn't ${route}: the list of edits has changed. Nothing was changed; pick again.`);
    const files = readFiles();
    for (const step of steps) applyStep(files, step, undoing ? 'before' : 'after');
    const mark = db => { const set = db.prepare('UPDATE edits SET undone = ? WHERE id = ?'); for (const s of steps) set.run(undoing ? 1 : 0, s.id); };
    if (!use(mark)) throw cannot();
    const written = writeChanged(files, nowText);
    // Where to look: the last step's diagram, or one it changed, if it is in the map now.
    const last = steps.at(-1);
    const here = [last.line.ids?.at(-1), ...last.changes.map(c => c.file.slice(0, -5))];
    const diagramId = here.find(d => files.some(f => !f.deleted && f.file.diagram?.id === d)) ?? null;
    return { steps, written, diagramId, lines: steps.map(({ line: { diagram, what, ...rest } }) => ({ diagram, what: undoing ? 'undid' : 'redid', edit: what, ...rest })) };
  });
  for (const line of lines) journal(line);
  log('write', route, { id: request, steps: steps.length, ids: lines.flatMap(l => l.ids ?? []).slice(0, 20), files: written.length ? written : 'none' });
  return { steps: steps.map(({ id, label }) => ({ id, label })), diagramId };
}

// The history for the viewer's list, newest first. Reading it makes no database.
function historyList() {
  if (sqlite && !fs.existsSync(path.join(mapDir, HISTORY))) return { available: true, steps: [] };
  const db = openHistory();
  try {
    if (db) return { available: true, steps: db.prepare('SELECT id, at, label, place, diagramId, touched, undone FROM edits ORDER BY id DESC').all()
      .map(s => ({ ...s, undone: s.undone === 1 })) };
  } catch (e) { historyFailed(e); } finally { try { db?.close(); } catch { /* closed */ } }
  return { available: false, why: historyProblem, steps: [] };
}

// Read the map, apply one write, write the files it changed and the edit's row in the history,
// journal it, and log what it changed: the route, the request, the record ids and the files,
// never the words.
function apply(route, body, id) {
  const { line, reply, written, kept } = withHistory(use => {
    const files = readFiles();
    const { journal: line, reply } = ROUTES[route](files, body);
    use(db => recordEdit(db, line, files));
    return { line, reply, written: writeChanged(files) };
  });
  journal(line);
  log('write', route, { id, ids: line.ids, files: written.length ? written : 'none',
    removed: reply?.removed ? Object.values(reply.removed).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0) : undefined, undoable: kept ? undefined : false });
  return { ...reply, ...(kept ? {} : { undoable: false }) };
}

let queue = Promise.resolve(); // writes run one at a time, read-modify-write
const enqueue = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

// The journal tells us which names to feature first. Only differences from
// HEAD count: the journal also contains edits since undone or committed.
const git = promisify(execFile);
const gitRead = async (...args) => (await git('git', ['--no-optional-locks', ...args],
  { cwd: mapDir, timeout: 3000, maxBuffer: 8 * 1024 * 1024 })).stdout;

// One line per change, the records newest first: what was done, then to what ("moved: First"),
// with before → after in brackets where a value is short (a type, a label, a symbol, a line, a
// stop count) and the size where it is long (a description). A record changed in several ways has
// a line for each. Jon (Dec 14, of "Edited waypoints — “…”, “…”"): "I don't have enough
// information here to know what I would be committing"; (Dec 18) "put the verb first, then the thing".
const quote = v => `“${v ?? ''}”`;
const words = v => String(v ?? '').trim().split(/\s+/).filter(Boolean).length;
const cap = v => v ? v[0].toUpperCase() + v.slice(1) : 'None';
// The lines for one changed record, `thing` being its name.
function describeChange(key, a, b, files, thing) {
  const lines = [];
  const say = (did, detail) => lines.push(`${did}: ${thing}${detail ? ` (${detail})` : ''}`);
  const differs = k => !isDeepStrictEqual(a[k], b[k]);
  const attached = differs('sourceHandle') || differs('targetHandle');
  if (attached) say('re-attached');
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!differs(k) || ['updatedAt', 'createdAt', 'sourceHandle', 'targetHandle'].includes(k)) continue;
    if (k === 'position') say('moved');
    else if (k === 'description') say('described', `${words(a[k])} → ${words(b[k])} words`);
    else if (k === 'label' && key === 'edges') {
      if (!a[k]) say('labelled', quote(b[k]));
      else if (!b[k]) say('removed the label', `was ${quote(a[k])}`);
      else say('relabelled', `${quote(a[k])} → ${quote(b[k])}`);
    }
    else if (k === 'label') say('retitled', `was ${quote(a[k])}`);
    else if (k === 'name') say('renamed', `was ${quote(a[k])}`);
    else if (k === 'type') say('retyped', `${a[k]} → ${b[k]}`);
    else if (k === 'crossedOut') say(b[k] ? 'crossed out' : 'removed the X');
    else if (k === 'showDescription') say(b[k] ? 'description shown on the box' : 'description hidden from the box');
    else if (k === 'opensDiagramId') {
      if (b[k]) say('set a door', `opens ${quote(diagramNameOf(files, b[k]))}`);
      else say('removed the door', `opened ${quote(diagramNameOf(files, a[k]))}`);
    }
    else if (k === 'startMarker' || k === 'endMarker') say(`changed the ${k === 'startMarker' ? 'start' : 'end'} symbol`, `${cap(a[k])} → ${cap(b[k])}`);
    else if (k === 'lineStyle') say('changed the line', `${cap(a[k] ?? 'solid')} → ${cap(b[k] ?? 'solid')}`);
    else if (k === 'source' || k === 'target') say(`moved the ${k === 'source' ? 'start' : 'end'}`, `${quote(titleOf(files, a[k]))} → ${quote(titleOf(files, b[k]))}`);
    else if (k === 'handlesDiagramId') { if (!attached) say(b[k] ? 'attached by hand' : 'freed', b[k] ? '' : 'no longer attached by hand'); }
    else if (k === 'stops') {
      const was = (a[k] ?? []).map(x => x.waypointId), now = (b[k] ?? []).map(x => x.waypointId);
      const added = now.filter(id => !was.includes(id)).map(id => '+ ' + quote(titleOf(files, id)));
      const gone = was.filter(id => !now.includes(id)).map(id => '− ' + quote(titleOf(files, id)));
      const named = [...added, ...gone];
      if (named.length) say('changed the stops', `${was.length} → ${now.length}: ${named.slice(0, 3).join(', ')}${named.length > 3 ? ', …' : ''}`);
      else say('reordered the stops');
    }
    else say(`changed ${k}`);
  }
  return lines.length ? lines : [`edited: ${thing}`];
}
const diagramNameOf = (files, id) => files.find(f => f.file?.diagram?.id === id)?.file.diagram.name ?? id;

function describeDiagram(before, after, files, recent) {
  const name = (after ?? before).diagram.name;
  if (!after) return { name, text: `removed: diagram ${name}`, changes: 1 };
  const rows = [];
  const records = rows => new Map((rows ?? []).map(r => [r.id ?? r.waypointId, r]));
  for (const [key, kind] of [['waypoints', 'waypoint'], ['edges', 'link'], ['tours', 'tour'], ['appearances', 'appearance']]) {
    const old = records(before?.[key]), now = records(after[key]);
    for (const id of new Set([...old.keys(), ...now.keys()])) {
      const a = old.get(id), b = now.get(id);
      if (isDeepStrictEqual(a, b)) continue;
      const r = b ?? a;
      const name = key === 'edges' ? linkName(files, r) : key === 'appearances' ? titleOf(files, id) : r.label ?? r.name;
      const thing = key === 'waypoints' ? name : `${kind} ${name}`;
      const lines = !a ? [`added: ${thing}${key === 'waypoints' ? ` (${r.type})` : key === 'tours' ? ` (${(r.stops ?? []).length} stops)` : ''}`]
        : !b ? [`removed: ${thing}`]
        : describeChange(key, a, b, files, thing);
      for (const line of lines) rows.push({ line, rank: recent.get(id) ?? -1 });
    }
  }
  // The opening diagram, set or unset here: a line of its own (the mark is on the diagram's record).
  const opens = d => d?.diagram?.opensMap === true;
  if (opens(before) !== opens(after)) rows.push({ line: `${opens(after) ? 'set' : 'unset'} the opening diagram: ${name}`, rank: Infinity });
  const title = !before ? `added: diagram ${name}`
    : before.diagram.name !== name ? `renamed: diagram ${name} (was “${before.diagram.name}”)`
    : rows.length ? name : `updated: file for ${name}`;
  rows.sort((a, b) => b.rank - a.rank);
  const lines = [title, ...rows.slice(0, 12).map(r => `• ${r.line}`)];
  if (rows.length > 12) lines.push(`… and ${rows.length - 12} more`);
  return { name, text: lines.join('\n'), changes: Math.max(1, rows.length + (title === name ? 0 : 1)) };
}

// Where a commit would go, and a digest of what it would hold: no branch, no digest.
async function commitTarget() {
  const head = await gitRead('rev-parse', '-q', '--verify', 'HEAD').catch(() => '');
  const branch = (await gitRead('symbolic-ref', '-q', '--short', 'HEAD').catch(() => '')).trim();
  const repo = path.basename((await gitRead('rev-parse', '--show-toplevel')).trim());
  const hash = createHash('sha256').update(`${head}\0${branch}`);
  for (const name of fs.readdirSync(mapDir).filter(n => n.endsWith('.json')).sort())
    hash.update(`\0${name}\0`).update(fs.readFileSync(path.join(mapDir, name)));
  return { repo, branch, digest: hash.digest('hex') };
}

async function commitReview() {
  let entries = [];
  const warnings = [];
  try {
    entries = fs.readFileSync(path.join(mapDir, '.journal.jsonl'), 'utf8')
      .split('\n').filter(Boolean).map(line => JSON.parse(line)).filter(e => e?.ids?.length && e.what);
  } catch (e) {
    if (e.code !== 'ENOENT') warnings.push('The local edit journal could not be read.');
  }
  const recent = new Map(entries.flatMap((e, i) => e.ids.slice(0, -1).map(id => [id, i])));   // the last id is the diagram's
  const result = { ok: true, journaled: entries.length > 0, clean: false };
  try {
    const target = await commitTarget();   // before the comparison, so a change during it counts as later
    // -z gives unquoted paths relative to the repository root. Restrict
    // both the status query and every file read to this map's own folder.
    const status = await gitRead('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all', '--', ':(glob)*.json');
    const changed = new Map();
    for (const row of status.split('\0').filter(Boolean)) {
      const name = path.basename(row.slice(3));
      if (!changed.has(name)) changed.set(name, row[0]);
    }
    result.clean = changed.size === 0;
    const files = readFiles();
    const pairs = [];
    for (const [name, flag] of changed) {
      const before = flag === '?' || flag === 'A' ? null : JSON.parse(await gitRead('show', 'HEAD:./' + name));
      const after = files.find(f => f.name === name)?.file;
      if (before || after) pairs.push({ before, after });
    }
    // Include names of removed targets when describing links and appearances.
    for (const { before } of pairs) if (before) files.push({ file: before });
    const diagrams = pairs.map(({ before, after }) => describeDiagram(before, after, files, recent));
    result.summary = result.clean ? 'No map changes to commit.' : diagrams.map(d => d.text).join('\n\n') || 'The staging area has changed.';
    if (!result.clean && !target.branch) warnings.push(`No branch is checked out in ${target.repo}, so a commit could be lost. Check out a branch first.`);
    else if (!result.clean) {
      const n = diagrams.reduce((sum, d) => sum + d.changes, 0);
      result.subject = `Map: ${diagrams.length === 1 ? diagrams[0].name : `${diagrams.length} diagrams`} (${n} change${n === 1 ? '' : 's'})`;
      Object.assign(result, target);
    }
  } catch {
    result.clean = false;
    warnings.push('Could not compare this map with Git.');
    result.summary = entries.length ? 'Recent journal entries may include earlier edits.\n' + entries.slice(-5)
      .map(e => { const thing = e.waypoint ?? e.link ?? e.tour; return `• ${e.what}: ${thing ? `${thing} (${e.diagram})` : e.diagram}`; }).join('\n')
      : 'No change summary is available.';
  }
  if (warnings.length) result.warning = warnings.join(' ');
  return result;
}

// A title can read "fixes #4", which would close that issue when the commit is pushed.
const noClosing = text => text.replace(/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)(:?\s+)(?=(?:[\w.-]+\/[\w.-]+)?#\d|https?:\/\/\S+\/issues\/\d)/gi, '$1$2issue ');

// THE COMMIT (above). `git commit -- <paths>` takes the map's files alone and leaves the rest of
// the index; a file new to git has to be added first, and is taken out again if the commit fails.
async function commitMap({ digest }, id) {
  need(isString(digest) && digest !== '', 'digest must be a string');
  const review = await commitReview();
  if (review.clean) throw new HttpError(409, 'There are no map changes to commit.');
  if (!review.digest) throw new HttpError(409, review.warning ?? 'Could not compare this map with Git.');
  if (digest !== review.digest) throw Object.assign(new HttpError(409, 'The map changed after the review.'), { stale: true });
  const run = (...args) => git('git', args, { cwd: mapDir, timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  const fresh = (await gitRead('ls-files', '-z', '--others', '--exclude-standard', '--', ':(glob)*.json', '.gitignore')).split('\0').filter(Boolean);
  const ignoreFile = fresh.includes('.gitignore') || (await gitRead('ls-files', '--', '.gitignore')) !== '' ? ['.gitignore'] : [];
  try {
    if (fresh.length) await run('--literal-pathspecs', 'add', '--', ...fresh);
    await run('commit', '--cleanup=whitespace', '-m', noClosing(review.subject), '-m', noClosing(review.summary), '--', ':(glob)*.json', ...ignoreFile);
  } catch (e) {
    if (fresh.length) await run('--literal-pathspecs', 'rm', '--cached', '-q', '--ignore-unmatch', '--', ...fresh).catch(() => {});
    throw new HttpError(409, e.killed ? 'git took longer than two minutes, and was stopped.'
      : String(e.stderr || e.stdout || e.message).trim().slice(-1500));
  }
  const sha = (await gitRead('rev-parse', '--short', 'HEAD')).trim();
  const journalFile = path.join(mapDir, '.journal.jsonl');
  if (fs.existsSync(journalFile)) fs.writeFileSync(journalFile, '');
  const files = (await gitRead('show', '--name-only', '--format=', 'HEAD')).trim().split('\n').length;
  log('write', 'commit', { id, sha, repo: review.repo, branch: review.branch, files });
  return { sha, repo: review.repo, branch: review.branch };
}

// An answer. A refusal's reason is kept on the response for its log line.
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  if (status >= 400) {
    let why = body;
    try { why = JSON.parse(body).error ?? body; } catch { /* plain text */ }
    res.logError = String(why);
  }
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const route = url.pathname.startsWith('/declare/api/') ? url.pathname.slice('/declare/api/'.length) : null;
  // Every request under /declare/api/ is an entry line as it arrives and an exit line, with the
  // same id, when its answer has gone (a refusal adds a [refuse] line before the exit). An entry
  // with no exit is a request the server died or hung in. The ping and api/log are quiet: their
  // lines are written only when they fail, entry and exit together.
  const id = route === null ? 0 : ++requests;
  const quiet = route === 'ping' || (route === 'log' && req.method === 'POST');
  const entry = () => log('route', 'request', { phase: 'entry', id, method: req.method, path: url.pathname });
  if (route !== null) {
    const start = Date.now();
    if (!quiet) entry();
    res.on('close', () => {
      const status = res.statusCode, failed = status >= 400 || !res.writableFinished;
      if (quiet && !failed) return;
      if (quiet) entry();
      if (status >= 400) log('refuse', route, { id, status, error: res.logError, ids: res.logIds?.length ? res.logIds : undefined });
      log('route', 'request', { phase: 'exit', id, status, ms: Date.now() - start, aborted: res.writableFinished ? undefined : true });
    });
  }
  if (req.method === 'POST' && route !== null) {
    if (!['log', 'commit', 'undo', 'redo'].includes(route) && !Object.hasOwn(ROUTES, route)) return send(res, 404, JSON.stringify({ ok: false, error: `no route "${route}"` }));
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(raw); } catch { return send(res, 400, JSON.stringify({ ok: false, error: 'invalid JSON' })); }
      // A line from the viewer: into the log, nowhere else.
      if (route === 'log') {
        const { line, error } = viewerLine(body);
        if (error) return send(res, 400, JSON.stringify({ ok: false, error }));
        log(...line);
        return send(res, 200, '{"ok":true}');
      }
      res.logIds = idsOf(body);
      enqueue(async () => { const before = changedAt(); const reply = route === 'commit' ? await commitMap(body ?? {}, id) : route === 'undo' || route === 'redo' ? travel(route, body ?? {}, id) : apply(route, body ?? {}, id); return { ...reply, before, changed: changedAt() }; })
        .then(reply => send(res, 200, JSON.stringify({ ok: true, ...reply })))
        .catch(e => send(res, e.status ?? 500, JSON.stringify({ ok: false, error: e.message, stale: e.stale })));
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '{"ok":false,"error":"method not allowed"}');
  // An answer means the viewer's edits to this map can be saved here; asked again every
  // few seconds, `changed` says whether the map has changed since. Not logged unless it fails.
  if (route === 'ping') {
    try {
      const changed = changedAt();
      return mapStatus(dirty => send(res, 200, JSON.stringify({ ok: true, map: mapName, changed, dirty })));
    }
    catch (e) { return send(res, 500, JSON.stringify({ ok: false, error: e.message })); }
  }
  if (route === 'commit-review') {
    return queue.then(commitReview).then(review => send(res, 200, JSON.stringify(review)))
      .catch(() => send(res, 500, JSON.stringify({ ok: false, error: 'Could not review the map.' })));
  }
  if (route === 'history') {
    return queue.then(historyList).then(list => send(res, 200, JSON.stringify({ ok: true, ...list })))
      .catch(e => send(res, 500, JSON.stringify({ ok: false, error: e.message })));
  }
  // Every diagram in the map folder, so the viewer can load those no door reaches.
  if (route === 'diagrams') {
    try {
      const diagrams = fs.readdirSync(mapDir).filter(n => n.endsWith('.json') && !n.startsWith('.')).sort().map(n => n.slice(0, -5));
      return send(res, 200, JSON.stringify({ ok: true, map: mapName, diagrams }));
    } catch (e) { return send(res, 500, JSON.stringify({ ok: false, error: e.message })); }
  }
  if (route !== null) return send(res, 404, JSON.stringify({ ok: false, error: `no route "${route}"` }));
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad path', TYPES['.txt']); }
  // /declare-engine/… is the local Declare checkout (THE ENGINE): its served folders only.
  if (p === '/declare-engine/service-worker.js' && localEngine()) return send(res, 200, NO_WORKER, TYPES['.js']);
  if (p.startsWith('/declare-engine/')) {
    const parts = p.slice('/declare-engine/'.length).split('/');
    const file = path.join(engineHome, ...parts);
    if (!localEngine() || !ENGINE_DIRS.includes(parts[0]) || parts.some(s => s === '' || s.startsWith('.')) ||
        !file.startsWith(engineHome + path.sep)) return send(res, 403, 'forbidden', TYPES['.txt']);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', TYPES['.txt']);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file).pipe(res);
  }
  // /maps/<map>/… is the map folder, wherever it is; anything else is the repo. Each
  // stays inside its own folder.
  const inMap = p.startsWith(`/maps/${mapName}/`);
  const top = inMap ? mapDir : root;
  let file = inMap ? path.join(mapDir, p.slice(`/maps/${mapName}/`.length)) : path.join(root, p);
  if (file !== top && !file.startsWith(top + path.sep)) return send(res, 403, 'forbidden', TYPES['.txt']);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!sourceOnly && file === path.join(root, 'declare/index.html')) {
    const page = localEnginePage() ?? compiledPage();
    if (page) return send(res, 200, page, TYPES['.html']);
  }
  if (!fs.existsSync(file)) return send(res, 404, 'not found', TYPES['.txt']);
  // A map's history is nobody's to fetch, by any spelling of its name a file system takes.
  if ([file, fs.realpathSync.native(file)].some(f => path.basename(f).toLowerCase().startsWith(HISTORY))) return send(res, 403, 'forbidden', TYPES['.txt']);
  const ext = path.extname(file);
  const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream' };
  if (ext === '.json') headers['Cache-Control'] = 'no-store';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', function () {
  const { port } = this.address(); // report the OS-assigned port for --port 0
  const where = path.relative(root, mapDir);
  const page = `http://127.0.0.1:${port}/declare/` + (mapName === 'architecture' ? '' : `?map=${encodeURIComponent(mapName)}`);
  const engine = localEngine() ? { engine: engineHome, built: fs.statSync(engineBoot).mtime.toISOString() }
    : { engine: !sourceOnly && compiledPage() ? 'compiled' : 'published' };
  log('server', 'start', { port, map: mapName, dir: mapDir, pid: process.pid, node: process.version, ...engine });
  console.log(`Declare viewer: ${page}  (map: ${where.startsWith('..') || path.isAbsolute(where) ? mapDir : where || '.'})`);
  console.log(engine.built ? `Declare engine: ${engineHome}  (bundles built ${engine.built})` : `Declare engine: ${engine.engine}`);
});
