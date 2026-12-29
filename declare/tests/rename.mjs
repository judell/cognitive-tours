// Leaving a diagram with its name half typed in the trail: the new name is saved, once, to the
// diagram it was typed on, whichever way you leave (back, a link in the trail, down to a diagram
// below, across to one elsewhere), and the trail shows the diagram you came to. The field sits in
// the last crumb's row, which goes or stops being the last as the trail changes.
// Requests go to stubs (stub/api/<route>), so the map files in maps/fixture/ are left as they were.
//   declare/tests/run-verify.sh rename

import { loadFixture } from "./fixture.mjs";

const MAP = "d-map", PODCAST = "d-podcast", TRANSCRIPTION = "d-1797023007774-gc8la4", SCREENCAST = "d-screencast";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  await drive.settleMotion();
  const renames = async () => (await drive.requests()).filter((r) => r.path.endsWith("/declare/api/rename-diagram")).map((r) => r.body);
  const nameOf = (id) => page.evaluate((id) => window.__declare.find("app").files.find((f) => f.diagram.id == id).diagram.name, id);
  const field = async () => `app.top.crumbs.${(await drive.read("app.trail.value.rows")).length - 1}.name`;
  const go = async (id) => {
    await page.evaluate((id) => { window.__declare.find("app").location.address = id; }, id);
    await drive.settleData();
    await drive.settleMotion();
    expect(await drive.read("app.diagramId")).toBe(id);
  };

  const ways = [
    ["back", PODCAST, TRANSCRIPTION, PODCAST, () => page.goBack()],
    ["a link in the trail", PODCAST, TRANSCRIPTION, PODCAST, async () => drive.click(`app.top.crumbs."${await nameOf(PODCAST)}"`)],
    ["down", MAP, PODCAST, TRANSCRIPTION, () => go(TRANSCRIPTION)],
    ["across", MAP, TRANSCRIPTION, SCREENCAST, () => go(SCREENCAST)],
  ];
  for (const [way, from, on, to, leave] of ways) {
    await go(from);
    await go(on);
    const sent = (await renames()).length, name = `Left by ${way}`;
    await drive.selectAll(await field());
    await drive.type(name);
    await leave();
    await drive.settleData();
    await drive.settleMotion();
    expect(await drive.read("app.diagramId")).toBe(to);
    expect((await renames()).slice(sent)).toEqual([{ diagramId: on, name }]);
    expect(await nameOf(on)).toBe(name);
    expect(await drive.read(`${await field()}.shown`)).toBe(await nameOf(to));
  }
};
