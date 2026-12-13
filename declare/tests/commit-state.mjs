// Run with verify.mjs and --fixtures declare/tests/stub. Only the ping is dynamic.
export default async ({ drive, expect, page }) => {
  let dirty = false;
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", ({ requestId }) => cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify({ ok: true, dirty })).toString("base64")
  }));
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
};
