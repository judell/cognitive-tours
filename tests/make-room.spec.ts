import { test, expect } from '@playwright/test';
import { makeRoom, MAKE_ROOM_GAP, type Box } from '../app/lib/make-room';
import { keepPositions } from './keep-positions';

keepPositions(test);

// Making room for new waypoints by pushing overlapping ones aside
// (app/lib/make-room.ts): nothing else moves.

const box = (id: string, x: number, y: number, w = 180, h = 60): Box => ({ id, x, y, w, h });
const clear = (a: Box, b: Box) =>
  a.x + a.w + MAKE_ROOM_GAP <= b.x || b.x + b.w + MAKE_ROOM_GAP <= a.x ||
  a.y + a.h + MAKE_ROOM_GAP <= b.y || b.y + b.h + MAKE_ROOM_GAP <= a.y;
const apply = (boxes: Box[], moved: Map<string, { x: number; y: number }>) =>
  boxes.map(b => ({ ...b, ...(moved.get(b.id) ?? {}) }));

test.describe('makeRoom', () => {
  test('pushes an overlapping waypoint aside and leaves the new one and the rest alone', () => {
    // a overlaps by 70 px sideways and 90 px vertically: the short push is right.
    const boxes = [box('new', 0, 0), box('a', 150, 10), box('far', 2000, 2000)];
    const moved = makeRoom(boxes, ['new']);
    expect([...moved.keys()]).toEqual(['a']);
    const after = apply(boxes, moved);
    expect(clear(after[0], after[1])).toBe(true);
    // Pushed the short way (right, since it was to the right), not down.
    expect(after[1].y).toBe(10);
    expect(after[1].x).toBeGreaterThan(after[0].x);
  });

  test('a push can cascade, and order between pusher and pushed is kept', () => {
    const boxes = [box('new', 0, 0), box('a', 150, 0), box('b', 380, 0), box('c', 0, 500)];
    const after = apply(boxes, makeRoom(boxes, ['new']));
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(clear(after[i], after[j])).toBe(true);
    expect(after[0].x).toBeLessThan(after[1].x);
    expect(after[1].x).toBeLessThan(after[2].x);
    expect(after[3]).toEqual(boxes[3]);
  });

  test('nothing moves when nothing overlaps, and the result is the same whatever the order', () => {
    expect(makeRoom([box('new', 0, 0), box('a', 500, 0)], ['new']).size).toBe(0);
    const boxes = [box('new', 0, 0), box('a', 60, 40), box('b', -40, 30)];
    const one = makeRoom(boxes, ['new']);
    const two = makeRoom([...boxes].reverse(), ['new']);
    expect([...one.entries()].sort()).toEqual([...two.entries()].sort());
  });
});
