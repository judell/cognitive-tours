// Proof 1: doors. Overview › Podcast › Transcription by double-click, back by the
// trail and by Back; a single click still opens the card; a drag still only moves.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/doors.mjs
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/studio/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

const podcast = 'app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"';
const transcribe = 'app.canvas.surface."Transcribe the words"';
const appearance = 'app.canvas.surface."When each word was said: forced_align.py times the words"';

export default async ({ drive, expect, page }) => {
  const at = () => drive.read("app.diagramId");
  await drive.settleData();
  expect(await drive.read("app.ready")).toBe(true);
  expect(await at()).toBe("d-map");

  // One click on a door opens its card and stays put.
  await drive.click(podcast);
  await drive.settleMotion();
  expect(await drive.read("app.card.visible")).toBe(true);
  expect(await at()).toBe("d-map");

  // A drag goes nowhere. (Run without server.mjs, the viewer is view-only, so the door doesn't
  // move either: tests/readonly.mjs.)
  await drive.drag(podcast, 80, 0);
  await drive.settleMotion();
  expect(await at()).toBe("d-map");

  // Two doors down. A pause first, as a person makes one: a click straight after the click
  // above would pair with it as the double-click, and the third would land on the next diagram.
  await drive.wait(600);
  await drive.dblclick(podcast);
  await drive.settleMotion();
  expect(await at()).toBe("d-podcast");
  expect(await drive.read("app.card.visible")).toBe(false);
  await drive.dblclick(transcribe);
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
