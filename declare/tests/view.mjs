// Each diagram's pan and zoom are remembered across a reload (local storage, one key per map
// folder and diagram). A diagram with no saved view fits, and fitting on its own saves nothing;
// a view the person makes (the wheel, + and −, Fit) is kept half a second after it stops and
// comes back on reload and on returning to the diagram; Fit refits and keeps that; a tour fits
// its diagram whatever was kept; and storage that refuses leaves the viewer fitting as before.
// Requests go to stubs (stub/api/<route>).
//   node ~/declarelang/tools/verify.mjs ~/cognitive-tours/declare/app.declare --assert ~/cognitive-tours/declare/tests/view.mjs --fixtures ~/cognitive-tours/declare/tests/stub
//   (run through the ct-repo link, as each script's header in this folder says)

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  await drive.settleData();
  await drive.settleMotion();
  const base = await drive.read("app.base");
  const key = (id) => `ct-view ${base} ${id}`;
  const kept = (id) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) ?? "null") } catch { return "refused" } }, key(id));
  const view = () => page.evaluate(() => { const c = window.__declare.find("app").canvas; return { panX: c.panX, panY: c.panY, zoom: c.zoom }; });
  const close = (a, b) => Math.abs(a.panX - b.panX) < 0.01 && Math.abs(a.panY - b.panY) < 0.01 && Math.abs(a.zoom - b.zoom) < 1e-6;
  // Every box of the diagram shown inside the canvas: what a fit gives.
  const allInView = () => page.evaluate(() => {
    const c = window.__declare.find("app").canvas, z = c.zoom;
    return c.surface.childViews.filter((v) => v.visible && v.nodeId).every((v) => {
      const l = c.panX + v.x * z, t = c.panY + v.y * z;
      return l >= -0.5 && t >= -0.5 && l + v.width * z <= c.width + 0.5 && t + v.height * z <= c.height + 0.5;
    });
  });
  const go = async (name) => {
    await drive.click("app.tools.diagrams");
    await drive.settleMotion();
    await page.getByRole("menuitemradio", { name }).click();
    await drive.settleData();
    await drive.settleMotion();
  };
  const reload = async () => { await page.reload(); await drive.settleData(); await drive.settleMotion(); };
  const rest = () => drive.waitReal(800);   // past the half second a kept view waits

  // ── No saved view: it fits, and the fit isn't kept.
  expect(await drive.read("app.diagramId")).toBe("d-map");
  expect(await allInView()).toBe(true);
  const fitted = await view();
  await rest();
  expect(await kept("d-map")).toBe(null);

  // ── A view made by the person: zoom in twice, a wheel turn. Kept once it stops.
  await drive.click("app.tools.zoomIn");
  await drive.click("app.tools.zoomIn");
  await drive.wheel("app.canvas", -120);
  await drive.settleMotion();
  const made = await view();
  expect(made.zoom).toBeGreaterThan(fitted.zoom * 1.4);
  expect(await allInView()).toBe(false);
  await rest();
  expect(close(await kept("d-map"), made)).toBe(true);

  // ── A reload brings it back, with the card's corner chosen after it.
  await reload();
  expect(await drive.read("app.diagramId")).toBe("d-map");
  expect(close(await view(), made)).toBe(true);

  // ── Another diagram with nothing kept fits; back on Overview, the kept view returns.
  await go(/Podcast/);
  expect(await drive.read("app.diagramId")).toBe("d-podcast");
  expect(await allInView()).toBe(true);
  await rest();
  expect(await kept("d-podcast")).toBe(null);
  await go(/Overview/);
  expect(close(await view(), made)).toBe(true);
  // Back (the browser's) too.
  await go(/Podcast/);
  await page.goBack();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.diagramId")).toBe("d-map");
  expect(close(await view(), made)).toBe(true);

  // ── Fit refits, and keeps the fit.
  await drive.click("app.tools.fit");
  await drive.settleMotion();
  expect(await allInView()).toBe(true);
  const refit = await view();
  expect(close(refit, fitted)).toBe(true);
  await rest();
  expect(close(await kept("d-map"), refit)).toBe(true);

  // ── A tour fits its diagram, whatever was kept.
  await drive.click("app.tools.zoomIn");
  await drive.click("app.tools.zoomIn");
  await drive.settleMotion();
  await rest();
  expect(await allInView()).toBe(false);
  await drive.click("app.tools.tours");
  await drive.settleMotion();
  await page.getByRole("menuitemradio", { name: /The transcription pipeline/ }).click();
  await drive.settleData();
  await drive.settleMotion();
  expect(await drive.read("app.touring")).toBe(true);
  expect(await allInView()).toBe(true);
  await drive.call("app", "closeCard");
  await drive.settleMotion();

  // ── The cards' text size (Dec 14): − and + on the card's header step one setting through five
  // sizes, kept in local storage (ct-text-size) and read by every card; it comes back on reload.
  const sizes = () => page.evaluate(() => {
    const a = window.__declare.find("app"), c = a.card.body.content;
    return { step: a.textStep, size: a.textSize, title: a.ts(16), words: c.childViews.find((v) => v.text != null && v.codeSize != null).fontSize, type: a.card.header.childViews.find((v) => v.text != null).fontSize };
  });
  const textKept = () => page.evaluate(() => { try { return localStorage.getItem("ct-text-size") } catch { return "refused" } });
  await drive.click('app.canvas.surface."Make a podcast: Edit/annotate an audio or video recording"');
  await drive.settleMotion();
  expect(await drive.read("app.card.visible")).toBe(true);
  expect(await sizes()).toEqual({ step: 2, size: 1, title: 16, words: 14, type: 12 });   // as written
  expect(await textKept()).toBe(null);                                                   // nothing kept until stepped
  await expect.visible("app.card.header.smaller");
  await expect.visible("app.card.header.larger");
  await drive.click("app.card.header.larger");
  await drive.settleMotion();
  expect(await sizes()).toEqual({ step: 3, size: 1.1, title: 17.5, words: 15.5, type: 13 });
  await drive.click("app.card.header.larger");
  await drive.settleMotion();
  expect((await sizes()).step).toBe(4);
  expect(await drive.read("app.card.header.larger.disabled")).toBe(true);           // the end
  for (let i = 0; i < 4; i++) { await drive.click("app.card.header.smaller"); await drive.settleMotion(); }
  expect(await sizes()).toEqual({ step: 0, size: 0.85, title: 13.5, words: 12, type: 10 });
  expect(await drive.read("app.card.header.smaller.disabled")).toBe(true);
  expect(await textKept()).toBe("0");
  await reload();
  expect(await drive.read("app.textStep")).toBe(0);                                      // back after a reload
  await page.evaluate(() => localStorage.removeItem("ct-text-size"));
  expect((await drive.requests()).filter((r) => r.method != "GET" && !r.path.endsWith("/declare/api/log")).length).toBe(0);   // nothing written

  // ── Storage that refuses: the viewer fits as before, and zooming still works.
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } });
  });
  await reload();
  expect(await kept("d-map")).toBe("refused");
  expect(await drive.read("app.diagramId")).toBe("d-map");
  expect(await allInView()).toBe(true);
  expect(close(await view(), fitted)).toBe(true);
  await drive.click("app.tools.zoomIn");
  await drive.settleMotion();
  await rest();
  expect((await view()).zoom).toBeGreaterThan(fitted.zoom);
};
