// The card's header fits the card at every width the card can have: the type picker, Delete
// and Close (End tour on a tour) all sit inside it, with the longest type name ("Code Component"),
// in a narrow window where the card spans it (700), at the width where the card first docks
// to the side and is narrowest (720), and in a wider one (1000). The link card's header too.
// Requests go to stubs (stub/api/<route>).
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/fit.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

const PODCAST = "w-1796923299565-zggpbh";
const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(true);

  // Each visible view in a card's header, as [name, left, right], and the room the header has:
  // the card's width less its padding.
  const header = (card) => page.evaluate((card) => {
    const c = window.__declare.find("app")[card];
    const h = c.header;
    const pad = typeof c.padding == "number" ? c.padding : c.padding[3];
    // Every visible control or text in the header, at any depth, in the header's coordinates.
    const kids = [];
    const walk = (v, ox) => {
      for (const k of v.childViews.filter((k) => k.visible)) {
        const name = k.label ?? k.text;
        if (typeof name == "string" && name != "") kids.push([name, ox + k.x, ox + k.x + k.width, k.contentWidth ?? 0]);
        else walk(k, ox + k.x);
      }
    };
    walk(h, 0);
    return { room: c.width - 2 * pad, left: h.x, right: h.x + h.width, cardRight: c.x + c.width,
      appWidth: window.__declare.find("app").width, crowded: h.crowded ?? false, kids };
  }, card);
  const fits = (h, where) => {
    expect(h.left, where + ": header starts inside the card").toBeGreaterThanOrEqual(0);
    expect(h.right - h.left, where + ": header no wider than its room").toBeLessThanOrEqual(h.room + 0.5);
    for (const [name, l, r, natural] of h.kids) {
      // Nothing is squeezed: each control is at least as wide as what it holds.
      expect(r - l + 0.5, `${where}: ${name} has the room its words need`).toBeGreaterThanOrEqual(natural);
      expect(l, `${where}: ${name} starts inside the header`).toBeGreaterThanOrEqual(-0.5);
      expect(r, `${where}: ${name} ends inside the header`).toBeLessThanOrEqual(h.right - h.left + 0.5);
    }
    expect(h.cardRight, where + ": the card inside the window").toBeLessThanOrEqual(h.appWidth + 0.5);
  };

  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(PODCAST);
  await drive.call("app", "setType", PODCAST, "Code Component");
  await drive.settleData();
  await drive.settleMotion();
  await expect.visible("app.card.header.typePick");

  for (const width of [700, 720, 1000]) {
    await page.setViewport({ width, height: 800 });
    await drive.settleMotion();
    const h = await header("card");
    expect(h.kids.map((k) => k[0])).toContain("Close");
    fits(h, `waypoint card at ${width}`);
    // The type's name is whole; on the narrowest card it has a line of its own.
    await expect.text("app.card.header.typePick", "Code Component");
    if (width != 1000) expect(h.crowded).toBe(width == 720);
  }
  // A short type at the same narrow width stays on one line with Delete and Close.
  await drive.call("app", "setType", PODCAST, "Decision");
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.card.header.crowded")).toBe(false);
  fits(await header("card"), "waypoint card at 1000, a short type");

  // The link card's header: "Link", Delete and Close.
  await drive.call("app", "closeCard");
  const firstLink = await page.evaluate(() => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.edgeId && v.visible && v.tag?.visible);
  });
  for (const width of [700, 720, 1000]) {
    await page.setViewport({ width, height: 800 });
    await drive.settleMotion();
    if ((await drive.read("app.selected")) == null) { await drive.click(firstLink + ".tag"); await drive.settleMotion(); }
    await expect.visible("app.linkCard");
    const h = await header("linkCard");
    expect(h.kids.map((k) => k[0])).toContain("Close");
    fits(h, `link card at ${width}`);
    // Its Start and End pop-ups too: inside the card, End under Start when there's no room.
    const ends = await page.evaluate(() => {
      const c = window.__declare.find("app").linkCard, e = c.ends;
      const right = (p) => e.x + p.x + p.width;
      return { room: c.width - 12, start: right(e.start), end: right(e.end), wrapped: e.end.y > e.start.y };
    });
    expect(ends.start, `link card at ${width}: Start inside`).toBeLessThanOrEqual(ends.room + 0.5);
    expect(ends.end, `link card at ${width}: End inside`).toBeLessThanOrEqual(ends.room + 0.5);
    if (width == 700) expect(ends.wrapped).toBe(false);
  }
};
