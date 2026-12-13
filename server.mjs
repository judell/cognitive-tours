#!/usr/bin/env node
// A small dependency-free server for the Declare viewer: it serves the repo
// root and takes the viewer's one write, POST /declare/api/move.
//
//   node server.mjs [--map maps/studio] [--port 8300]
//
// File format: the rewrite reproduces app/lib/map-files.ts (render): one
// diagram file = { diagram, waypoints, appearances, edges, tours }, one record
// per line, records kept in the order they are already in (the file is
// already sorted), the same key order. Only the file that changed is written.
//
// EDIT JOURNAL: every write appends one line to <map folder>/.journal.jsonl
// (git-ignored through <map folder>/.gitignore, which the server creates).
// One JSON object per line, with fields, in this order:
//   at        ISO timestamp of the write
//   diagram   title (name) of the diagram that changed
//   what      the kind of edit; today "moved"
//   waypoint  (for "moved") the title of the waypoint
//   ids       [waypointId, diagramId], so a reader can find the records
// A move of the same waypoint on the same diagram within 60 s of the
// journal's last line replaces that line instead of adding one.
// This is the format map-commit-skill reads.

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

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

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

function readFiles() {
  const out = [];
  for (const name of fs.readdirSync(mapDir).filter(n => n.endsWith('.json')).sort()) {
    out.push({ name, file: JSON.parse(fs.readFileSync(path.join(mapDir, name), 'utf-8')) });
  }
  return out;
}

function writeAtomic(name, content) {
  const file = path.join(mapDir, name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

function journal(entry) {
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

function move({ diagramId, waypointId, x, y }) {
  if (typeof diagramId !== 'string' || typeof waypointId !== 'string' || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new HttpError(400, 'body must be { diagramId, waypointId, x, y } with numeric x and y');
  }
  const files = readFiles();
  const diagramFile = files.find(f => f.file.diagram?.id === diagramId);
  if (!diagramFile) throw new HttpError(404, `no diagram "${diagramId}"`);
  const home = files.find(f => (f.file.waypoints ?? []).some(w => w.id === waypointId));
  if (!home) throw new HttpError(404, `no waypoint "${waypointId}"`);
  const wp = home.file.waypoints.find(w => w.id === waypointId);
  let target, record;
  if (home === diagramFile) { target = home; record = wp; }
  else {
    target = diagramFile;
    record = (target.file.appearances ?? []).find(a => a.waypointId === waypointId && a.diagramId === diagramId);
    if (!record) throw new HttpError(404, `waypoint "${waypointId}" is not on diagram "${diagramId}"`);
  }
  record.position = { x, y };
  writeAtomic(target.name, render(target.file));
  journal({
    at: new Date().toISOString(),
    diagram: diagramFile.file.diagram.name,
    what: 'moved',
    waypoint: wp.label,
    ids: [waypointId, diagramId],
  });
}

let queue = Promise.resolve(); // writes run one at a time, read-modify-write
const enqueue = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/declare/api/move') {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(raw); } catch { return send(res, 400, JSON.stringify({ ok: false, error: 'invalid JSON' })); }
      enqueue(() => move(body ?? {}))
        .then(() => send(res, 200, JSON.stringify({ ok: true })))
        .catch(e => send(res, e.status ?? 500, JSON.stringify({ ok: false, error: e.message })));
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '{"ok":false,"error":"method not allowed"}');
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
