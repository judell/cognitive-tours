// The toolbar's Commit reviews the saved map, then offers a handoff to the agent through
// Bram's doorway (BramDoorway.stage("commit-map", { context: { map } }), the prompt declared in
// .bram.json). With no doorway (the page not in Bram) or one that refuses, a toast says what to
// ask instead. Each outcome is one [viewer] op=doorway line for server.mjs's log. Bram itself
// isn't tested: the doorway is stubbed here. (View-only there is no Commit: readonly.mjs.)
// Requests go to stubs (stub/api/<route>).
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/commit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(true);
  const logLines = async () => (await drive.requests()).filter((r) => r.path.endsWith("/declare/api/log")).map((r) => r.body);
  const doorwayLines = async () => (await logLines()).filter((b) => b.op == "doorway");

  await expect.visible("app.tools.commit");
  expect(await drive.read("app.tools.commit.accessibilityLabel")).toBe("Commit the map");

  let report = { ok: true, clean: false, summary: "Overview\nMoved Make a podcast", journaled: true };
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", ({ requestId }) => cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify(report)).toString("base64")
  }));
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/commit-review" }] });
  const openReview = async () => {
    await drive.click("app.tools.commit");
    await drive.settleData();
    await drive.settleMotion();
    expect(await drive.read("app.review.shown")).toBe(true);
  };
  const choose = async (name) => {
    await page.getByRole("button", { name, exact: true }).click();
    await drive.wait(50);
    await drive.settleMotion();
    expect(await drive.read("app.review.shown")).toBe(false);
  };
  const ask = async () => {
    await openReview();
    await choose("Ask the agent to commit");
  };
  await openReview();
  expect(await drive.read("app.review.title")).toBe("Review map changes");
  await expect(page.getByText("Moved Make a podcast")).toBeVisible();
  await expect(page.getByText("local journal of your edits")).toBeVisible();
  await choose("Keep editing");
  expect(await doorwayLines()).toEqual([]);
  report = { ...report, journaled: false, warning: "Git unavailable." };
  await openReview();
  await expect(page.getByText("Git unavailable.")).toBeVisible();
  await expect(page.getByText("No local edit journal")).toBeVisible();
  await drive.key("Escape");
  await drive.settleMotion();
  expect(await drive.read("app.review.shown")).toBe(false);
  expect(await doorwayLines()).toEqual([]);
  report = { ...report, clean: true, warning: "" };
  await openReview();
  expect(await drive.read("app.review.canAsk")).toBe(false);
  await choose("Keep editing");
  report = { ...report, clean: false };

  // ── No doorway here: the toast says what to ask.
  expect(await page.evaluate(() => typeof window.BramDoorway)).toBe("undefined");
  await ask();
  await drive.waitReal(300);
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.doorwayOutcome")).toBe("missing");
  await expect(page.getByText("Ask Claude: commit my map")).toBeVisible();
  expect(await doorwayLines()).toEqual([{ category: "viewer", op: "doorway", fields: { prompt: "commit-map", outcome: "missing" } }]);
  await drive.call("app.toast", "close");
  await drive.settleMotion();

  // ── A doorway: stage("commit-map") with the map's folder as page data; no toast.
  await page.evaluate(() => {
    window.__staged = [];
    window.BramDoorway = { stage: (p, o) => { window.__staged.push([p, o]); return Promise.resolve({ ok: true, prompt: p }); } };
  });
  await ask();
  await drive.waitReal(300);
  await drive.settleData();
  await drive.settleMotion();
  expect(await page.evaluate(() => window.__staged)).toEqual([["commit-map", { context: { map: "maps/fixture" } }]]);
  expect(await drive.read("app.doorwayOutcome")).toBe("staged");
  expect(await drive.read("app.toast.shown")).toBe(false);
  expect((await doorwayLines()).at(-1).fields).toEqual({ prompt: "commit-map", outcome: "staged" });

  // ── A doorway that refuses (Bram not running): the toast again, with the reason logged.
  await page.evaluate(() => {
    window.BramDoorway = { stage: () => Promise.reject(Object.assign(new Error("Bram is not reachable"), { reason: "unreachable" })) };
  });
  await ask();
  await drive.waitReal(300);
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.doorwayOutcome")).toBe("rejected:unreachable");
  await expect(page.getByText("Ask Claude: commit my map")).toBeVisible();
  expect((await doorwayLines()).at(-1).fields).toEqual({ prompt: "commit-map", outcome: "rejected:unreachable" });
};
