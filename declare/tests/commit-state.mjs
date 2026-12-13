// Run with verify.mjs and --fixtures declare/tests/stub.
import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  let dirty = false;
  const cdp = await page.target().createCDPSession();
  const answer = (requestId, data) => cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify(data)).toString("base64")
  });
  let pauseMove, reviews = 0;
  const pending = new Promise(resolve => { pauseMove = resolve; });
  cdp.on("Fetch.requestPaused", ({ requestId, request }) => {
    if (request.url.endsWith("/api/move")) return pauseMove(requestId);
    if (request.url.endsWith("/api/commit-review")) {
      reviews++;
      return answer(requestId, { ok: true, clean: false, summary: "Saved edits", journaled: true });
    }
    return answer(requestId, { ok: true, dirty });
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/ping" }] });
  await page.reload();
  await drive.settleData();
  const check = async (active) => {
    await expect.visible("app.tools.commit");
    expect(await drive.read("app.tools.commit.disabled")).toBe(!active);
    expect(await drive.read("app.tools.commit.lit")).toBe(active);
  };
  await check(false);
  await drive.drag('app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"', 60, 30);
  await drive.settleData();
  await check(true);
  // A commit changes Git status without moving the map's timestamp.
  await drive.call("app.poll", "fetch");
  await drive.settleData();
  await check(false);
  dirty = true;
  await page.reload();
  await drive.settleData();
  await check(true);

  // Opening a review during a drag's save waits for the reply. A refusal is visible
  // even if other saved edits have a journal.
  await cdp.send("Fetch.enable", { patterns: ["ping", "move", "commit-review"].map(route => ({ urlPattern: "*/declare/api/" + route })) });
  await drive.drag('app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"', 45, 20);
  const requestId = await pending;
  await drive.click("app.tools.commit");
  await drive.settleMotion();
  await expect(page.getByText("Waiting for your edits")).toBeVisible();
  expect(reviews).toBe(0);
  await answer(requestId, { ok: false, error: "Could not save" });
  await drive.settleData();
  await drive.settleMotion();
  expect(reviews).toBe(1);
  await expect(page.getByText("An edit failed to save")).toBeVisible();
  await expect(page.getByText("Only saved changes are included.")).toBeVisible();
};
