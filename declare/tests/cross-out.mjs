// Crossing a waypoint out, taking the X off, and replacing it. Each is one request; the box fades
// and says "Crossed out", on every diagram it is on; Replace adds a box of the same type to the
// right, linked "replaced by", its card open with the title ready; nothing is offered view-only.
// Requests go to a server.mjs on a scratch copy (undo.mjs's serveMap), so the map files in maps/fixture/ are left as they were.
//   declare/tests/run-verify.sh cross-out

import { loadFixture } from "./fixture.mjs";
import { serveMap } from "./undo.mjs";

const PODCAST = "w-1796923299565-zggpbh";
const cross = "app.card.body.content.marks.cross", replace = "app.card.body.content.marks.swap";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  const server = await serveMap({ drive, page });   // …and this one on a scratch copy, saved by a server.mjs of its own
  await drive.settleData();
  const writes = async () => (await drive.requests())
    .filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"))
    .map((r) => [r.path.split("/declare/api/")[1], r.body]);
  const settle = async () => { await drive.settleData(); await drive.settleMotion(); };
  const file = (id) => page.evaluate((id) => JSON.parse(JSON.stringify(window.__declare.find("app").files.find((f) => f.diagram.id == id))), id);
  const record = async (id, on = "d-map") => (await file(on)).waypoints.find((w) => w.id == id);
  const box = (id) => page.evaluate((id) => {
    const b = window.__declare.find("app").canvas.nodeById(id);
    return { crossed: b.crossed, says: b.crossMark.visible, fill: b.fill, x: b.x, y: b.y, width: b.width };
  }, id);
  const onCanvas = (id) => page.evaluate((id) =>
    "app.canvas.surface." + window.__declare.find("app").canvas.surface.childViews.findIndex((v) => v.nodeId == id), id);
  const open = async (id) => { await drive.click(await onCanvas(id)); await settle(); };

  // ── 1. Cross out: one write, the box faded with its X, everything else as it was.
  const was = await file("d-map"), plain = await box(PODCAST);
  expect([plain.crossed, plain.says]).toEqual([false, false]);
  await open(PODCAST);
  await expect.text(cross, "Cross out");
  await drive.click(cross);
  await settle();
  expect(await writes()).toEqual([["set-crossed-out", { waypointId: PODCAST, crossedOut: true }]]);
  const marked = await box(PODCAST);
  expect([marked.crossed, marked.says]).toEqual([true, true]);
  expect(marked.fill == plain.fill).toBe(false);
  expect(await record(PODCAST)).toEqual({ ...was.waypoints.find((w) => w.id == PODCAST), crossedOut: true });
  expect((await file("d-map")).edges).toEqual(was.edges);

  // ── 2. Crossed out, it offers Remove the X and no Replace; removed, all is as it was.
  await expect.text(cross, "Remove the X");
  expect(await drive.read(`${replace}.visible`)).toBe(false);
  await drive.click(cross);
  await settle();
  expect((await writes()).at(-1)).toEqual(["set-crossed-out", { waypointId: PODCAST, crossedOut: false }]);
  expect(await file("d-map")).toEqual(was);
  expect((await box(PODCAST)).fill).toBe(plain.fill);

  // Undone, the X is back; undone again, it is as it was.
  await drive.key("Mod+Z");
  await settle();
  expect((await record(PODCAST)).crossedOut).toBe(true);
  await drive.key("Mod+Z");
  await settle();
  expect(await file("d-map")).toEqual(was);
  expect((await writes()).slice(2).map((w) => w[0])).toEqual(["undo", "undo"]);

  // ── 3. Replace: one write; the X, a box of the same type to the right, and the link.
  const n = (await writes()).length;
  await drive.click(replace);
  await settle();
  const sent = (await writes()).slice(n);
  expect(sent.length).toBe(1);
  const [route, body] = sent[0];
  expect(route).toBe("replace-waypoint");
  expect(body.waypointId).toBe(PODCAST);
  const now = await file("d-map"), old = now.waypoints.find((w) => w.id == PODCAST), added = now.waypoints.find((w) => w.id == body.id);
  expect(old.crossedOut).toBe(true);
  expect([added.label, added.type, added.position]).toEqual(["New waypoint", old.type, body.position]);
  expect(now.edges.find((e) => e.id == body.edgeId)).toEqual({ id: body.edgeId, source: PODCAST, target: body.id,
    sourceHandle: "right", targetHandle: "left", label: "replaced by", endMarker: "arrow" });
  expect([now.waypoints.length, now.edges.length]).toEqual([was.waypoints.length + 1, was.edges.length + 1]);
  // No other box's saved position changes.
  for (const w of was.waypoints) expect(now.waypoints.find((v) => v.id == w.id).position).toEqual(w.position);
  const left = await box(PODCAST), right = await box(body.id);
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(right.crossed).toBe(false);

  // Its card is open with the title ready: typing names it.
  expect(await drive.read("app.cardId")).toBe(body.id);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("What came next");
  await page.keyboard.press("Enter");
  await settle();
  expect((await writes()).at(-1)).toEqual(["retitle", { waypointId: body.id, label: "What came next" }]);

  // A replace is one step: undone, the X, the new box and the link go together; redone, they are back.
  const replacedAll = await file("d-map");
  await drive.key("Mod+Z");
  await settle();
  await drive.key("Mod+Z");
  await settle();
  expect(await file("d-map")).toEqual(was);
  await drive.key("Mod+Shift+Z");
  await settle();
  await drive.key("Mod+Shift+Z");
  await settle();
  expect(await file("d-map")).toEqual(replacedAll);
  expect((await server.steps()).slice(0, 2).map((x) => [x.label, x.undone])).toEqual([["Retitled “What came next”", false], [`Replaced “${old.label}”`, false]]);

  // ── 4. The X is the waypoint's, so it shows on another diagram the waypoint is on; there the
  //       card can take the X off but doesn't offer Replace (its links are kept at home).
  const guest = await page.evaluate(() => {
    const fs = window.__declare.find("app").files;
    for (const f of fs) for (const a of f.appearances) {
      const home = fs.find((g) => g.waypoints.some((w) => w.id == a.waypointId));
      if (home && home != f) return { id: a.waypointId, on: f.diagram.id, home: home.diagram.id };
    }
    return null;
  });
  expect(guest == null).toBe(false);
  await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, guest.on);
  await settle();
  await open(guest.id);
  expect(await drive.read(`${replace}.visible`)).toBe(false);
  await drive.wheel("app.card.body", 600);   // a long card: its last buttons are below the fold
  await settle();
  await drive.click(cross);
  await settle();
  expect((await writes()).at(-1)).toEqual(["set-crossed-out", { waypointId: guest.id, crossedOut: true }]);
  expect((await box(guest.id)).crossed).toBe(true);
  await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, guest.home);
  await settle();
  expect((await box(guest.id)).crossed).toBe(true);

  // ── 5. View-only: the X still shows, the buttons don't.
  await open(guest.id);
  expect(await drive.read("app.card.body.content.marks.visible")).toBe(true);
  await page.evaluate(() => { window.__declare.find("app").editable = false; });
  await settle();
  expect(await drive.read("app.card.body.content.marks.visible")).toBe(false);
  expect((await box(guest.id)).crossed).toBe(true);
};
