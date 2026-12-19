// Run with node declare/tests/card-link-viewer.mjs against the local viewer.
// The map and linked documents are fixtures. No map writes or GitHub requests.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.VIEWER_URL || "http://127.0.0.1:8300/declare/";
const repo = "https://github.com/example/map/blob/abc123/";
const homepage = "https://davidtemkin.github.io/declarelang/";
const description = `[Decision](${repo}decision.md) [Source](${repo}code.ts#L2-L3) [Page](/demo.html) [Missing](/missing.md) [Declare](${homepage}) [Blocked](${homepage}blocked.html)`;
const diagram = { id: "d-map", name: "Reader" };
const waypoint = { id: "w", label: "Read", type: "ADR", description, diagramId: diagram.id, position: { x: 0, y: 0 } };
const tour = { id: "t", name: "Read", diagramId: diagram.id, stops: [{ waypointId: "w" }] };
const browser = await chromium.launch();
try {
  for (const editable of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 840, height: 883 } });
    page.setDefaultTimeout(10000);
    await page.route("**/api/ping*", r => r.fulfill({ json: { map: editable ? "fixture" : "other", ok: true } }));
    await page.route("**/api/diagrams*", r => r.fulfill({ json: { diagrams: ["d-map"] } }));
    await page.route("**/maps/fixture/d-map.json*", r => r.fulfill({ json: { diagram, waypoints: [waypoint], edges: [], appearances: [], tours: [tour] } }));
    await page.route("https://raw.githubusercontent.com/example/map/abc123/*", r => r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: r.request().url().endsWith(".md") ? "# Our decision\n\nA paragraph." : "skip\nfirst\nsecond\nskip"
    }));
    await page.route("**/missing.md", r => r.fulfill({ status: 404 }));
    await page.route("**/demo.html", r => r.fulfill({ contentType: "text/html", body: "<h1>Page content</h1>" }));
    await page.route(homepage, r => r.fulfill({
      contentType: "text/html", body: '<body>Fallback<script>document.body.textContent = "Rendered homepage"</script>'
    }));
    await page.route(homepage + "blocked.html", r => r.fulfill({
      contentType: "text/html", headers: { "X-Frame-Options": "DENY" }, body: "Blocked content"
    }));
    await page.goto(base + "?map=fixture");
    await page.waitForFunction(() => window.__declare?.find("app")?.tours.length && window.__declare.find("app").ping.loaded);
    assert.equal(await page.evaluate(() => window.__declare.find("app").editable), editable);
    await page.evaluate(() => window.__declare.find("app").startTour("t"));
    await page.waitForFunction(() => window.__declare.find("app").waiting);
    await page.keyboard.press("ArrowRight");   // the first press shows stop 1
    const link = name => page.getByRole("link", { name, exact: true });
    const state = () => page.evaluate(() => {
      const a = window.__declare.find("app");
      return [a.touring, a.tour.stepIndex, a.cardShown?.id, a.canvas.panX, a.canvas.panY, a.canvas.zoom];
    });
    await link("Decision").waitFor();
    const before = await state();
    await link("Decision").press("Enter");
    await page.getByText("Our decision", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !window.__declare.find("app").reader.shown);
    assert.deepEqual(await state(), before);
    await link("Source").click();
    await page.waitForFunction(() => window.__declare.find("app").linkText.includes("first"));
    assert.equal(await page.evaluate(() => window.__declare.find("app").linkText), "first\nsecond");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await link("Page").click();
    await page.frameLocator("dialog iframe").getByText("Page content").waitFor();
    assert.equal(await page.locator("dialog iframe").getAttribute("sandbox"), "");
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "detached" });
    assert.deepEqual(await state(), before);
    const dialog = page.locator("dialog");
    await link("Declare").click();
    await page.frameLocator("dialog iframe").getByText("Rendered homepage").waitFor();
    assert.equal(await dialog.locator("iframe").getAttribute("sandbox"), "allow-scripts");
    await dialog.getByRole("button", { name: "Close" }).click();
    assert.deepEqual(await state(), before);
    const blocked = page.waitForEvent("requestfailed", req => req.url() === homepage + "blocked.html");
    await link("Blocked").click();
    await blocked;
    assert.equal(await dialog.locator("iframe").getAttribute("sandbox"), "");
    const original = dialog.getByRole("link", { name: /Open original/ });
    assert.equal(await original.getAttribute("href"), homepage + "blocked.html");
    assert.equal(await original.getAttribute("target"), "_blank");
    await dialog.getByRole("button", { name: "Close" }).click();
    assert.deepEqual(await state(), before);
    await link("Missing").click();
    await page.getByText(/Couldn’t load this document/).waitFor();
    await page.getByRole("button", { name: "Open original" }).waitFor();
    await page.keyboard.press("Escape");
    assert.deepEqual(await state(), before);
    await page.close();
    console.log(editable ? "Editable passed" : "Read-only passed");
  }
} finally {
  await browser.close();
}
