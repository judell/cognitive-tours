/**
 * Arrange a diagram's boxes around its frame box (Dec 11, labels-sides-arrange
 * Part C): boxes linked to the frame go in one band under it, inputs in a
 * column at the left, outputs in a row below the frame's centre, "runs on"
 * boxes in a column at the right; boxes not linked to the frame keep their
 * relative layout as a block below the band. Pure: positions in, positions
 * out. It is the one sanctioned auto-arrangement (CLAUDE.md Key decisions):
 * the app runs it only on a just-made diagram or on request, never on load.
 *
 * Roles come from the link first: the frame is the target = input; the frame
 * is the source = output; a socket end at the other box = runs on. Label
 * words only break a tie, when direction and end symbols say nothing.
 *
 * The frame is drawn centred above the mean centre of the boxes (WaypointGraph
 * computes it, nothing is stored), so the layout is iterated until the row
 * of outputs sits under where the frame will be.
 */
import { makeRoom, type Box } from './make-room';

export type ArrangeRole = 'input' | 'output' | 'runs' | 'other';

export type ArrangeLink = {
  source: string;
  target: string;
  label?: string;
  startMarker?: string;
  endMarker?: string;
};

export const ARRANGE_GAP = 60;

const INPUT_WORDS = /^\s*(feeds?|reads?|inputs?)\b/i;
const OUTPUT_WORDS = /^\s*(makes?|becomes?|writes?)\b/i;
const RUNS_WORDS = /^\s*runs\s+on\b/i;

function roleOf(frameId: string, boxId: string, link: ArrangeLink): ArrangeRole {
  const boxIsSource = link.source === boxId;
  const socketAtBox = (boxIsSource ? link.startMarker : link.endMarker) === 'socket';
  if (socketAtBox) return 'runs';
  if (link.target === frameId) return 'input';
  if (link.source === frameId) return 'output';
  return 'other';
}

function tieBreak(label: string | undefined): ArrangeRole {
  if (!label) return 'other';
  if (RUNS_WORDS.test(label)) return 'runs';
  if (INPUT_WORDS.test(label)) return 'input';
  if (OUTPUT_WORDS.test(label)) return 'output';
  return 'other';
}

/** Each box linked to the frame, with its role (links in order; first decisive one wins). */
export function frameRoles(frameId: string, boxIds: string[], links: ArrangeLink[]): Map<string, ArrangeRole> {
  const ids = new Set(boxIds);
  const roles = new Map<string, ArrangeRole>();
  for (const l of links) {
    const other = l.source === frameId ? l.target : l.target === frameId ? l.source : null;
    if (!other || other === frameId || !ids.has(other)) continue;
    const found = roleOf(frameId, other, l);
    // Direction can't say a link is "other" only when neither end is the frame, which it is; undirected is decided by the label.
    const role = found === 'other' ? tieBreak(l.label) : found;
    const prev = roles.get(other);
    if (!prev || (prev === 'other' && role !== 'other')) roles.set(other, role);
  }
  return roles;
}

const byY = (a: Box, b: Box) => a.y - b.y || (a.id < b.id ? -1 : 1);

/**
 * New positions (only the boxes that move). Empty when no box is linked to
 * the frame, since there is nothing to arrange around.
 */
export function arrangeAroundFrame(
  frameId: string,
  boxes: Box[],
  links: ArrangeLink[],
  gap: number = ARRANGE_GAP,
): Map<string, { x: number; y: number }> {
  const roles = frameRoles(frameId, boxes.map(b => b.id), links);
  if (roles.size === 0) return new Map();

  const linked = boxes.filter(b => roles.has(b.id));
  const unlinked = boxes.filter(b => !roles.has(b.id));
  const group = (r: ArrangeRole) => linked.filter(b => roles.get(b.id) === r);
  const inputs = group('input').sort(byY);
  const runs = group('runs').sort(byY);
  const row = [...group('output').sort((a, b) => a.x - b.x || byY(a, b)), ...group('other').sort((a, b) => a.x - b.x || byY(a, b))];

  const top = Math.min(...boxes.map(b => b.y));
  const rowWidth = row.reduce((s, b) => s + b.w, 0) + Math.max(0, row.length - 1) * gap;
  const unlinkedTop = unlinked.length > 0 ? Math.min(...unlinked.map(b => b.y)) : 0;

  const layout = (m: number): Map<string, { x: number; y: number }> => {
    const out = new Map<string, { x: number; y: number }>();
    let x = m - rowWidth / 2;
    const rowLeft = row.length > 0 ? x : m;
    const rowRight = row.length > 0 ? x + rowWidth : m;
    let bottom = top;
    for (const b of row) {
      out.set(b.id, { x, y: top });
      x += b.w + gap;
      bottom = Math.max(bottom, top + b.h);
    }
    let y = top;
    const inW = inputs.length > 0 ? Math.max(...inputs.map(b => b.w)) : 0;
    for (const b of inputs) {
      out.set(b.id, { x: rowLeft - gap - inW + (inW - b.w), y });
      y += b.h + gap;
    }
    bottom = Math.max(bottom, inputs.length > 0 ? y - gap : top);
    y = top;
    for (const b of runs) {
      out.set(b.id, { x: rowRight + gap, y });
      y += b.h + gap;
    }
    bottom = Math.max(bottom, runs.length > 0 ? y - gap : top);
    const dy = unlinked.length > 0 ? Math.max(0, bottom + gap - unlinkedTop) : 0;
    for (const b of unlinked) out.set(b.id, { x: b.x, y: b.y + dy });
    return out;
  };
  const meanCentre = (pos: Map<string, { x: number; y: number }>) =>
    boxes.reduce((s, b) => s + (pos.get(b.id)?.x ?? b.x) + b.w / 2, 0) / boxes.length;

  // The frame sits over the mean centre of the boxes; settle the outputs under it.
  let m = meanCentre(new Map());
  let pos = layout(m);
  for (let i = 0; i < 12; i++) {
    const next = meanCentre(pos);
    if (Math.abs(next - m) < 0.5) break;
    m = next;
    pos = layout(m);
  }

  const placed = boxes.map(b => {
    const p = pos.get(b.id)!;
    return { ...b, x: Math.round(p.x), y: Math.round(p.y) };
  });
  // Nothing may overlap: push aside whatever the band landed on (the band itself stays).
  const pushed = makeRoom(placed, linked.map(b => b.id), gap);
  const result = new Map<string, { x: number; y: number }>();
  for (const b of placed) {
    const p = pushed.get(b.id) ?? { x: b.x, y: b.y };
    const orig = boxes.find(o => o.id === b.id)!;
    if (p.x !== orig.x || p.y !== orig.y) result.set(b.id, p);
  }
  return result;
}
