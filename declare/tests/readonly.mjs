// Proof 5: view-only where nothing can save. Served with no server.mjs (no api/ping answers),
// as on GitHub Pages, the viewer shows the map and its tours but no way to edit it: no title
// field, Delete, Edit description, grip, double-click to add, or Delete link, and a drag moves
// nothing. Then ?repo=&map= reads a map from its home repo through raw.githubusercontent.com
// (this needs the network), and a map that isn't there says so.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/readonly.mjs
//   Run without --fixtures: the missing ping is the point. As with the other scripts, run it through
//   a link inside ~/declarelang (ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo; see declare/README.md).

const PODCAST = "w-1796923299565-zggpbh";
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';

export default async ({ drive, expect, page }) => {
  await drive.settleData();
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET");
  const where = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return { x: b.x, y: b.y };
  }, id);
  const count = () => page.evaluate(() => window.__declare.find("app").files.flatMap((f) => f.waypoints).length);

  // No ping, so no editing.
  expect(await drive.read("app.ping.failed")).toBe(true);
  expect(await drive.read("app.editable")).toBe(false);
  expect(await drive.read("app.repo")).toBe("");
  await expect.text("app.top", "View only");

  // The card shows the words, with nothing to edit them.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  await expect.text("app.card.body.content", "Make a podcast");
  expect(await page.evaluate(() => window.__declare.find("app").card.body.content.title ?? null)).toBe(null);
  await expect.hidden('app.card.header."Delete"');
  await expect.hidden('app.card.body.content."Edit description"');
  expect(await page.evaluate((id) => window.__declare.find("app").canvas.nodeById(id).grip.visible, PODCAST)).toBe(false);

  // A drag moves nothing; a double-click adds nothing; a link selected offers no delete.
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
  await expect.hidden('app.top."Delete link"');
  expect((await writes()).length).toBe(0);

  // ?repo=&map= reads the map from its home repo, view-only, the same diagrams and tours.
  const here = new URL(page.url());
  here.hash = "";
  here.search = "?repo=judell/cognitive-tours&map=studio";
  await page.goto(here.toString());
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.base")).toBe("https://raw.githubusercontent.com/judell/cognitive-tours/main/maps/studio/");
  expect(await page.evaluate(() => window.__declare.find("app").wanted)).toBe("");   // every diagram a door reaches is loaded
  expect(await drive.read("app.editable")).toBe(false);
  expect(await page.evaluate(() => window.__declare.find("app").files.length)).toBeGreaterThan(1);
  await expect.visible(podcast);
  await expect.text("app.top", "View only: judell/cognitive-tours · studio");
  const read = (await drive.requests()).filter((r) => r.url.startsWith("https://raw.githubusercontent.com/"));
  expect(read.some((r) => r.url.endsWith("/maps/studio/d-map.json") && r.status == 200)).toBe(true);

  // A map that isn't there says so, rather than leaving a blank page.
  here.search = "?repo=judell/cognitive-tours&map=no-such-map";
  await page.goto(here.toString());
  await drive.settleData();
  expect(await drive.read("app.loader.failed")).toBe(true);
  await expect.visible("app.problem");
  await expect.text("app.problem", "Couldn't read map “no-such-map” from judell/cognitive-tours");
  expect((await writes()).length).toBe(0);
};
