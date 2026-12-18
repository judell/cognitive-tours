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
};
