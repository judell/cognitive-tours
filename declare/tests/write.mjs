// Proof 3: one write. A completed drag sends exactly one request, carrying the diagram,
// the waypoint and its final coordinates, to a local stub (stub/api/move); a click or a
// canceled drag sends none; the map files in maps/fixture/ are left as they were.
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/write.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   verify serves a program outside ~/declarelang at /__app__/, where "../maps/fixture/" resolves to nothing. Give it a
//   path inside its tree: ln -s ~/cognitive-tours ~/declarelang/my-apps/ct-repo, run from ~/declarelang with
//   my-apps/ct-repo/declare/app.declare in place of the app path above, then rm the link.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const maps = () => Object.fromEntries(readdirSync(here).filter((f) => f.endsWith(".json")).sort()
  .map((f) => [f, createHash("sha256").update(readFileSync(join(here, f))).digest("hex")]));

const PODCAST = "w-1796923299565-zggpbh", ALIGN = "w-1796856716962-6k7kgw", TX = "d-1797023007774-gc8la4";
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
  const before = maps();
  expect(Object.keys(before).length).toBe(8);
  await drive.settleData();
  // Writes: every request that isn't a read, less the lines the viewer sends server.mjs's log (api/log).
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  // The stored position (what the file holds and the request carries): the box is drawn from it
  // at the window's arrangement, which may stretch the diagram (Dec 14).
  const where = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return { x: b.pos.x, y: b.pos.y };
  }, id);

  // A click sends nothing.
  await drive.click(podcast);
  await drive.settleData();
  expect((await writes()).length).toBe(0);

  // A drag taken back with Escape sends nothing, and the box returns.
  const start = await where(PODCAST);
  await drive.press(podcast);
  await drive.moveBy(70, 30);
  await drive.key("Escape");
  await drive.release();
  await drive.settleData();
  expect((await writes()).length).toBe(0);
  expect(await where(PODCAST)).toEqual(start);

  // A drag that starts on a door's arrow moves nothing and goes nowhere.
  await drive.drag(await doorOf(PODCAST_LABEL), 60, 30);
  await drive.settleData();
  expect((await writes()).length).toBe(0);
  expect(await where(PODCAST)).toEqual(start);
  expect(await drive.read("app.diagramId")).toBe("d-map");

  // A finished drag sends exactly one request, with where the box now stands.
  await drive.drag(podcast, 90, 40);
  await drive.settleData();
  const moved = await where(PODCAST);
  expect(moved).not.toEqual(start);
  let sent = await writes();
  expect(sent.length).toBe(1);
  expect(sent[0].method).toBe("POST");
  expect(sent[0].path.endsWith("/declare/api/move")).toBe(true);   // under verify, mounted at /my-apps/<link>/declare/
  const { ends: _0, ...move0 } = sent[0].body;   // and the ends it gives the box's links (links.mjs, link-curves.mjs)
  expect(move0).toEqual({ diagramId: "d-map", waypointId: PODCAST, x: moved.x, y: moved.y });
  expect(sent[0].status).toBe(200);
  expect(await drive.read("app.save.failed")).toBe(false);

  // An appearance moves on its own diagram, not at home.
  await drive.click(await doorOf(PODCAST_LABEL));
  await drive.settleMotion();
  await drive.click(await doorOf("Transcribe the words"));
  await drive.settleMotion();
  await drive.drag(appearance, -60, 0);   // sideways, clear of the boxes above and below: dropped against one, they are a group (groups.mjs)
  await drive.settleData();
  const there = await where(ALIGN);
  sent = await writes();
  expect(sent.length).toBe(2);
  const { ends: _1, ...move1 } = sent[1].body;
  expect(move1).toEqual({ diagramId: TX, waypointId: ALIGN, x: there.x, y: there.y });

  // The atlas keeps both moves across a round trip through the trail.
  await drive.click('app.top.crumbs."Overview"');
  await drive.settleMotion();
  expect(await where(PODCAST)).toEqual(moved);
  await page.goBack();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe(TX);
  expect(await where(ALIGN)).toEqual(there);
  expect((await writes()).length).toBe(2);       // navigating writes nothing

  // The map files are untouched.
  expect(maps()).toEqual(before);
};
