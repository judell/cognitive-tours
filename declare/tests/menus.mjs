// Proof 6: the toolbar, top right. The Diagrams menu lists every diagram in the map as a tree
// and goes to the one picked (Back comes back); the Tours menu lists every tour under its
// diagram's name and starts the one picked; Zoom in, Zoom out and Fit move the view.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/menus.mjs
//   Run without --fixtures, through a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo;
//   see declare/README.md). verify serves files only, so api/diagrams first answers 404 and the viewer falls back
//   to what doors reach; then the script answers api/diagrams itself, as server.mjs would, from maps/fixture/,
//   and loads the page again.

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mapDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const ids = readdirSync(mapDir).filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort().map((n) => n.slice(0, -5));
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  const loaded = () => page.evaluate(() => window.__declare.find("app").files.map((f) => f.diagram.id).sort());
  const view = () => page.evaluate(() => { const c = window.__declare.find("app").canvas; return { z: c.zoom, x: c.panX, y: c.panY, w: c.width, h: c.height }; });

  // No list of files: what doors reach is loaded, and Screencast, which no door opens, is not.
  expect(await drive.read("app.listing.failed")).toBe(true);
  expect(await drive.read("app.ready")).toBe(true);
  expect(await loaded()).not.toContain("d-screencast");
  expect(await loaded()).toContain("d-1797040800001-whisper");

  // With the list, as server.mjs answers it, every diagram is loaded.
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", (ev) => cdp.send("Fetch.fulfillRequest", { requestId: ev.requestId, responseCode: 200,
    responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify({ ok: true, diagrams: ids })).toString("base64") }));
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/diagrams" }] });
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.listing.failed")).toBe(false);
  expect(await drive.read("app.ready")).toBe(true);
  expect(await loaded()).toEqual(ids);

  // The tree: Overview, each diagram under the one whose door opens it, by name within a level;
  // Screencast, which no door opens, under Overview.
  const tree = (await drive.read("app.tree")).map((r) => "  ".repeat(r.depth) + r.name);
  expect(tree).toEqual(["Overview", "  Podcast", "    Alignment", "    Transcription", "      Second opinions",
    "      whisper transcribes", "      Who's speaking", "  Screencast"]);
  expect(tree.length).toBe(ids.length);
  const items = await drive.read("app.diagramsMenu.items");
  expect(items.find((i) => i.id == "d-screencast").label).toBe(" Screencast");   // indented by its depth

  // Diagrams: the one shown is checked; a pick goes there, and Back comes back.
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: /Overview/, checked: true })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: /Screencast/, checked: false })).toBeVisible();
  await page.getByRole("menuitemradio", { name: /Screencast/ }).click();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe("d-screencast");
  expect(await drive.read("app.location.address")).toBe("d-screencast");
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();     // the trail starts from Overview
  await expect(page.getByText("Screencast", { exact: true })).toBeVisible();
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: /Screencast/, checked: true })).toBeVisible();
  await drive.key("Escape");
  await drive.settleMotion();
  await page.goBack();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe("d-map");

  // Tours: each under its diagram's name; a pick starts it at its first stop.
  expect(await drive.read("app.touring")).toBe(false);
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await expect(page.getByRole("menuitem", { name: "Overview" })).toBeVisible();   // the heading, not a choice
  await page.getByRole("menuitemradio", { name: /The transcription pipeline/ }).click();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  expect(await drive.read("app.tourRecord.name")).toBe("The transcription pipeline");
  expect(await drive.read("app.tour.stepIndex")).toBe(0);
  await drive.click("app.tools.next");   // the first press shows stop 1
  await drive.settleMotion();
  expect(await drive.read("app.tour.stepIndex")).toBe(0);
  await expect.text("app.card.header.stepper.count", "1 of 16");
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: /The transcription pipeline/, checked: true })).toBeVisible();
  await drive.key("Escape");
  await drive.settleMotion();
  await drive.key("Escape");   // ends the tour: a stop's card has no End tour (Dec 14)
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(false);

  // Zoom in and out about the middle of the view; Fit frames the diagram again. The toolbar
  // stays reachable with a card open: the card takes another corner.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.card.visible")).toBe(true);
  await drive.click("app.tools.fit");
  await drive.settleMotion();
  const fitted = await view();
  const middle = (v) => ({ x: (v.w / 2 - v.x) / v.z, y: (v.h / 2 - v.y) / v.z });
  await drive.click("app.tools.zoomIn");
  await drive.settleMotion();
  let now = await view();
  expect(Math.abs(now.z - fitted.z * 1.25)).toBeLessThan(1e-9);
  expect(Math.abs(middle(now).x - middle(fitted).x)).toBeLessThan(1e-6);
  expect(Math.abs(middle(now).y - middle(fitted).y)).toBeLessThan(1e-6);
  await drive.click("app.tools.zoomOut");
  await drive.settleMotion();
  now = await view();
  expect(Math.abs(now.z - fitted.z)).toBeLessThan(1e-9);
  await drive.click("app.tools.zoomIn");
  await drive.click("app.tools.zoomIn");
  await drive.drag("app.canvas", 120, 60);
  await drive.settleMotion();
  expect((await view()).z).toBeGreaterThan(fitted.z);
  await drive.click("app.tools.fit");
  await drive.settleMotion();
  now = await view();
  expect([now.z, now.x, now.y]).toEqual([fitted.z, fitted.x, fitted.y]);
  expect((await drive.requests()).filter((r) => r.method != "GET").length).toBe(0);
};
