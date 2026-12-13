// Proof 1: doors. Overview › Podcast › Transcription by each door's arrow (bottom right), which
// opens no card; a double-click on a door goes nowhere; up a level by the arrow at the top left,
// back by the trail and by Back; a single click still opens the card; a drag still only moves.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/fixture/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

const PODCAST_LABEL = "Make a podcast: Edit/annotate an audio or video recording";
const podcast = `app.canvas.surface."${PODCAST_LABEL}"`;
const transcribe = 'app.canvas.surface."Transcribe the words"';
const appearance = 'app.canvas.surface."When each word was said: forced_align.py times the words"';

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  // A door's arrow, through its box (a path step by the label's words names the label, not the box).
  const doorOf = (label) => page.evaluate((label) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId && v.visible && v.childViews.some((t) => t.text == label)) + ".door";
  }, label);
  const at = () => drive.read("app.diagramId");
  await drive.settleData();
  expect(await drive.read("app.ready")).toBe(true);
  expect(await at()).toBe("d-map");

  // One click on a door opens its card and stays put.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.card.visible")).toBe(true);
  expect(await at()).toBe("d-map");
  // View-only, the card says what the door opens in words, with no pop-up to change it.
  await expect.text("app.card.body.content.opensText", "Opens Podcast");
  await expect.hidden("app.card.body.content.opens");

  // A drag goes nowhere. (Run without server.mjs, the viewer is view-only, so the door doesn't
  // move either: tests/readonly.mjs.)
  await drive.drag(podcast, 80, 0);
  await drive.settleMotion();
  expect(await at()).toBe("d-map");

  // A double-click on a door goes nowhere (Jon, Dec 13: the arrow is the way through). A
  // pause first, as a person makes one, so it doesn't pair with the click above.
  await drive.call("app", "closeCard");
  await drive.wait(600);
  await drive.dblclick(podcast);
  await drive.settleMotion();
  expect(await at()).toBe("d-map");
  // No up arrow on Overview; a door's arrow is named for where it goes.
  await expect.hidden("app.top.up");
  expect(await drive.read((await doorOf(PODCAST_LABEL)) + ".accessibilityLabel")).toBe("Opens Podcast");

  // Two doors down, by their arrows (bottom right). A press on the arrow opens no card.
  await drive.call("app", "closeCard");
  await drive.wait(600);
  await drive.click(await doorOf(PODCAST_LABEL));
  await drive.settleMotion();
  expect(await at()).toBe("d-podcast");
  expect(await drive.read("app.card.visible")).toBe(false);
  expect(await drive.read("app.cardId")).toBe("");
  await drive.click(await doorOf("Transcribe the words"));
  await drive.settleMotion();
  expect(await at()).toBe("d-1797023007774-gc8la4");
  expect(await drive.read("app.card.visible")).toBe(false);
  // Up a level, by the arrow at the top left.
  await expect.visible("app.top.up");
  expect(await drive.read("app.top.up.accessibilityLabel")).toBe("Back up to Podcast");
  await drive.click("app.top.up");
  await drive.settleMotion();
  expect(await at()).toBe("d-podcast");
  await drive.click(await doorOf("Transcribe the words"));
  await drive.settleMotion();
  expect(await at()).toBe("d-1797023007774-gc8la4");
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Podcast" })).toBeVisible();
  await expect(page.getByText("Transcription", { exact: true })).toBeVisible();

  // The waypoint whose record lives in Alignment shows here, at Transcription's position for it.
  await drive.hover(appearance);

  // Back up the trail, then forward again by the browser's Back.
  await drive.click('app.top.crumbs."Podcast"');
  await drive.settleMotion();
  expect(await at()).toBe("d-podcast");
  await page.goBack();
  await drive.settleMotion();
  expect(await at()).toBe("d-1797023007774-gc8la4");
  await drive.click('app.top.crumbs."Overview"');
  await drive.settleMotion();
  expect(await at()).toBe("d-map");
};
