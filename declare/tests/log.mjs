// What the viewer tells server.mjs's log (POST api/log { category, op, fields }; README's "Log
// vocabulary"), only where the map can be saved:
//   view-only (no ping), nothing is sent, not even a page error;
//   editable, one [viewer] op=boot line first: the map, the engine's version, the window;
//   a write refused with a 4xx sends one op=write-failed naming the route and why, and the
//   message line says "Not saved: <the server's reason>"; a reply of 200 with { ok: false } is a failure too, and sends one;
//   no answer says "Not saved. The server didn't answer."; a 404 `no route` says the server is older
//   than the page, and that stays after a write that works (the other messages clear);
//   uncaught errors and unhandled rejections (op=uncaught, op=rejection) are sent, at most 20 a
//   page load, a budget of their own, so failed writes are still told after it is spent;
//   each try at a link's end sends op=link-grab and op=link-drop, and a press that just misses the
//   ring op=link-miss;
//   an api/log that fails is not reported again, so logging can't loop.
// ([reload] lines: live.mjs.)
// The page's requests to api/ping, retitle, describe and log are answered here (Chrome's Fetch
// domain); the rest go to the stubs.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/log.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';
const title = "app.card.body.content.title";

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  let pingOk = false;
  let logStatus = 200;
  let setTypeMode = "ok";                // what api/set-type does: ok (the stub), older (404 no route), silent (no answer)
  const logs = [];                       // the bodies the page sent to api/log, in order
  const cdp = await page.target().createCDPSession();
  const answer = (requestId, status, body) => cdp.send("Fetch.fulfillRequest", { requestId, responseCode: status,
    responseHeaders: [{ name: "Content-Type", value: "application/json" }, { name: "Cache-Control", value: "no-store" }],
    body: Buffer.from(JSON.stringify(body)).toString("base64") });
  cdp.on("Fetch.requestPaused", (ev) => {
    const url = ev.request.url;
    if (url.endsWith("/declare/api/ping")) return pingOk ? answer(ev.requestId, 200, { ok: true }) : answer(ev.requestId, 404, { ok: false });
    if (url.endsWith("/declare/api/retitle")) return answer(ev.requestId, 400, { ok: false, error: "label must be a non-empty string" });
    if (url.endsWith("/declare/api/describe")) return answer(ev.requestId, 200, { ok: false, error: "the disk is full" });
    if (url.endsWith("/declare/api/set-type") && setTypeMode == "older") return answer(ev.requestId, 404, { ok: false, error: 'no route "set-type"' });
    if (url.endsWith("/declare/api/set-type") && setTypeMode == "silent") return cdp.send("Fetch.failRequest", { requestId: ev.requestId, errorReason: "ConnectionRefused" });
    if (url.endsWith("/declare/api/log")) {
      logs.push(JSON.parse(ev.request.postData ?? "null"));
      return answer(ev.requestId, logStatus, logStatus == 200 ? { ok: true } : { ok: false, error: "no" });
    }
    return cdp.send("Fetch.continueRequest", { requestId: ev.requestId });
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/*" }] });
  // The window's error and unhandledrejection events, as the browser fires them for an uncaught
  // error or rejection. Dispatched rather than thrown: verify fails a run on any real uncaught
  // error, by design. (The end-to-end check against server.mjs throws real ones.)
  const boom = (n, kind) => page.evaluate(({ n, kind }) => {
    for (let i = 0; i < n; i++) {
      if (kind == "throw") {
        const error = new Error("boom " + i);
        window.dispatchEvent(new ErrorEvent("error", { message: "Uncaught Error: boom " + i, filename: location.href, lineno: 7, colno: 3, error }));
      } else {
        const reason = new Error("rejected " + i);
        window.dispatchEvent(new PromiseRejectionEvent("unhandledrejection", { promise: Promise.resolve(), reason }));
      }
    }
  }, { n, kind });
  const quiet = async () => { await drive.waitReal(400); await drive.settleData(); };

  // ── View-only: a page error is not sent anywhere.
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(false);
  await boom(1, "throw");
  await quiet();
  expect(logs.length).toBe(0);

  // ── Editable: one boot line first.
  pingOk = true;
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(true);
  await quiet();
  expect(logs.length).toBe(1);
  expect(logs[0]).toMatchObject({ category: "viewer", op: "boot",
    fields: { map: "fixture", editable: true, window: "1280x800" } });
  // An address that names no diagram: the opening one, if the map was in before the ping answered.
  expect(["", "d-map"]).toContain(logs[0].fields.diagram);
  expect(typeof logs[0].fields.engine).toBe("string");
  expect(logs[0].fields.engine.length).toBeGreaterThan(0);
  const failed = () => logs.filter((l) => l.op == "write-failed");
  const errors = () => logs.filter((l) => l.op == "uncaught" || l.op == "rejection");
  // The message line at the foot is always there: no message moves the diagram, or makes the top bar taller.
  const room = () => page.evaluate(() => { const a = window.__declare.find("app"), c = a.canvas; return [a.top.height, c.y, c.height, a.foot.y + a.foot.height - a.height, c.y + c.height + a.dockHeight + a.footLine - a.height]; });
  const still = await room();
  expect([still[0], still[3], still[4]]).toEqual([32, 0, 0]);
  expect(await drive.read("app.foot.height")).toBe(28);
  await expect.text("app.foot.line", "Double-click the diagram to add a waypoint");

  // A refused write: one line, the route and why; the message line says Not saved.
  await drive.click(podcast);
  await drive.settleMotion();
  await drive.selectAll(title);
  await drive.type("Refused");
  await drive.key("Enter");
  await quiet();
  expect(failed()).toEqual([{ category: "viewer", op: "write-failed",
    fields: { route: "retitle", why: "rejected 400: label must be a non-empty string" } }]);
  await expect.visible('app.foot."Not saved: label must be a non-empty string"');

  // A 200 that says { ok: false } is a failure too.
  await drive.call("app", "describe", "w-1796923299565-zggpbh", "Some words");
  await quiet();
  expect(failed().length).toBe(2);
  expect(failed()[1].fields).toEqual({ route: "describe", why: "ok: false: the disk is full" });
  expect(await drive.read("app.save.failed")).toBe(true);
  expect(await drive.read("app.save.failure")).toBe("the disk is full");
  expect(await drive.read("app.save.message")).toBe("Not saved: the disk is full");
  // One thing is said at a time, the red one first; what just happened waits behind it.
  await page.evaluate(() => window.__declare.find("app").notice.say("Something happened"));
  await drive.settleMotion();
  await expect.text("app.foot.alert", "Not saved: the disk is full");
  await expect.hidden("app.foot.line");
  expect(await room()).toEqual(still);

  // A write that works afterwards sends nothing, and the bar says nothing (only a failed write is said there).
  const n = logs.length;
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Risk");
  await quiet();
  expect(logs.length).toBe(n);
  expect(await drive.read("app.save.failed")).toBe(false);
  expect(await drive.read("app.save.message")).toBe("");
  await expect.hidden("app.foot.alert");
  await expect.text("app.foot.line", "Something happened");
  await drive.call("app.notice", "close");
  await drive.settleMotion();
  await expect.text("app.foot.line", "Double-click the diagram to add a waypoint");

  // No answer: the server didn't answer. It clears at the next write that works.
  setTypeMode = "silent";
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Goal");
  await quiet();
  expect(await drive.read("app.save.message")).toBe("Not saved. The server didn't answer.");
  setTypeMode = "ok";
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Test");
  await quiet();
  expect(await drive.read("app.save.message")).toBe("");

  // An action the server doesn't know: it is older than the page. That stays after a write that works.
  const older = "Not saved. The server is older than this page: restart it, then reload.";
  setTypeMode = "older";
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Goal");
  await quiet();
  expect(await drive.read("app.save.message")).toBe(older);
  expect(await drive.read("app.save.older")).toBe(true);
  setTypeMode = "ok";
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Test");
  await quiet();
  expect(await drive.read("app.save.failed")).toBe(false);
  expect(await drive.read("app.save.message")).toBe(older);
  await expect.visible(`app.foot."${older}"`);
  // In a narrow window it wraps, and the line grows upward for all of it; the diagram stays. A hint is
  // cut to the line. The top bar keeps its height, whatever the trail's length.
  const wide = page.viewport();
  await page.setViewport({ width: 400, height: 800 });
  await drive.settleMotion();
  const red = await room();
  expect(await drive.read("app.foot.alert.height")).toBeGreaterThan(28);
  expect((await drive.read("app.foot.height")) >= (await drive.read("app.foot.alert.height"))).toBe(true);
  expect(await drive.read("app.foot.alert.truncated")).toBe(false);
  expect([red[0], red[3], red[4]]).toEqual([32, 0, 0]);
  await page.evaluate(() => { const a = window.__declare.find("app"); a.save.older = false; a.save.clear(); a.atlas.set(["files", a.files.findIndex((f) => f.diagram.id == "d-map"), "diagram", "name"], "A diagram with a name so long that it leaves no room at all for anything beside it"); });
  await drive.settleMotion();
  expect(await drive.read("app.save.message")).toBe("");
  expect(await room()).toEqual(red);
  expect([await drive.read("app.foot.height"), await drive.read("app.foot.line.truncated")]).toEqual([28, true]);
  await page.setViewport(wide);
  await drive.settleMotion();

  // Uncaught errors and unhandled rejections: sent, each with where it came from, 20 at most.
  await boom(1, "reject");
  await boom(1, "throw");
  await quiet();
  expect(errors().length).toBe(2);
  expect(errors()[0].op).toBe("rejection");
  expect(errors()[0].fields.message).toBe("rejected 0");
  expect(errors()[1].op).toBe("uncaught");
  expect(errors()[1].fields.message).toBe("Uncaught Error: boom 0");
  expect(errors()[1].fields.where).toMatch(/:7:3$/);
  await boom(30, "throw");
  await quiet();
  await quiet();
  expect(errors().length).toBe(20);
  expect(await drive.read("app.logger.pageErrors")).toBe(20);
  // The error budget is its own: a failed write still has room.
  await drive.selectAll(title);
  await drive.type("Refused once more");
  await drive.key("Enter");
  await quiet();
  expect(failed().length).toBe(5);   // two more from the silent and older writes above

  // A try at a link's end: a line for the press that takes the ring, and one for the drop, saying where
  // it went or why nowhere; a press that just misses the ring is a line too. Pointer and keys are real.
  await drive.key("Escape");
  await drive.key("Escape");
  await drive.settleMotion();
  const tries = () => logs.filter((l) => l.op.startsWith("link-"));
  const LINK = await page.evaluate(() => {
    const a = window.__declare.find("app"), e = a.shown.value.edges.find((e) => a.isHome(e.source) && a.isHome(e.target));
    a.selectLink(a.canvas.edgeById(e.id));
    return e.id;
  });
  await drive.settleMotion();
  const spots = () => page.evaluate((id) => {
    const a = window.__declare.find("app"), c = a.canvas, z = c.zoom, k = c.edgeById(id), at = (x, y) => [c.x + c.panX + x * z, c.y + c.panY + y * z], b = k.to;
    const up = (xy) => { let v = a.viewAt(...xy); while (v && !v.nodeId) v = v.parent; return v; };
    const free = a.ports.filter((n) => n != k.toPort).map((n) => [n, b.port(n)]).find(([, p]) => { const v = up(at(p.x, p.y)); return v == null || v == b; });
    let empty = null;
    for (let y = c.y + 70; y < c.y + c.height - 20 && !empty; y += 12) for (let x = c.x + 20; x < c.x + c.width - 20 && !empty; x += 12)
      if (a.whatIsAt(x, y) == "diagram" && a.boxesShown().every((v) => { const [l, t] = at(v.x, v.y); return x < l - 30 || x > l + v.width * z + 30 || y < t - 30 || y > t + v.height * z + 30; })) empty = [x, y];
    const other = a.boxesShown().find((v) => v != k.from && v != k.to && a.isHome(v.nodeId) && up(at(v.x + v.width / 2, v.y + v.height / 2)) == v), mid = (v) => at(v.x + v.width / 2, v.y + v.height / 2);
    return { on: a.selected == k, ring: at(k.endGrip.attachment.x, k.endGrip.attachment.y), from: k.toPort, box: b.nodeId, point: [free[0], at(free[1].x, free[1].y)], inside: mid(b), source: [k.from.nodeId, mid(k.from)], other: [other.nodeId, mid(other)], empty, z };
  }, LINK);
  const go = async (to, cancel = false) => {
    const n = tries().length, s = await spots();
    expect(s.on).toBe(true);
    await page.mouse.move(...s.ring);
    await page.mouse.down();
    await page.mouse.move(...to(s), { steps: 6 });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await quiet();
    const got = tries().slice(n);
    expect(got.map((l) => l.op)).toEqual(["link-grab", "link-drop"]);
    expect(got[0].fields).toMatchObject({ link: LINK, end: "end", off: 0, touring: false });
    expect(got[1].fields).toMatchObject({ link: LINK, end: "end", box: s.box, from: s.from, touring: false });
    return [got[1].fields, s];
  };
  let [f, s] = await go((s) => s.empty);
  expect([f.went, f.why, f.over, f.off > 14]).toEqual(["nowhere", "empty", "none", true]);
  [f, s] = await go((s) => s.inside);
  // Anywhere on its own box, the nearest point.
  expect([f.went, f.why, f.to, f.over, f.off > 14]).toEqual(f.nearest == s.from ? ["nowhere", "same-point", undefined, s.box, true] : ["point", undefined, s.box, s.box, true]);
  [f, s] = await go((s) => s.source[1]);
  expect([f.went, f.why, f.over]).toEqual(["nowhere", "other-end", s.source[0]]);
  [f, s] = await go((s) => s.empty, true);
  expect([f.went, f.why]).toEqual(["nowhere", "canceled"]);
  [f, s] = await go((s) => s.point[1]);
  expect([f.went, f.why, f.to, f.point, f.off <= 14]).toEqual(["point", undefined, s.box, s.point[0], true]);
  [f, s] = await go((s) => s.other[1]);
  expect([f.went, f.why, f.over, f.to]).toEqual(["box", undefined, s.other[0], s.other[0]]);
  // A near miss, and a press nowhere near, which says nothing.
  s = await spots();
  const m = tries().length, miss = await page.evaluate(([x, y], z) => {
    const a = window.__declare.find("app"), r = 12 * z + 8;
    return [[x - r, y], [x + r, y], [x, y - r], [x, y + r]].find((p) => a.whatIsAt(...p) != "ring");
  }, s.ring, s.z);
  await page.mouse.click(...miss);
  await quiet();
  expect(tries().slice(m).map((l) => [l.op, l.fields.link, l.fields.end, l.fields.off > 8, typeof l.fields.got])).toEqual([["link-miss", LINK, "end", true, "string"]]);
  await page.evaluate((id) => { const a = window.__declare.find("app"); a.cardId = ""; a.selected = null; a.selectLink(a.canvas.edgeById(id)); }, LINK);
  await drive.settleMotion();
  await page.mouse.click(...(await spots()).empty);
  await quiet();
  expect(tries().length).toBe(m + 1);
  await drive.call("app", "openCard", "w-1796923299565-zggpbh");   // for its title, below
  await drive.settleMotion();

  // An api/log that fails is not reported: one failed write, one attempt, nothing after it.
  logStatus = 500;
  const before = logs.length;
  await drive.selectAll(title);
  await drive.type("Refused again");
  await drive.key("Enter");
  await quiet();
  await quiet();
  expect(logs.length).toBe(before + 1);
  expect(logs.at(-1).op).toBe("write-failed");
  expect(await drive.read("app.logger.sending")).toBe(false);
};
