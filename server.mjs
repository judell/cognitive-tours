#!/usr/bin/env node
// A small dependency-free server for the Declare viewer: it serves the repo
// root and takes the viewer's writes, one route per kind of edit:
//
//   POST /declare/api/move             { diagramId, waypointId, x, y }
//   POST /declare/api/retitle          { waypointId, label }
//   POST /declare/api/describe         { waypointId, description }
//   POST /declare/api/set-type         { waypointId, type }   (type: one of app/lib/types.ts WAYPOINT_TYPES)
//   POST /declare/api/add-waypoint     { id, label, type, position: { x, y }, diagramId }
//   POST /declare/api/delete-waypoint  { waypointId }   → { ok, removed }
//   POST /declare/api/add-link         { id, source, target, sourceHandle, targetHandle }
//   POST /declare/api/delete-link      { edgeId }       → { ok, removed }
//   POST /declare/api/restore          { removed }      (what a delete answered: undo)
//   GET  /declare/api/ping             → { ok: true }   (the viewer offers editing only where this answers)
//   GET  /declare/api/diagrams         → { ok: true, diagrams: [id, …] }   (every diagram file in the
//                                        map folder, by id: its name less .json, sorted; the viewer loads
//                                        them all, not only those a door reaches)
//
//   node server.mjs [--map maps/studio] [--port 8300]
//
// Each answers { ok: true } (a delete adds `removed`) or { ok: false, error }
// with a 4xx status, and changes nothing when it refuses.
//
// File format: the rewrite reproduces app/lib/map-files.ts (render): one
// diagram file = { diagram, waypoints, appearances, edges, tours }, one record
// per line, the same key order. Records are sorted by id (appearances by
// waypoint id, then diagram id), so a new record is inserted where it sorts:
// a new waypoint in its home diagram's file, a new link in its source
// waypoint's home file. A tour's stops keep their order. Only files whose text
// changed are written, each through a temp file and a rename.
//
// Records are made as the React app's write routes make them (app/api/):
//   waypoint  { id, label, type, position, diagramId, opensDiagramId: null }
//   link      { id, source, target, sourceHandle, targetHandle }
// with ids `w-<ms>-<6 random>` and `e-<ms>-<6 random>`, made by the viewer.
//
// Deleting a waypoint takes with it everything that names it, in any file:
// its appearances, the links to and from it, and its stops in every tour.
// The answer's `removed` holds all of it ({ waypoints, appearances, edges,
// stops: [{ tourId, index, stop }] }); restore puts each back where it sorts,
// and each stop back at its index, so a delete and its restore leave the
// files byte for byte as they were.
//
// EDIT JOURNAL: every write appends one line to <map folder>/.journal.jsonl
// (git-ignored through <map folder>/.gitignore, which the server creates).
// One JSON object per line, with fields, in this order:
//   at        ISO timestamp of the write
//   diagram   title (name) of the diagram that changed (for a link, its
//             source waypoint's home)
//   what      the kind of edit: "moved", "retitled", "described", "retyped",
//             "added", "deleted", "linked", "unlinked" or "restored"
//   waypoint  for an edit to a waypoint, its title (the new one, for "retitled")
//   type      for "retyped", the waypoint's new type
//   link      for an edit to a link, "<source title> → <target title>"
//   ids       [record id, diagramId], so a reader can find the records
// An edit of the same kind to the same record within 60 s of the journal's
// last line replaces that line instead of adding one, so a run of moves or
// retitles is one line.
// This is the format the commit-map skill reads.

import { execFile } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const mapDir = path.resolve(root, arg('map', 'maps/studio'));
const port = Number(arg('port', '8300'));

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

// app/lib/types.ts HANDLE_IDS: a waypoint's twelve attachment points.
const HANDLES = ['top-left', 'top', 'top-right', 'right-top', 'right', 'right-bottom',
  'bottom-right', 'bottom', 'bottom-left', 'left-bottom', 'left', 'left-top'];
const MAP = 'd-map';
// app/lib/types.ts WAYPOINT_TYPES: the types a waypoint may have.
const WAYPOINT_TYPES = ['Goal', 'Product', 'User Need', 'Feature', 'ADR', 'Code Component', 'Operation',
  'Model', 'Data', 'Test', 'Risk', 'AI Instruction', 'Open Question', 'Deprecated', 'Group'];

// map-files.ts render(), for one file.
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

// map-files.ts's orders.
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

// Write every file whose rendering no longer matches what was read.
function writeChanged(files) {
  for (const f of files) {
    const out = render(f.file);
    if (out !== f.text) writeAtomic(f.name, out);
  }
}

function journal(fields) {
  const entry = { at: new Date().toISOString(), ...fields };
  const gi = path.join(mapDir, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, '.journal.jsonl\n');
  const jf = path.join(mapDir, '.journal.jsonl');
  let all = fs.existsSync(jf) ? fs.readFileSync(jf, 'utf-8').split('\n').filter(Boolean) : [];
  const last = all.length ? JSON.parse(all[all.length - 1]) : null;
  if (last && last.what === entry.what && JSON.stringify(last.ids) === JSON.stringify(entry.ids)
      && Date.parse(entry.at) - Date.parse(last.at) <= 60000) all.pop();
  all.push(JSON.stringify(entry));
  fs.writeFileSync(jf, all.join('\n') + '\n');
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ── Finding things ──────────────────────────────────────────────────────────

const diagramFile = (files, id) => files.find(f => f.file.diagram?.id === id) ?? null;
const homeOf = (files, waypointId) => files.find(f => f.file.waypoints.some(w => w.id === waypointId)) ?? null;
const waypointOf = (files, id) => homeOf(files, id)?.file.waypoints.find(w => w.id === id) ?? null;
const titleOf = (files, id) => waypointOf(files, id)?.label ?? id;
const linkName = (files, e) => `${titleOf(files, e.source)} → ${titleOf(files, e.target)}`;
// map-files.ts fileFor: a diagram that isn't there falls back on d-map.
const fileFor = (files, diagramId) => diagramFile(files, diagramId ?? MAP) ?? diagramFile(files, MAP);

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

function move(files, { diagramId, waypointId, x, y }) {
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
  record.position = { x, y };
  return { journal: { diagram: on.file.diagram.name, what: 'moved', waypoint: w.label, ids: [waypointId, diagramId] } };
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

// The React route (app/api/waypoints/[id]) sets the type and nothing else.
function setType(files, { waypointId, type }) {
  need(WAYPOINT_TYPES.includes(type), `type must be one of ${WAYPOINT_TYPES.join(', ')}`);
  const { home, w } = mustWaypoint(files, waypointId);
  w.type = type;
  return { journal: { diagram: home.file.diagram.name, what: 'retyped', waypoint: w.label, type, ids: [waypointId, home.file.diagram.id] } };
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

// Undo: put back what a delete answered. Waypoints first, so each link goes to
// its source's home; each stop at its old index, lowest first. A record that
// is already there is left as it is.
function restore(files, { removed }) {
  need(removed && typeof removed === 'object', 'body must be { removed }');
  const { waypoints = [], appearances = [], edges = [], stops = [] } = removed;
  need([waypoints, appearances, edges, stops].every(Array.isArray), 'removed must hold arrays');
  need(waypoints.length + edges.length > 0, 'nothing to restore');
  for (const w of waypoints) {
    need(isString(w?.id), 'a waypoint needs an id');
    if (!waypointOf(files, w.id)) insertSorted(fileFor(files, w.diagramId).file.waypoints, w, byId);
  }
  for (const a of appearances) {
    const f = diagramFile(files, a?.diagramId);
    if (f && !f.file.appearances.some(x => x.waypointId === a.waypointId && x.diagramId === a.diagramId)) {
      insertSorted(f.file.appearances, a, byAppearance);
    }
  }
  for (const e of edges) {
    need(isString(e?.id), 'a link needs an id');
    if (!files.some(f => f.file.edges.some(x => x.id === e.id))) {
      insertSorted(fileFor(files, homeOf(files, e.source)?.file.diagram.id).file.edges, e, byId);
    }
  }
  for (const s of [...stops].sort((p, q) => p.index - q.index)) {
    const t = files.flatMap(f => f.file.tours ?? []).find(x => x.id === s.tourId);
    if (t && Number.isInteger(s.index) && !t.stops.some(x => x.waypointId === s.stop?.waypointId)) {
      t.stops.splice(Math.min(s.index, t.stops.length), 0, s.stop);
    }
  }
  const w = waypoints[0];
  if (w) {
    const home = homeOf(files, w.id);
    return { journal: { diagram: home.file.diagram.name, what: 'restored', waypoint: w.label, ids: [w.id, home.file.diagram.id] } };
  }
  const e = edges[0];
  const home = files.find(f => f.file.edges.some(x => x.id === e.id));
  return { journal: { diagram: home.file.diagram.name, what: 'restored', link: linkName(files, e), ids: [e.id, home.file.diagram.id] } };
}

const ROUTES = {
  move, retitle, describe, restore, 'set-type': setType,
  'add-waypoint': addWaypoint, 'delete-waypoint': deleteWaypoint,
  'add-link': addLink, 'delete-link': deleteLink,
};

// Read the map, apply one write, write the files it changed, journal it.
function apply(route, body) {
  const files = readFiles();
  const { journal: line, reply } = ROUTES[route](files, body);
  writeChanged(files);
  journal(line);
  return reply ?? {};
}

let queue = Promise.resolve(); // writes run one at a time, read-modify-write
const enqueue = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const route = url.pathname.startsWith('/declare/api/') ? url.pathname.slice('/declare/api/'.length) : null;
  if (req.method === 'POST' && route !== null) {
    if (!Object.hasOwn(ROUTES, route)) return send(res, 404, JSON.stringify({ ok: false, error: `no route "${route}"` }));
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(raw); } catch { return send(res, 400, JSON.stringify({ ok: false, error: 'invalid JSON' })); }
      enqueue(() => apply(route, body ?? {}))
        .then(reply => send(res, 200, JSON.stringify({ ok: true, ...reply })))
        .catch(e => send(res, e.status ?? 500, JSON.stringify({ ok: false, error: e.message })));
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '{"ok":false,"error":"method not allowed"}');
  // The viewer asks this once: an answer means its edits can be saved here.
  if (url.pathname === '/declare/api/ping') return mapStatus(dirty => send(res, 200, JSON.stringify({ ok: true, dirty })));
  // Every diagram in the map folder, so the viewer can load those no door reaches.
  if (url.pathname === '/declare/api/diagrams') {
    const diagrams = fs.readdirSync(mapDir).filter(n => n.endsWith('.json') && !n.startsWith('.')).sort().map(n => n.slice(0, -5));
    return send(res, 200, JSON.stringify({ ok: true, diagrams }));
  }
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad path', TYPES['.txt']); }
  let file = path.join(root, p);
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 403, 'forbidden', TYPES['.txt']);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) return send(res, 404, 'not found', TYPES['.txt']);
  const ext = path.extname(file);
  const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream' };
  if (ext === '.json') headers['Cache-Control'] = 'no-store';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`Declare viewer: http://127.0.0.1:${port}/declare/  (map: ${path.relative(root, mapDir) || '.'})`);
});
