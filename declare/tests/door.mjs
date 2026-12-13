// A waypoint made a door to a diagram that is already there, from its card (Opens…). On
// Podcast, a waypoint that opens nothing: its card offers "Opens…", a pop-up of Nothing and the
// diagrams it could open, in the tree's order, leaving out its home (Podcast), the diagrams
// above it (Overview) and any a door on another diagram already opens (whisper transcribes, …).
// Picking Screencast sends one set-door; the button says "Opens: Screencast"; Screencast moves
// under Podcast in the tree; a double-click on the waypoint goes through it, and the trail is
// Overview › Podcast › Screencast. Nothing clears it again, and Screencast goes back under
// Overview. (View-only, the card says "Opens <name>" in plain words: doors.mjs.)
// Requests go to stubs (stub/api/<route>).
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/door.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mapDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "maps", "fixture");
const ids = readdirSync(mapDir).filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort().map((n) => n.slice(0, -5));

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  // Every diagram loaded, as server.mjs's api/diagrams lists them (answered here: there is no
  // stub for it, so the other scripts load only what doors reach), Screencast among them.
  const cdp = await page.target().createCDPSession();
  cdp.on("Fetch.requestPaused", (ev) => cdp.send("Fetch.fulfillRequest", { requestId: ev.requestId, responseCode: 200,
    responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify({ ok: true, map: "fixture", diagrams: ids })).toString("base64") }));
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/declare/api/diagrams" }] });
  await page.reload();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.editable")).toBe(true);
  expect((await drive.read("app.tree")).map((r) => r.id)).toContain("d-screencast");
  // Writes: every request that isn't a read, less the lines the viewer sends server.mjs's log (api/log).
  const writes = async () => (await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log"));
  const route = (r) => r.path.split("/declare/api/")[1];
  const depthOf = async (id) => (await drive.read("app.tree")).find((r) => r.id == id)?.depth;
  const parentRow = async (id) => {
    const tree = await drive.read("app.tree");
    const i = tree.findIndex((r) => r.id == id);
    for (let k = i - 1; k >= 0; k--) if (tree[k].depth < tree[i].depth) return tree[k].id;
    return "";
  };
  const onCanvas = (id) => page.evaluate((id) => {
    const kids = window.__declare.find("app").canvas.surface.childViews;
    return "app.canvas.surface." + kids.findIndex((v) => v.nodeId == id);
  }, id);
  const go = async (name) => {
    await drive.click("app.tools.diagrams");
    await drive.settleMotion();
    await page.getByRole("menuitemradio", { name }).click();
    await drive.settleData();
    await drive.settleMotion();
  };
  const opens = "app.card.body.content.opens";
  const opensText = "app.card.body.content.opensText";

  // To Podcast, through its door on Overview.
  await go(/Podcast/);
  expect(await drive.read("app.diagramId")).toBe("d-podcast");
  const plain = await page.evaluate(() => {
    const f = window.__declare.find("app").files.find((f) => f.diagram.id == "d-podcast");
    return f.waypoints.find((w) => !w.opensDiagramId).id;
  });
  expect(await parentRow("d-screencast")).toBe("d-map");
  expect(await depthOf("d-screencast")).toBe(1);

  // ── Its card offers Opens…, with the diagrams it could open.
  await drive.click(await onCanvas(plain));
  await drive.settleMotion();
  expect(await drive.read("app.cardId")).toBe(plain);
  await expect.visible(opens);
  await expect.text(opens, "Opens…");
  await expect.hidden(opensText);
  await drive.click(opens);
  await drive.settleMotion();
  const items = await drive.read("app.doorMenu.items");
  expect(items[0]).toMatchObject({ id: "", label: "Nothing", checked: true });
  expect(items[1].divider).toBe(true);
  const offered = items.slice(2).map((i) => i.id);
  expect(offered).toContain("d-screencast");
  expect(offered).toContain("d-1797023087859-6ne3eo");          // Alignment: its door is on Podcast too
  expect(offered).not.toContain("d-podcast");                   // its home
  expect(offered).not.toContain("d-map");                       // above its home
  expect(offered).not.toContain("d-1797040800001-whisper");     // a door on Transcription opens it
  // In the tree's order.
  const order = (await drive.read("app.tree")).map((r) => r.id).filter((id) => offered.includes(id));
  expect(offered).toEqual(order);

  // ── Screencast: one write, the button follows, Screencast goes under Podcast.
  const n = (await writes()).length;
  await page.getByRole("menuitemradio", { name: /Screencast/ }).click();
  await drive.settleData();
  await drive.settleMotion();
  let sent = await writes();
  expect(sent.length).toBe(n + 1);
  expect(route(sent.at(-1))).toBe("set-door");
  expect(sent.at(-1).body).toEqual({ waypointId: plain, opensDiagramId: "d-screencast" });
  expect(sent.at(-1).status).toBe(200);
  await expect.text(opens, "Opens: Screencast");
  expect(await parentRow("d-screencast")).toBe("d-podcast");
  expect(await depthOf("d-screencast")).toBe(2);
  // Picking what it already opens sends nothing.
  await drive.click(opens);
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: /Screencast/ }).click();
  await drive.settleData();
  expect((await writes()).length).toBe(n + 1);

  // ── A double-click goes through it; the trail runs through Podcast.
  await drive.call("app", "closeCard");
  await drive.settleMotion();
  await drive.waitReal(600);
  await drive.click((await onCanvas(plain)) + ".door");
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe("d-screencast");
  expect((await drive.read("app.trail.value.rows")).map((r) => r.id)).toEqual(["d-map", "d-podcast", "d-screencast"]);

  // ── Back on Podcast, Nothing clears it, and Screencast goes back under Overview.
  await go(/Podcast/);
  await drive.click(await onCanvas(plain));
  await drive.settleMotion();
  await drive.click(opens);
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: "Nothing" }).click();
  await drive.settleData();
  await drive.settleMotion();
  sent = await writes();
  expect(sent.at(-1).body).toEqual({ waypointId: plain, opensDiagramId: null });
  await expect.text(opens, "Opens…");
  expect(await parentRow("d-screencast")).toBe("d-map");
  const record = await page.evaluate((id) => window.__declare.find("app").files.flatMap((f) => f.waypoints).find((w) => w.id == id).opensDiagramId, plain);
  expect(record ?? null).toBe(null);
};
