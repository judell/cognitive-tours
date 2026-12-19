// What the viewer tells server.mjs's log (POST api/log { category, op, fields }; README's "Log
// vocabulary"), only where the map can be saved:
//   view-only (no ping), nothing is sent, not even a page error;
//   editable, one [viewer] op=boot line first: the map, the engine's version, the window;
//   a write refused with a 4xx sends one op=write-failed naming the route and why, and the top
//   bar says "Not saved: <the server's reason>"; a reply of 200 with { ok: false } is a failure too, and sends one;
//   no answer says "Not saved. The server didn't answer."; a 404 `no route` says the server is older
//   than the page, and that stays after a write that works (the other messages clear);
//   uncaught errors and unhandled rejections (op=uncaught, op=rejection) are sent, at most 20 a
//   page load, a budget of their own, so failed writes are still told after it is spent;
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
    fields: { map: "fixture", editable: true, window: "1280x800", diagram: "" } });   // an address that names no diagram: the opening one
  expect(typeof logs[0].fields.engine).toBe("string");
  expect(logs[0].fields.engine.length).toBeGreaterThan(0);
  const failed = () => logs.filter((l) => l.op == "write-failed");
  const errors = () => logs.filter((l) => l.op == "uncaught" || l.op == "rejection");

  // A refused write: one line, the route and why; the top bar says Not saved.
  await drive.click(podcast);
  await drive.settleMotion();
  await drive.selectAll(title);
  await drive.type("Refused");
  await drive.key("Enter");
  await quiet();
  expect(failed()).toEqual([{ category: "viewer", op: "write-failed",
    fields: { route: "retitle", why: "rejected 400: label must be a non-empty string" } }]);
  await expect.visible('app.top."Not saved: label must be a non-empty string"');

  // A 200 that says { ok: false } is a failure too.
  await drive.call("app", "describe", "w-1796923299565-zggpbh", "Some words");
  await quiet();
  expect(failed().length).toBe(2);
  expect(failed()[1].fields).toEqual({ route: "describe", why: "ok: false: the disk is full" });
  expect(await drive.read("app.save.failed")).toBe(true);
  expect(await drive.read("app.save.failure")).toBe("the disk is full");
  expect(await drive.read("app.save.message")).toBe("Not saved: the disk is full");

  // A write that works afterwards sends nothing, and the bar says nothing (only a failed write is said there).
  const n = logs.length;
  await drive.call("app", "setType", "w-1796923299565-zggpbh", "Risk");
  await quiet();
  expect(logs.length).toBe(n);
  expect(await drive.read("app.save.failed")).toBe(false);
  expect(await drive.read("app.save.message")).toBe("");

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
  await expect.visible(`app.top."${older}"`);
  // In a narrow window it wraps, and the bar is tall enough for all of it.
  const wide = page.viewport();
  await page.setViewport({ width: 400, height: 800 });
  await drive.settleMotion();
  expect(await drive.read("app.top.saveSays.height")).toBeGreaterThan(32);
  expect((await drive.read("app.top.height")) >= (await drive.read("app.top.saveSays.height"))).toBe(true);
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
