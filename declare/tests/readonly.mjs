// Proof 5: view-only where nothing can save. Served with no server.mjs (no api/ping answers),
// as on GitHub Pages, the viewer shows the map and its tours but no way to edit it: no title
// field, type pop-up, Delete, Edit description, grip, or double-click to add; a link's card shows
// its label with nothing to change; and a drag moves nothing. The toolbar (Diagrams, Tours, zoom, Fit; no Commit) is there all the same. Then ?repo=&map= reads a map
// from its home repo through raw.githubusercontent.com, every diagram in it as GitHub's contents
// API lists them (this needs the network), and a map that isn't there says so.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/readonly.mjs
//   Run without --fixtures: the missing ping is the point. As with the other scripts, run it through
//   a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).

const PODCAST = "w-1796923299565-zggpbh";
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET");
  const where = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return { x: b.x, y: b.y };
  }, id);
  const hint = () => page.evaluate(() => window.__declare.find("app").hint());
  const count = () => page.evaluate(() => window.__declare.find("app").files.flatMap((f) => f.waypoints).length);

  // No ping, so no editing.
  expect(await drive.read("app.ping.failed")).toBe(true);
  expect(await drive.read("app.editable")).toBe(false);
  expect(await drive.read("app.repo")).toBe("");
  await expect.text("app.top", "View only");
  for (const b of ["diagrams", "tours", "zoomIn", "zoomOut", "fit"]) await expect.visible("app.tools." + b);
  await expect.hidden("app.tools.commit");                    // Commit only where the map can be saved
  // The Diagrams menu offers no New diagram…, and the trail's last crumb is words, not a field.
  expect((await drive.read("app.diagramsMenu.items")).some((i) => i.id == "new-diagram" || i.divider)).toBe(false);
  expect(await page.evaluate(() => window.__declare.find("app").top.crumbs.childViews.some((c) => c.name?.visible))).toBe(false);
  await expect(page.getByText("Overview", { exact: true })).toBeVisible();
  // The Tours menu offers no New tour… or Delete tour, and a tour being read has nothing to edit.
  expect((await drive.read("app.toursMenu.items")).some((i) => i.id == "new-tour" || i.id == "delete-tour" || i.divider)).toBe(false);
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio").first().click();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  await drive.click("app.tools.next");   // the first press shows stop 1
  await drive.settleMotion();
  await drive.waitReal(300);
  expect(await drive.read("app.card.tourPart")).toBe(null);
  // On a tour the line says how to step it; an arrow key steps it and flashes the toolbar's arrow.
  const STEP = ". The arrow keys step through the tour, or click the arrows at the top right.";
  expect(await hint()).toBe("View only" + STEP);
  expect(await drive.read("app.tour.stepIndex")).toBe(0);
  await drive.key("ArrowRight");
  expect(await drive.read("app.tools.next.pressed")).toBe(true);
  expect(await drive.read("app.tools.prev.pressed")).toBe(false);
  await drive.settleMotion();
  expect(await drive.read("app.tour.stepIndex")).toBe(1);
  await drive.waitReal(300);
  expect(await drive.read("app.tools.next.pressed")).toBe(false);
  await drive.key("ArrowLeft");
  expect(await drive.read("app.tools.prev.pressed")).toBe(true);
  await drive.settleMotion();
  expect(await drive.read("app.tour.stepIndex")).toBe(0);
  // In a narrow window the line on a tour is just "View only", one line (the arrows are right
  // under it), and the toolbar sits under the bar (Dec 14).
  const wide = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  await page.setViewport({ width: 500, height: wide.height });
  await drive.settleMotion();
  const bar = await page.evaluate(() => {
    const a = window.__declare.find("app");
    return { top: a.top.y + a.top.height, height: a.top.height, line: a.top.line.height, tools: a.tools.y };
  });
  expect(await hint()).toBe("View only");
  expect(bar.line).toBeLessThanOrEqual(20);                    // one line
  expect(bar.tools).toBeGreaterThanOrEqual(bar.top);
  await page.setViewport(wide);
  await drive.settleMotion();
  expect(await hint()).toBe("View only" + STEP);
  await drive.key("Escape");   // ends the tour: a stop's card has no End tour (Dec 14)
  await drive.settleMotion();
  expect(await drive.read("app.pickedTour")).toBe(null);
  expect(await hint()).toBe("View only");    // no tour, no word of the arrows

  // The card shows the words, with nothing to edit them.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  await expect.text("app.card.body.content", "Make a podcast");
  expect(await page.evaluate(() => window.__declare.find("app").card.body.content.title ?? null)).toBe(null);
  await expect.hidden('app.card.header."Delete"');
  // The type is plain words, not a pop-up.
  await expect.hidden("app.card.header.typePick");
  await expect.text("app.card.header", "Feature");
  await expect.hidden('app.card.body.content."Edit description"');
  expect(await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).grip.visible, PODCAST)).toBe(false);

  // A drag moves nothing; a double-click adds nothing; a link selected offers nothing to change.
  const start = await where(PODCAST);
  await drive.drag(podcast, 90, 40);
  await drive.settleData();
  expect(await where(PODCAST)).toEqual(start);
  const n = await count();
  await drive.click('app.card.header."Close"');
  await drive.dblclick("app.canvas", 16, 16);
  await drive.settleData();
  expect(await count()).toBe(n);
  const tag = await page.evaluate(() => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.edgeId && v.visible && v.tag && v.tag.visible) + ".tag";
  });
  await drive.click(tag);
  await drive.settleMotion();
  // Its card shows the label, with nothing to edit: no field, no symbols, no line, no Delete.
  await expect.visible("app.linkCard");
  const said = await page.evaluate(() => window.__declare.find("app").selectedLink?.label || "No label");
  await expect.text("app.linkCard.said", said);
  for (const v of ["label", "ends", "line"]) await expect.hidden(`app.linkCard.${v}`);
  await expect.hidden('app.linkCard.header."Delete"');
  await drive.key("Escape");
  await drive.settleMotion();
  await expect.hidden("app.linkCard");
  expect((await writes()).length).toBe(0);

  // ?repo=&map= reads the map from its home repo, view-only, the same diagrams and tours.
  // (map=fixture is read from GitHub: this part passes only once maps/fixture/ is pushed to main.)
  const here = new URL(page.url());
  here.hash = "";
  here.search = "?repo=judell/cognitive-tours&map=fixture";
  await page.goto(here.toString());
  await drive.settleData();
  await drive.settleMotion();
  // the files arrive one request after another; the network can go quiet between two of them
  for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
  await drive.settleMotion();
  expect(await drive.read("app.base")).toBe("https://raw.githubusercontent.com/judell/cognitive-tours/main/maps/fixture/");
  expect(await page.evaluate(() => window.__declare.find("app").wanted)).toBe("");   // every diagram a door reaches is loaded
  expect(await drive.read("app.editable")).toBe(false);
  expect(await page.evaluate(() => window.__declare.find("app").files.length)).toBeGreaterThan(1);
  await expect.visible(podcast);
  await expect.text("app.top", "View only: judell/cognitive-tours · fixture");
  const read = (await drive.requests()).filter((r) => r.url.startsWith("https://raw.githubusercontent.com/"));
  expect(read.some((r) => r.url.endsWith("/maps/fixture/d-map.json") && r.status == 200)).toBe(true);

  // Every diagram in the repo's map, listed by the contents API (60 an hour per address, unauthenticated),
  // Screencast among them though no door opens it; the menus are there, view-only.
  const listed = (await drive.requests()).filter((r) => r.url == "https://api.github.com/repos/judell/cognitive-tours/contents/maps/fixture?ref=main");
  expect(listed.map((r) => r.status)).toEqual([200]);
  expect(await drive.read("app.listing.failed")).toBe(false);
  expect(await page.evaluate(() => window.__declare.find("app").files.map((f) => f.diagram.id))).toContain("d-screencast");
  expect((await drive.read("app.tree")).map((r) => r.name)).toContain("Screencast");
  for (const b of ["diagrams", "tours", "zoomIn", "zoomOut", "fit"]) await expect.visible("app.tools." + b);
  await expect.hidden("app.tools.commit");                    // Commit only where the map can be saved
  await drive.click("app.tools.diagrams");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: /Screencast/ })).toBeVisible();
  await drive.key("Escape");
  await drive.settleMotion();
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await expect(page.getByRole("menuitemradio", { name: /The transcription pipeline/ })).toBeVisible();
  await drive.key("Escape");
  await drive.settleMotion();

  // A map that isn't there says so, rather than leaving a blank page.
  here.search = "?repo=judell/cognitive-tours&map=no-such-map";
  await page.goto(here.toString());
  await drive.settleData();
  // Two requests now, one after the other (the diagram list, then the file: an address that names
  // no diagram waits for the list, Dec 18), so the network can go quiet between them.
  for (let i = 0; i < 50 && !(await drive.read("app.loader.failed")); i++) { await drive.waitReal(100); await drive.settleData(); }
  expect(await drive.read("app.loader.failed")).toBe(true);
  await expect.visible("app.problem");
  await expect.text("app.problem", "Couldn't read map “no-such-map” from judell/cognitive-tours");
  expect((await writes()).length).toBe(0);
};
