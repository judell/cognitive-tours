// A link's curve fits the room between its two ends (Dec 18; Jon: "lines should not cross").
// Two links into the top of one box, from a near box and from one far to the side and a little
// lower, don't cross; a curve with its other end ahead stays between its ends; one whose other
// end is behind still goes out and loops round.
// The boxes are put in place on the page only; nothing is written.
//   declare/tests/run-verify.sh link-curves

import { loadFixture } from "./fixture.mjs";

export default async ({ drive, expect, page }) => {
  await loadFixture({ drive, page });   // every script runs on maps/fixture/
  // A box with two links, each to a box of its own: the box in the middle, a near one, a far one.
  const ids = await page.evaluate(() => {
    const links = window.__declare.find("app").canvas.surface.childViews.filter((v) => v.edgeId && v.visible);
    const other = (k, id) => (k.from.nodeId == id ? k.to.nodeId : k.to.nodeId == id ? k.from.nodeId : null);
    for (const hub of new Set(links.flatMap((k) => [k.from.nodeId, k.to.nodeId]))) {
      const two = links.filter((k) => other(k, hub));
      const second = two.find((k) => other(k, hub) != other(two[0], hub));
      if (second) return { hub, near: other(two[0], hub), far: other(second, hub), links: [two[0].edgeId, second.edgeId] };
    }
    return null;
  });
  expect(ids != null).toBe(true);

  // Put the near and far boxes by their bottoms' middles, (x, y) from the top middle of the hub,
  // the links from bottom to top; then each curve as points on the canvas, the near one first.
  const curves = async (near, far) => {
    await page.evaluate(({ ids, near, far }) => {
      const a = window.__declare.find("app"), box = (id) => a.canvas.nodeById(id), hub = box(ids.hub);
      const top = { x: hub.x + hub.width / 2, y: hub.y };
      for (const [id, at] of [[ids.near, near], [ids.far, far]]) {
        const b = box(id);
        b.x = top.x + at.x - b.width / 2; b.y = top.y + at.y - b.height;
      }
      for (const k of a.canvas.surface.childViews.filter((v) => ids.links.includes(v.edgeId))) {
        const hubFirst = k.from.nodeId == ids.hub;
        k.sourceChoice = hubFirst ? "top" : "bottom"; k.targetChoice = hubFirst ? "bottom" : "top";
      }
    }, { ids, near, far });
    await drive.settleMotion();
    return page.evaluate(({ ids }) => {
      const kids = window.__declare.find("app").canvas.surface.childViews;
      return ids.links.map((id) => {
        const k = kids.find((v) => v.edgeId == id);
        return Array.from({ length: 81 }, (_, i) => { const p = k.at(i / 80); return { x: p.x + k.x, y: p.y + k.y }; });
      });
    }, { ids });
  };
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const cross = (A, B, shared) => A.slice(1).some((q, i) => B.slice(1).some((s, j) => {
    const p = A[i], r = B[j];
    if (Math.hypot(p.x - shared.x, p.y - shared.y) < 6 || Math.hypot(q.x - shared.x, q.y - shared.y) < 6) return false;
    return side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
  }));
  const between = (P) => {
    const y0 = Math.min(P[0].y, P.at(-1).y), y1 = Math.max(P[0].y, P.at(-1).y);
    return P.every((p) => p.y > y0 - 0.5 && p.y < y1 + 0.5);
  };

  // Jon's case, as it stood on his map, and its mirror image.
  for (const way of [1, -1]) {
    const [near, far] = await curves({ x: way * 221, y: -101 }, { x: way * 607, y: -93 });
    const shared = [near[0], near.at(-1)].find((p) => [far[0], far.at(-1)].some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.5));
    expect(shared != null).toBe(true);
    expect(cross(near, far, shared)).toBe(false);
    expect(between(near)).toBe(true);
    expect(between(far)).toBe(true);
  }

  // The far box's bottom is below the hub's top: the end is behind, so the curve loops past both.
  const [, behind] = await curves({ x: 221, y: -101 }, { x: 400, y: 60 });
  expect(between(behind)).toBe(false);

  // Which points a link ends at: both chosen together, by how the curve runs. Jon's two cases
  // (Dec 18: "suboptimal reattach bottom right was available and is better"), as drawn: boxes 9
  // and 17 apart, where right to left leaves no room. With room, the sides an author chose stay.
  const ends = (a, b, source, target) => page.evaluate(([a, b, source, target]) => {
    const app = window.__declare.find("app"), best = app.bestEnds(a, b, () => false);
    return [app.fits(a, b, source, target), best.source, best.target];
  }, [a, b, source, target]);
  const box = (x, y, width, height) => ({ x, y, width, height });
  expect(await ends(box(43, 63, 240, 95), box(292, 127, 240, 115), "right", "left")).toEqual([false, "bottom-right", "left"]);
  const studio = box(57, 74, 240, 115), goal = box(314, 245, 240, 95);
  expect(await ends(goal, studio, "left", "right")).toEqual([false, "left-top", "bottom-right"]);
  expect(await ends(studio, goal, "right", "left")).toEqual([false, "bottom-right", "left-top"]);
  expect((await ends(box(0, 0, 240, 100), box(340, 40, 240, 100), "right", "left"))[0]).toBe(true);
  expect((await ends(box(0, 0, 240, 100), box(340, 40, 240, 100), "right-bottom", "left"))[0]).toBe(true);
  expect((await ends(box(0, 0, 240, 100), box(340, 40, 240, 100), "left", "right"))[0]).toBe(false);

  // Round the corner, Jon's third case ("it skips product top left in both directions"): a box
  // dropped step by step from beside another to above it, and back. Each drop gives the link the
  // best points there are, saved with the move, the top left among them both ways. Real drops.
  const walk = await page.evaluate(() => {
    const a = window.__declare.find("app"), k = a.canvas.surface.childViews.find((v) => v.edgeId && v.visible);
    return { edge: k.edgeId, still: k.from.nodeId, box: k.to.nodeId };
  });
  const seen = [];
  const steps = [[-220, 0], [-220, -30], [-220, -80], [-220, -120], [-150, -160], [-40, -170]];
  for (const [x, y] of [...steps, ...steps.slice(0, -1).reverse()]) {
    const by = await page.evaluate(({ walk, x, y }) => {
      const a = window.__declare.find("app"), p = a.canvas.nodeById(walk.still), b = a.canvas.nodeById(walk.box);
      p.x = 0; p.y = 0; const dx = x - b.x, dy = y - b.y; b.x = x; b.y = y;
      const ends = a.endsAfter([walk.box], dx, dy);
      a.giveEnds(a.files.findIndex((f) => f.diagram.id == a.diagramId), ends);
      a.faceLinks();
      const k = a.canvas.edgeById(walk.edge), best = a.bestEnds(p, b, () => false);
      return { drawn: [k.fromPort, k.toPort], cost: a.endCost(p, b, k.fromPort, k.toPort), best: best.cost };
    }, { walk, x, y });
    expect(by.cost - by.best).toBeLessThan(81);          // the best, or next to it where another link has that point
    seen.push(by.drawn[0]);
  }
  const there = seen.slice(0, steps.length), back = seen.slice(steps.length - 1).reverse();
  expect(back).toEqual(there);
  expect([there[0].split("-")[0], there.some((s) => s == "top-left"), there.at(-1).split("-")[0]]).toEqual(["left", true, "top"]);
};
