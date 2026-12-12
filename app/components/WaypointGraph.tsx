'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  ConnectionMode,
  Controls,
  Handle,
  Panel,
  Position,
  BaseEdge,
  getBezierPath,
  useReactFlow,
  getViewportForBounds,
  reconnectEdge,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type HandleType,
  type NodeTypes,
  type NodeProps,
  type EdgeProps,
  type EdgeTypes,
} from '@xyflow/react';
import { ArrowDownRight, ArrowUpLeft, Boxes, Check, Eye, Route, SquareDashed } from 'lucide-react';
import type { Waypoint, WaypointEdge, FilterState, EdgeMarker, HandleId, Tour, WaypointType } from '@/app/lib/types';
import { HANDLE_IDS, WAYPOINT_TYPES } from '@/app/lib/types';
import { WAYPOINT_COLORS } from '@/app/lib/waypoint-colors';
import { WaypointTypeIcon } from '@/app/lib/waypoint-icons';
import { makeRoom, type Box } from '@/app/lib/make-room';
import { CANVAS_COLOR, MINIMAL_MAP, PRESENTATION } from '@/app/lib/project';

type WaypointNodeData = {
  waypoint: Waypoint;
  /** The stop open in the dialog during a tour: the heavy ring, 1.2×. */
  isActiveTourStep: boolean;
  isCurrentMatch: boolean;
  isNew: boolean;
  /** 1-based position in the active tour; undefined for a non-stop. Amber border and a numbered badge. */
  stopNumber?: number;
  /** The stop whose dialog was closed last ("where you left off"): a dashed amber ring. */
  isLastRead?: boolean;
  /** Stop 1 of a tour just selected, before any stop has been opened (Dec 10): a heavier ring and a pulsing glow, the way in. */
  isStartStop?: boolean;
  /**
   * The frame box (Dec 10, feature-diagrams): the door that opens the diagram
   * shown, drawn in it as its frame. A heavier border, not draggable; a
   * double-click goes up.
   */
  isFrame?: boolean;
  /** Lives on another diagram and appears on this one (Dec 11); drawn the same. */
  appearsHere?: boolean;
  /**
   * A door (Dec 11, soft-door-arrows): the name of the diagram it opens, for
   * the quiet down glyph in its bottom-right corner; onOpen descends. Unset on
   * a waypoint that isn't a door, and on the frame box.
   */
  opensName?: string;
  onOpen?: () => void;
  /** The frame box: the parent diagram's name, for the up glyph in its top-right corner; onUp goes up. */
  upName?: string;
  onUp?: () => void;
};

// The door glyphs (Dec 11, soft-door-arrows): inside the corner, the node's
// own text colour at about 60 % opacity, no fill or border, full strength when
// the node is hovered. A nodrag nopan button that stops the click, so neither
// a drag, a selection nor the card's 250 ms click timer starts.
const DOOR_GLYPH_CLASS =
  'nodrag nopan z-10 p-0 m-0 bg-transparent border-0 cursor-pointer text-current opacity-[0.6] group-hover:opacity-100 hover:opacity-100 focus-visible:opacity-100 leading-none';
const stopGlyphEvent = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * A waypoint's twelve attachment points: three per side, at 20%, 50% and
 * 80%. The map runs in React Flow's loose connection mode, so each is one
 * source handle that a link can start from or be dropped on (two stacked
 * handles of opposite types would make a drop exactly on the dot fail: the
 * element under the pointer wins). `right` comes first, so a link with no
 * stored source point starts at right-middle, as every link did until now.
 */
const HANDLE_SPOTS: { id: HandleId; position: Position; style: React.CSSProperties }[] = [
  { id: 'right', position: Position.Right, style: { top: '50%' } },
  { id: 'right-top', position: Position.Right, style: { top: '20%' } },
  { id: 'right-bottom', position: Position.Right, style: { top: '80%' } },
  { id: 'left', position: Position.Left, style: { top: '50%' } },
  { id: 'left-top', position: Position.Left, style: { top: '20%' } },
  { id: 'left-bottom', position: Position.Left, style: { top: '80%' } },
  { id: 'top', position: Position.Top, style: { left: '50%' } },
  { id: 'top-left', position: Position.Top, style: { left: '20%' } },
  { id: 'top-right', position: Position.Top, style: { left: '80%' } },
  { id: 'bottom', position: Position.Bottom, style: { left: '50%' } },
  { id: 'bottom-left', position: Position.Bottom, style: { left: '20%' } },
  { id: 'bottom-right', position: Position.Bottom, style: { left: '80%' } },
];
const HANDLE_CLASS = '!bg-gray-400';

// Link label, end-symbol and stroke sizes come in four steps, and the graph
// picks the one whose label, times the viewport's zoom, is closest to about
// LINK_TARGET_PX on screen (Dec 11, tours-menu-and-label-size: it replaced
// the Aa button). A diagram fitted near zoom 1 keeps the 10px label; a crowded
// one fitted at 0.6 gets 20px. The first step is already half again the size
// the symbols were first drawn at (12px on a 1px line).
const LINK_SIZE_STEPS = [
  { label: 10, symbol: 18, stroke: 2 },
  { label: 13, symbol: 24, stroke: 2.5 },
  { label: 16, symbol: 30, stroke: 3 },
  { label: 20, symbol: 36, stroke: 3.5 },
] as const;
type LinkSizeStep = (typeof LINK_SIZE_STEPS)[number];
const LINK_TARGET_PX = 12;
// Only change step when the new one is clearly closer (about 10%), so a zoom
// sitting on a band edge doesn't flip back and forth.
const LINK_HYSTERESIS = 0.1;
function linkStepError(step: LinkSizeStep, zoom: number): number {
  return Math.abs(Math.log((step.label * zoom) / LINK_TARGET_PX));
}
function pickLinkStepIndex(zoom: number, current: number): number {
  let best = current;
  let bestErr = linkStepError(LINK_SIZE_STEPS[current], zoom) - LINK_HYSTERESIS;
  LINK_SIZE_STEPS.forEach((s, i) => {
    const err = linkStepError(s, zoom);
    if (err < bestErr) { best = i; bestErr = err; }
  });
  return best;
}

// The tour's path on the map. The bridge (current stop → next) is drawn in
// the narrative's amber, so the dialog's narrative and the line it is about
// match. Where two consecutive stops have no link of their own nothing is
// drawn (the dotted guide line went Dec 11, frame-box-as-stop).
const BRIDGE_COLOR = '#d97706';
// The stops' amber (Tailwind amber-500), for the dashed "where you left off" ring.
const STOP_COLOR = '#f59e0b';
// Where the frame box sits: its top this far above the topmost waypoint.
const FRAME_GAP = 160;
// Margin kept around a stop when a step pans the whole-tour view.
const STEP_MARGIN = 16;
// How long a click on a waypoint waits for a second one before opening the
// dialog (a double-click opens the edit form instead).
const CLICK_OPEN_DELAY = 250;

// Plain CSS for React Flow's own class names. Tailwind's arbitrary variants
// turn `_` into a space, so `react-flow__edge` can't be named in one (an
// earlier `[&_.react-flow__node]:[transition:…]` compiled to `.react-flow
// node` and never applied). Scoped to the canvas wrapper, `.ct-graph`.
const GRAPH_CSS = `
.ct-graph .react-flow__handle { opacity: 0; transition: opacity 150ms; }
.ct-graph .react-flow__node:hover .react-flow__handle,
.ct-graph[data-connecting] .react-flow__handle { opacity: 1; }
.ct-graph .react-flow__edge.ct-dimmed { opacity: 0.2; }
/* A link between two stops of the active tour not yet walked: middle strength. */
.ct-graph .react-flow__edge.ct-tour-link { opacity: 0.6; }
/* The tour's path: ct-trail (walked) and ct-bridge (current stop to the
   next, amber). Their stroke is set on each edge's own style. */
.ct-graph .react-flow__edge:hover .react-flow__edgeupdater,
.ct-graph .react-flow__edge.selected .react-flow__edgeupdater { fill: rgb(59 130 246 / 0.4); }
.ct-graph.ct-room-animating .react-flow__node { transition: transform 300ms ease; }
`;

function WaypointNode({ data, selected }: NodeProps & { data: WaypointNodeData }) {
  const colorClass = WAYPOINT_COLORS[data.waypoint.type];
  const isStop = data.stopNumber !== undefined;
  return (
    <div
      data-current-stop={data.isActiveTourStep ? 'true' : undefined}
      data-current-match={data.isCurrentMatch ? 'true' : undefined}
      data-new={data.isNew ? 'true' : undefined}
      data-tour-stop={isStop ? String(data.stopNumber) : undefined}
      data-last-read={data.isLastRead ? 'true' : undefined}
      data-start-stop={data.isStartStop ? 'true' : undefined}
      data-appears-here={data.appearsHere ? 'true' : undefined}
      data-testid={data.isFrame ? 'frame-box' : undefined}
      data-frame-box={data.isFrame ? 'true' : undefined}
      // The Intro's "Step through a tour" step rings this stop.
      data-start-here={data.isStartStop ? 'tour-controls' : undefined}
      title={
        data.isFrame
          ? 'The diagram you are in. Double-click to go up'
          : data.isNew
            ? 'New: click it, or double-click to write its description'
            : undefined
      }
      // The stop you closed last: a dashed amber ring outside the border
      // (an outline, since ring is a box-shadow and has no dashed form).
      style={data.isLastRead && !data.isActiveTourStep ? { outline: `3px dashed ${STOP_COLOR}`, outlineOffset: 3 } : undefined}
      // nopan: React Flow's double-click zoom skips nodes, so a double-click
      // opens the edit form without also zooming in. Wheel zoom still works.
      // Rings, strongest first: the open stop (or search match), the red
      // "new" halo, a batch selection, the glowing first stop of a tour just
      // selected, then a tour stop's amber border. The frame box keeps its
      // type's colours under a heavier, dark border.
      className={`group nopan px-3 py-2 rounded-lg ${data.isFrame ? 'border-[3px] !border-slate-700' : 'border-2'} transition-transform text-sm font-medium max-w-[180px] shadow-sm ${colorClass} ${
        data.isActiveTourStep || data.isCurrentMatch
          ? 'scale-[1.2] ring-[6px] ring-offset-2 ring-blue-500 shadow-xl shadow-blue-500/60'
          : data.isNew
            // Red "new" halo: added since this browser last looked (app/lib/seen.ts).
            ? 'ring-2 ring-offset-2 ring-red-400 shadow-md shadow-red-400/40'
            : selected
              ? 'ring-2 ring-offset-1 ring-blue-500'
              : data.isStartStop
                // Start here (Dec 10): heavier amber ring, a slow pulse (globals.css).
                ? 'ring-4 ring-offset-1 ring-amber-500 ct-start-pulse'
                : isStop && !data.isLastRead
                  ? 'ring-2 ring-offset-1 ring-amber-500'
                  : ''
      }`}
    >
      {/* The one target-typed handle, under the source `left`: a link with no
          stored target point ends at left-middle, as before. */}
      <Handle type="target" id="left" position={Position.Left} style={{ top: '50%' }} className={HANDLE_CLASS} />
      {isStop && (
        // The stop's number, so a tour's stops can be found by number as well
        // as by name and read in any order.
        <span
          data-testid="stop-badge"
          aria-label={`Stop ${data.stopNumber}`}
          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-bold leading-none flex items-center justify-center shadow-sm pointer-events-none"
        >
          {data.stopNumber}
        </span>
      )}
      <div className="flex items-center gap-1 text-xs mb-0.5">
        {/* The frame box's up arrow leads the type row, so arrow, type icon
            and type name share one centre line (Jon: "vertically align"). */}
        {data.isFrame && data.upName !== undefined && data.onUp && (
          <button
            type="button"
            data-testid="frame-up-marker"
            aria-label={`Back up to ${data.upName}`}
            title={`Back up to ${data.upName}`}
            className={`${DOOR_GLYPH_CLASS} relative -ml-0.5 mr-0.5`}
            onClick={e => {
              e.stopPropagation();
              data.onUp?.();
            }}
            onDoubleClick={stopGlyphEvent}
            onPointerDown={stopGlyphEvent}
            onMouseDown={stopGlyphEvent}
          >
            <ArrowUpLeft size={16} strokeWidth={2.25} aria-hidden />
          </button>
        )}
        <WaypointTypeIcon type={data.waypoint.type} />
        <span className="opacity-60">{data.waypoint.type}</span>
      </div>
      <div className="leading-tight">{data.waypoint.label}</div>
      {/* The amber corner arrow went Dec 10 ("get rid of orange/white arrows");
          it is back, softer, Dec 11 (soft-door-arrows): down in a door's
          bottom-right corner, up at the head of the frame box's type row
          (the stop badge holds top-right). A click does what the
          double-click does. */}
      {data.opensName !== undefined && data.onOpen && (
        <button
          type="button"
          data-testid="door-marker"
          aria-label={`Opens ${data.opensName}`}
          title={`Opens ${data.opensName}`}
          className={`${DOOR_GLYPH_CLASS} absolute bottom-1 right-1`}
          onClick={e => {
            e.stopPropagation();
            data.onOpen?.();
          }}
          onDoubleClick={stopGlyphEvent}
          onPointerDown={stopGlyphEvent}
          onMouseDown={stopGlyphEvent}
        >
          <ArrowDownRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      )}
      {HANDLE_SPOTS.map(h => (
        <Handle key={h.id} type="source" id={h.id} position={h.position} style={h.style} className={HANDLE_CLASS} />
      ))}
    </div>
  );
}

const nodeTypes: NodeTypes = {
  waypointNode: WaypointNode as React.ComponentType<NodeProps>,
};

/**
 * A double line (Dec 11, link-vocabulary; "becomes"): the usual path stroked
 * three times as wide in the line colour, with a one-width stroke in the
 * canvas colour on top, so two parallel strokes show at every link size. The
 * label, markers, reconnect handles and click target are the ordinary edge's.
 */
function DoubleEdge(props: EdgeProps) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, markerStart, markerEnd, label, labelStyle, labelBgPadding, interactionWidth, id } = props;
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const w = Number(style?.strokeWidth ?? 2);
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        labelX={labelX}
        labelY={labelY}
        label={label}
        labelStyle={labelStyle}
        labelBgPadding={labelBgPadding}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={interactionWidth}
        style={{ ...style, strokeWidth: w * 3 }}
      />
      <path
        className="ct-double-inner"
        d={path}
        fill="none"
        stroke={CANVAS_COLOR ?? '#ffffff'}
        strokeWidth={w}
        style={{ pointerEvents: 'none' }}
      />
    </>
  );
}
const edgeTypes: EdgeTypes = { 'ct-double': DoubleEdge };

// React Flow's default edge stroke; the end symbols are filled with it.
const EDGE_STROKE = '#b1b1b7';
const ARROW_MARKER_ID = 'ct-marker-arrow';
const DIAMOND_MARKER_ID = 'ct-marker-diamond';
const CIRCLE_MARKER_ID = 'ct-marker-circle';
const SOCKET_MARKER_ID = 'ct-marker-socket';
const BAR_MARKER_ID = 'ct-marker-bar';
// The same three in the bridge's amber, for the current stop's link to the next.
const BRIDGE_MARKER_SUFFIX = '-bridge';

/**
 * The symbol at one end of a link: the id of one of the <marker> definitions
 * in EdgeMarkerDefs (React Flow wraps a string in url('#…')). Unset: nothing,
 * as every link drew until now. `bridge`: the amber copy.
 */
function markerFor(kind: EdgeMarker | undefined, bridge = false): Edge['markerEnd'] {
  const suffix = bridge ? BRIDGE_MARKER_SUFFIX : '';
  switch (kind) {
    case 'arrow':
      return ARROW_MARKER_ID + suffix;
    case 'diamond':
      return DIAMOND_MARKER_ID + suffix;
    case 'circle':
      return CIRCLE_MARKER_ID + suffix;
    case 'socket':
      return SOCKET_MARKER_ID + suffix;
    case 'bar':
      return BAR_MARKER_ID + suffix;
    default:
      return undefined;
  }
}

/**
 * The three end symbols, defined once inside the canvas and drawn at `size`
 * px (the Aa step's symbol size; the viewBox stays 24 so the shapes scale).
 * userSpaceOnUse: the size is in canvas px, whatever the line's width.
 * Each marker's reference point is its outer tip, so the symbol sits on the
 * line and touches the waypoint; auto-start-reverse turns it round at a
 * link's start. The arrow is drawn here rather than with React Flow's own
 * arrowhead, whose glyph fills only a quarter of its marker box: at the same
 * box size it would be a third the size of the diamond. Its stroke is round
 * and wider than the line at every step, so the line's end hides under the
 * tip.
 */
function EdgeMarkerDefs({ size }: { size: number }) {
  const common = {
    viewBox: '0 0 24 24',
    markerWidth: size,
    markerHeight: size,
    markerUnits: 'userSpaceOnUse',
    refY: 12,
    orient: 'auto-start-reverse',
  } as const;
  const set = (suffix: string, color: string) => (
    <>
      <marker id={ARROW_MARKER_ID + suffix} {...common} refX="21">
        <path d="M5 5 L21 12 L5 19 Z" fill={color} stroke={color} strokeWidth="3" strokeLinejoin="round" />
      </marker>
      <marker id={DIAMOND_MARKER_ID + suffix} {...common} refX="22">
        <path d="M12 2 L22 12 L12 22 L2 12 Z" fill={color} />
      </marker>
      <marker id={CIRCLE_MARKER_ID + suffix} {...common} refX="21">
        <circle cx="12" cy="12" r="9" fill={color} />
      </marker>
      {/* Socket (runs on): an open half-circle, bulging out past the line's
          end, drawn as a stroke. Bar (does not depend on): a short stroke
          across the end. */}
      <marker id={SOCKET_MARKER_ID + suffix} {...common} refX="19">
        <path d="M10 3 A9 9 0 0 1 10 21" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" />
      </marker>
      <marker id={BAR_MARKER_ID + suffix} {...common} refX="20">
        <path d="M20 3 L20 21" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
      </marker>
    </>
  );
  return (
    <svg aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0 }}>
      <defs>
        {set('', EDGE_STROKE)}
        {set(BRIDGE_MARKER_SUFFIX, BRIDGE_COLOR)}
      </defs>
    </svg>
  );
}

/** A link's two ends, with the attachment point at each. */
export interface LinkEnds {
  source: string;
  target: string;
  sourceHandle?: HandleId;
  targetHandle?: HandleId;
}
/**
 * What a reattach changes (see onReconnect): the moved end, both attachment
 * points, and the diagram they are now pinned on.
 */
export type LinkEndsChange = Partial<LinkEnds> & { handlesDiagramId?: string };

/** A box on the map, for choosing the sides a link attaches at. */
interface SideBox { x: number; y: number; w: number; h: number }

/**
 * The sides of two boxes that face each other (Dec 11,
 * link-sides-per-diagram), as the middle attachment points of each: if the
 * horizontal gap between them is the larger, right -> left (or left ->
 * right); otherwise bottom -> top (or top -> bottom). Overlapping boxes have
 * negative gaps; the rule still picks the axis they are further apart on.
 */
export function facingSides(a: SideBox, b: SideBox): { source: HandleId; target: HandleId } {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  const gapX = Math.abs(dx) - (a.w + b.w) / 2;
  const gapY = Math.abs(dy) - (a.h + b.h) / 2;
  if (gapX > gapY) return dx >= 0 ? { source: 'right', target: 'left' } : { source: 'left', target: 'right' };
  return dy >= 0 ? { source: 'bottom', target: 'top' } : { source: 'top', target: 'bottom' };
}

const isHandleId = (id: string | null | undefined): id is HandleId =>
  !!id && (HANDLE_IDS as readonly string[]).includes(id);

interface WaypointGraphProps {
  waypoints: Waypoint[];
  /**
   * The links to draw: both ends in `waypoints`, or one end there and the
   * other the frame box.
   */
  edges: WaypointEdge[];
  /**
   * The frame box (Dec 10, feature-diagrams): the door that opens the diagram
   * shown, drawn in it, centred above its waypoints, as the same waypoint
   * (one React Flow node per id; it is not otherwise on this diagram). Null
   * on the root, which nothing opens.
   */
  frameWaypoint?: Waypoint | null;
  selectedWaypointId: string | null;
  activeTourWaypointIds: string[];
  /**
   * `open`: whether to open the waypoint's dialog. A click does; the search
   * box selects (spotlight and ring) without opening one over itself.
   */
  onSelectWaypoint: (id: string | null, open: boolean) => void;
  /**
   * Double-clicking a node (Dec 10, minimal-map Part A): a door descends into
   * the diagram it opens (the one way down since the card's door row went,
   * later on Dec 10); any other waypoint does nothing (Edit is under the
   * card's More). The handler decides.
   */
  onDescendThrough: (id: string) => void;
  onConnect: (connection: LinkEnds & { label?: string }) => void;
  /** An end of a link dragged to another attachment point (possibly on another waypoint). */
  onReconnectEdge: (id: string, change: LinkEndsChange) => void;
  onDeleteEdge: (id: string) => void;
  /** The link shown in the panel (About this link); clicking or double-clicking a link selects it. */
  selectedEdgeId: string | null;
  onSelectEdge: (id: string | null) => void;
  onDeleteWaypoint: (id: string) => void;
  /** The selection bar's Delete: several waypoints as one action, undone as one. */
  onDeleteWaypoints: (ids: string[]) => void;
  /** How many tour stops, in how many tours, these waypoints have (for the confirm). */
  countTourStops: (ids: string[]) => { stops: number; tours: number };
  onNodePositionChange: (id: string, position: { x: number; y: number }) => void;
  onAddWaypointClick: () => void;
  filterState: FilterState;
  /** "New to you only" in the filter panel: show only these waypoints (null: off). */
  newOnlyIds?: Set<string> | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  tourName?: string;
  tourDescription?: string;
  /**
   * Diagrams (Dec 10): the path from the root to the diagram shown, for the
   * breadcrumb row above the map (the root alone on the root). Each ancestor's
   * name is a link that goes up to that diagram; the current one is last, in
   * bold, and no link (a plain breadcrumb trail; the ↑ Up control went Dec 10).
   * The row shows when the site has more than one diagram, or during a tour
   * (the tour's name joins it).
   */
  diagramPath?: { id: string; name: string }[];
  /**
   * The diagram shown (Dec 11, link-sides-per-diagram): a link's stored
   * attachment points are used only where `handlesDiagramId` names it, and a
   * hand reattach pins them here. Defaults to the breadcrumb's last.
   */
  diagramId?: string;
  diagramCount?: number;
  onGoToDiagram?: (id: string) => void;
  /** During a tour: the index in activeTourWaypointIds of the stop open in
   *  the dialog, else of the stop closed last, else -1 (nothing walked yet).
   *  Stops before it are the trail walked so far; it → next is the bridge. */
  tourStepIndex?: number;
  /** The stop open in the dialog: the heavy ring, 1.2×, drawn on top. Null when no stop is open. */
  currentStopId?: string | null;
  /** The stop whose dialog was closed last: a dashed amber ring. */
  lastReadStopId?: string | null;
  /** Show the Start here arrow on stop 1 (a tour just selected, no stop opened yet). */
  /** Glow stop 1 as the way in: a tour is selected and no stop has been opened yet (Dec 10). */
  highlightStartStop?: boolean;
  /** Filled in by the graph: where a new waypoint should go, in map coordinates (null while the map isn't shown). */
  placementRef?: React.MutableRefObject<(() => { x: number; y: number } | null) | null>;
  /** New to this browser and not yet described: drawn with a red halo. */
  isNewWaypoint?: (w: Waypoint) => boolean;
  /** Waypoints to make room for (pushing overlapping ones aside), once they're on screen. */
  makeRoomFor?: string[];
  onRoomMade?: () => void;
  /** Created in this page view and not yet clicked: the same red halo. */
  justCreatedIds?: string[];
  /** Zoom to these waypoints once they're drawn; a new key asks again. */
  focusRequest?: { ids: string[]; key: number } | null;
  /**
   * Ask for the fit again (Dec 11, new-diagram-and-close-refit Part A): each
   * change runs the same fit as a tour selection (on a minimal map the whole
   * diagram; elsewhere the tour's stops or the diagram). The app bumps it
   * when the card closes on a minimal map, so the diagram comes back whole
   * after the steps' pans; with the setting off it never changes.
   */
  fitRequest: number;
  /**
   * The reading card docked over the map's bottom-right corner (the app
   * renders it): a stop under it counts as off screen for the step rule.
   */
  coveredRef?: React.RefObject<HTMLElement | null>;
  /**
   * The Tours menu under the New waypoint icon (Dec 10, tour-icon): the
   * diagram shown's tours, to select one or none, make an empty one, or
   * delete the active one. The handlers are the app's own (selectTour,
   * createTour, deleteTour), so the menu is a second way to the same state
   * as the header's selector, + New Tour and Edit tour, and the only way on
   * a minimal map, where those are not rendered.
   */
  tours?: Tour[];
  activeTourId?: string | null;
  onSelectTour?: (id: string | null) => void;
  onCreateTour?: (name: string) => void;
  onDeleteTour?: (id: string) => void;
  /** Rename the active tour from its title line (Dec 11, tour-title-in-place). */
  onRenameTour?: (name: string) => void;
  /**
   * Every tour of the site under its home diagram, in the Diagrams menu's
   * order (Dec 11, tours-menu-and-label-size Part A); the menu heads each
   * group with the diagram's name.
   */
  tourGroups?: { id: string; name: string; tours: Tour[] }[];
  /** Told when the menu opens or closes, so the card's Escape yields to it. */
  onTourMenuOpenChange?: (open: boolean) => void;
  /**
   * The New diagram icon between New waypoint and Tours (Dec 11,
   * new-diagram-and-close-refit Part B): its popover takes a name and a
   * waypoint type, and the app makes the diagram, a door to it of that type
   * on the diagram shown, and descends (createDiagramWithDoor).
   */
  onCreateDiagram?: (name: string, type: WaypointType) => void;
  /**
   * The selection bar's Make a diagram (Dec 11, diagrams-menu Part B): the
   * selected waypoints, a name and a door type, and where the door goes (the
   * centre of the selection's bounding box, top-left of a nominal node). The
   * app makes the diagram and the door, moves the waypoints into it and
   * descends (makeDiagramFromSelection).
   */
  onMakeDiagram?: (ids: string[], name: string, type: WaypointType, at: { x: number; y: number }) => void;
  /**
   * The Diagrams menu (Dec 11, diagrams-menu Part A), in the New diagram
   * icon's place: every diagram of the site in tree order (diagramTree in
   * project.ts), each row going there through onGoToDiagram; New diagram in
   * the menu calls onCreateDiagram.
   */
  diagramTree?: { id: string; name: string; depth: number }[];
  /** Told when the menu opens or closes, so the card's Escape yields to it. */
  onDiagramMenuOpenChange?: (open: boolean) => void;
  /**
   * Waypoints in `waypoints` that live on another diagram and appear on this
   * one (Dec 11, waypoint-on-several-diagrams), at their appearance's
   * position. Drawn like any waypoint; a batch delete removes them from this
   * diagram instead of deleting them.
   */
  appearingIds?: Set<string>;
  /** The selection bar's Show on…: show these waypoints on that diagram too. */
  onShowOn?: (ids: string[], diagramId: string) => void;
}

// Roughly a waypoint node's size on screen at zoom 1 (nodes are max-w-[180px]),
// used to keep a newly placed node fully inside the visible map.
const NEW_NODE_WIDTH = 180;
const NEW_NODE_HEIGHT = 60;
const NEW_NODE_MARGIN = 16;

const NO_TOUR_GROUPS: { id: string; name: string; tours: Tour[] }[] = [];
const NO_DIAGRAM_TREE: { id: string; name: string; depth: number }[] = [];
const NO_TOURS: Tour[] = [];
const NO_IDS = new Set<string>();

// The round white buttons above the bottom-left stack (New waypoint, Tours).
const STACK_BUTTON_CLASS =
  'flex items-center justify-center w-[26px] h-[26px] p-1 rounded-full bg-[#fefefe] hover:bg-[#f4f4f4] text-gray-800 shadow-[0_0_2px_1px_rgba(0,0,0,0.08)]';
// A row of the Tours menu.
const MENU_ITEM_CLASS = 'flex items-center gap-1.5 w-full text-left px-2 py-1.5 rounded hover:bg-gray-100 min-w-0';

function Graph({
  waypoints,
  edges,
  frameWaypoint = null,
  selectedWaypointId,
  activeTourWaypointIds,
  onSelectWaypoint,
  onDescendThrough,
  onConnect,
  onReconnectEdge,
  onDeleteEdge,
  selectedEdgeId,
  onSelectEdge,
  onDeleteWaypoints,
  countTourStops,
  onNodePositionChange,
  onAddWaypointClick,
  filterState,
  newOnlyIds,
  searchQuery,
  onSearchChange,
  tourName,
  tourDescription,
  diagramPath = [],
  diagramId: diagramIdProp,
  diagramCount = 1,
  onGoToDiagram,
  tourStepIndex = -1,
  currentStopId = null,
  lastReadStopId = null,
  highlightStartStop = false,
  placementRef,
  isNewWaypoint,
  makeRoomFor,
  onRoomMade,
  justCreatedIds,
  focusRequest,
  fitRequest,
  coveredRef,
  tours = NO_TOURS,
  activeTourId = null,
  tourGroups = NO_TOUR_GROUPS,
  onSelectTour,
  onCreateTour,
  onDeleteTour,
  onRenameTour,
  onTourMenuOpenChange,
  onCreateDiagram,
  onMakeDiagram,
  diagramTree = NO_DIAGRAM_TREE,
  onDiagramMenuOpenChange,
  appearingIds = NO_IDS,
  onShowOn,
}: WaypointGraphProps) {
  // Several waypoints at once: Shift+drag a box, or ⌘/Ctrl-click to add one
  // (React Flow's defaults). The panel's single selection is always part of
  // it, so everything highlighted is what the selection bar acts on.
  const [multiSelected, setMultiSelected] = useState<Set<string>>(() => new Set());
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Each node's measured size, fed back into the node list below. The list
  // is rebuilt from the waypoints on every change, and React Flow takes a
  // node without `measured` as not yet measured: it then has no size for
  // dragging (its "node is not initialized" warning) or for the selection
  // box, which in WebKit (Bram's pane) made a box select every waypoint.
  const [measured, setMeasured] = useState<Map<string, { width: number; height: number }>>(() => new Map());
  const { getNodesBounds, setViewport, setCenter, getInternalNode, getViewport, screenToFlowPosition, getNodes } = useReactFlow();
  const paneRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  // Last cursor position over the map, in window coordinates, and whether it
  // was over the canvas's own controls (+ Add Waypoint, Search).
  const lastCursorRef = useRef<{ x: number; y: number; overControls: boolean } | null>(null);
  // Last click on the map, in map coordinates (so panning or zooming after
  // doesn't shift it): where the next new waypoint goes, while it's in view.
  const lastClickRef = useRef<{ x: number; y: number } | null>(null);

  const onPaneMouseMove = useCallback((e: React.MouseEvent) => {
    const overControls = e.target instanceof Element && !!controlsRef.current?.contains(e.target);
    lastCursorRef.current = { x: e.clientX, y: e.clientY, overControls };
  }, []);

  // A new waypoint goes where you last clicked on the map, if that's still
  // in view. Otherwise under the cursor's last position on the map; just
  // below the canvas controls if that's where the cursor was (the canvas's
  // + Add Waypoint); or in the middle of the view if the cursor never came
  // over the map. Always kept fully inside the visible map.
  useEffect(() => {
    if (!placementRef) return;
    placementRef.current = () => {
      // Not mounted while the map is empty ("Add first waypoint" screen).
      if (!paneRef.current) return null;
      const pane = paneRef.current.getBoundingClientRect();
      const { zoom } = getViewport();
      const w = NEW_NODE_WIDTH * zoom;
      const h = NEW_NODE_HEIGHT * zoom;
      const cursor = lastCursorRef.current;
      const click = lastClickRef.current;
      const topLeft = screenToFlowPosition({ x: pane.left, y: pane.top });
      const bottomRight = screenToFlowPosition({ x: pane.right, y: pane.bottom });
      const clickInView =
        !!click && click.x >= topLeft.x && click.x <= bottomRight.x && click.y >= topLeft.y && click.y <= bottomRight.y;
      let left: number;
      let top: number;
      if (clickInView) {
        left = pane.left + (click.x - topLeft.x) * zoom - w / 2;
        top = pane.top + (click.y - topLeft.y) * zoom - h / 2;
      } else if (cursor?.overControls && controlsRef.current) {
        const controls = controlsRef.current.getBoundingClientRect();
        left = controls.right - w;
        top = controls.bottom + NEW_NODE_MARGIN;
      } else if (cursor) {
        left = cursor.x - w / 2;
        top = cursor.y - h / 2;
      } else {
        left = pane.left + (pane.width - w) / 2;
        top = pane.top + (pane.height - h) / 2;
      }
      left = Math.max(pane.left + NEW_NODE_MARGIN, Math.min(left, pane.right - w - NEW_NODE_MARGIN));
      top = Math.max(pane.top + NEW_NODE_MARGIN, Math.min(top, pane.bottom - h - NEW_NODE_MARGIN));
      const position = screenToFlowPosition({ x: left, y: top });
      // Adding several waypoints in a row from the same spot stacks them in
      // a column rather than exactly on top of each other.
      const taken = (p: { x: number; y: number }) =>
        getNodes().some(
          n => Math.abs(n.position.x - p.x) < NEW_NODE_WIDTH / 2 && Math.abs(n.position.y - p.y) < NEW_NODE_HEIGHT,
        );
      for (let i = 0; i < 20 && taken(position); i++) position.y += NEW_NODE_HEIGHT + NEW_NODE_MARGIN;
      return position;
    };
    return () => {
      placementRef.current = null;
    };
  }, [placementRef, getViewport, screenToFlowPosition, getNodes]);

  // Only the filter panel hides waypoints (by type, and "New to you only");
  // search highlights instead.
  const hiddenNodeIds = useMemo(
    () =>
      new Set(
        waypoints
          .filter(w => !filterState[w.type] || (newOnlyIds != null && !newOnlyIds.has(w.id)))
          .map(w => w.id)
      ),
    [waypoints, filterState, newOnlyIds]
  );

  // Visible waypoints whose label contains the query, alphabetical like the
  // tour stop picker.
  const matchesFor = useCallback(
    (query: string) => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return waypoints
        .filter(w => !hiddenNodeIds.has(w.id) && w.label.toLowerCase().includes(q))
        .sort((a, b) => a.label.localeCompare(b.label))
        .map(w => w.id);
    },
    [waypoints, hiddenNodeIds]
  );
  const matchIds = useMemo(() => matchesFor(searchQuery), [matchesFor, searchQuery]);
  // Which match is current; a new query starts again at the first.
  const [matchCursor, setMatchCursor] = useState({ query: '', index: 0 });
  const matchIndex =
    matchCursor.query === searchQuery && matchCursor.index < matchIds.length ? matchCursor.index : 0;
  const currentMatchId = matchIds[matchIndex] ?? null;
  const searching = matchIds.length > 0;

  const onSearchInput = useCallback(
    (query: string) => {
      onSearchChange(query);
      const first = matchesFor(query)[0];
      if (first) onSelectWaypoint(first, false);
    },
    [onSearchChange, matchesFor, onSelectWaypoint]
  );

  const stepMatch = useCallback(
    (delta: number) => {
      if (matchIds.length === 0) return;
      const index = (matchIndex + delta + matchIds.length) % matchIds.length;
      setMatchCursor({ query: searchQuery, index });
      onSelectWaypoint(matchIds[index], false);
    },
    [matchIds, matchIndex, searchQuery, onSelectWaypoint]
  );

  const frameId = frameWaypoint?.id ?? null;

  // The door glyphs' handlers (Dec 11, soft-door-arrows): the double-click's
  // own, through a ref so the node data stays stable between renders.
  const glyphRef = useRef({ onDescendThrough, onGoToDiagram, parentId: null as string | null });
  glyphRef.current = {
    onDescendThrough,
    onGoToDiagram,
    parentId: diagramPath.length > 1 ? diagramPath[diagramPath.length - 2].id : null,
  };
  const diagramNameOf = useCallback(
    (id: string) => diagramTree.find(d => d.id === id)?.name ?? diagramPath.find(d => d.id === id)?.name ?? 'diagram',
    [diagramTree, diagramPath]
  );
  const parentDiagram = diagramPath.length > 1 ? diagramPath[diagramPath.length - 2] : null;
  const upFromFrame = useCallback(() => {
    const id = glyphRef.current.parentId;
    if (id) glyphRef.current.onGoToDiagram?.(id);
  }, []);

  const nodes: Node[] = useMemo(() => {
    const visible = waypoints.filter(w => !hiddenNodeIds.has(w.id));
    const result: Node[] = visible.map(w => {
          // A search with matches takes over the tour's spotlight.
          const inTour = !searching && activeTourWaypointIds.length > 0;
          const isCurrentStop = inTour && w.id === currentStopId;
          const isCurrentMatch = w.id === currentMatchId;
          // Spotlight: only a search dims anything (the current match leads,
          // other matches recede, the rest fade). During a tour every
          // waypoint stays legible: stops are told apart by their amber
          // border and number, the open one by its ring (Dec 10).
          const stopIndex = activeTourWaypointIds.indexOf(w.id);
          const opacity = searching
            ? isCurrentMatch ? undefined : matchIds.includes(w.id) ? 0.85 : 0.2
            : undefined;
          return {
            id: w.id,
            type: 'waypointNode',
            position: w.position,
            data: {
              waypoint: w,
              isActiveTourStep: isCurrentStop,
              isCurrentMatch,
              isNew: (isNewWaypoint?.(w) ?? false) || !!justCreatedIds?.includes(w.id),
              stopNumber: stopIndex >= 0 ? stopIndex + 1 : undefined,
              isLastRead: inTour && w.id === lastReadStopId,
              isStartStop: inTour && highlightStartStop && stopIndex === 0,
              appearsHere: appearingIds.has(w.id),
              opensName: w.opensDiagramId ? diagramNameOf(w.opensDiagramId) : undefined,
              onOpen: w.opensDiagramId ? () => glyphRef.current.onDescendThrough(w.id) : undefined,
            } satisfies WaypointNodeData,
            selected: multiSelected.has(w.id) || w.id === selectedWaypointId,
            measured: measured.get(w.id),
            // Draw the enlarged current stop above neighbours it grows into.
            zIndex: isCurrentStop || isCurrentMatch ? 1000 : undefined,
            style: opacity !== undefined ? { opacity } : undefined,
          };
        });

    // The frame box is laid out from the diagram's own
    // waypoints (the visible ones; all of them if every one is filtered
    // out), with React Flow's measured sizes where it has them: the frame
    // centred FRAME_GAP above the topmost
    // the bottommost, left to right by the x of their inside ends. Both are
    // recomputed as waypoints load or move, and never saved.
    const extent = visible.length > 0 ? visible : waypoints;
    // A diagram with nothing on it yet (Dec 11, new-diagram-and-close-refit
    // Part B: the one just made from the New diagram icon) still shows the
    // box it is: its frame alone, at the origin.
    if (frameWaypoint) {
      const sizeOf = (id: string) => measured.get(id) ?? { width: NEW_NODE_WIDTH, height: NEW_NODE_HEIGHT };
      let top = extent.length > 0 ? Infinity : FRAME_GAP;
      let bottom = -Infinity;
      let sumCentreX = 0;
      for (const w of extent) {
        const s = sizeOf(w.id);
        top = Math.min(top, w.position.y);
        bottom = Math.max(bottom, w.position.y + s.height);
        sumCentreX += w.position.x + s.width / 2;
      }
      const centreX = extent.length > 0 ? sumCentreX / extent.length : (frameWaypoint ? sizeOf(frameWaypoint.id).width : NEW_NODE_WIDTH) / 2;
      const faded = searching ? { opacity: 0.2 } : undefined;
      if (frameWaypoint) {
        const s = sizeOf(frameWaypoint.id);
        // The door is a member of its diagram (Dec 11, frame-box-as-stop): a
        // tour may open with it, so it carries the stop marks a waypoint here
        // does (badge, amber ring, stop-1 glow, the open stop's ring, the
        // dashed "left off" mark), computed the same way.
        const inTour = !searching && activeTourWaypointIds.length > 0;
        const stopIndex = activeTourWaypointIds.indexOf(frameWaypoint.id);
        const isCurrentStop = inTour && frameWaypoint.id === currentStopId;
        result.push({
          id: frameWaypoint.id,
          type: 'waypointNode',
          position: { x: centreX - s.width / 2, y: top - FRAME_GAP },
          data: {
            waypoint: frameWaypoint,
            isFrame: true,
            isActiveTourStep: isCurrentStop,
            isCurrentMatch: false,
            isNew: false,
            stopNumber: stopIndex >= 0 ? stopIndex + 1 : undefined,
            isLastRead: inTour && frameWaypoint.id === lastReadStopId,
            isStartStop: inTour && highlightStartStop && stopIndex === 0,
            upName: parentDiagram?.name,
            onUp: parentDiagram ? upFromFrame : undefined,
          } satisfies WaypointNodeData,
          draggable: false,
          selected: frameWaypoint.id === selectedWaypointId,
          measured: measured.get(frameWaypoint.id),
          zIndex: isCurrentStop ? 1000 : undefined,
          style: faded,
        });
      }
    }
    return result;
  }, [waypoints, appearingIds, frameWaypoint, selectedWaypointId, multiSelected, measured, activeTourWaypointIds, currentStopId, lastReadStopId, highlightStartStop, hiddenNodeIds, searching, currentMatchId, matchIds, isNewWaypoint, justCreatedIds, diagramNameOf, parentDiagram, upFromFrame]);

  // Closing the dialog clears the app's selection without a click on the
  // canvas, so React Flow never hears that the node was deselected; drop it
  // from the box selection too, or it would keep its blue ring and stay in
  // the next batch. The same whenever the open waypoint changes without a
  // click on the map (Prev, Next, Add to tour; Dec 11,
  // new-diagram-and-close-refit Part A): until then the earlier stop stayed
  // in the box selection and a phantom "2 waypoints selected" bar appeared.
  // A ⌘/Ctrl-click and a shift-drag never change selectedWaypointId, so a
  // real multi-selection is untouched.
  const prevSelectedRef = useRef(selectedWaypointId);
  useEffect(() => {
    const prev = prevSelectedRef.current;
    prevSelectedRef.current = selectedWaypointId;
    if (prev && prev !== selectedWaypointId) {
      setMultiSelected(s => {
        if (!s.has(prev)) return s;
        const next = new Set(s);
        next.delete(prev);
        return next;
      });
    }
  }, [selectedWaypointId]);

  // What the selection bar acts on: the box or ⌘-click selection plus the
  // panel's selected waypoint, visible ones only.
  const batchIds = useMemo(() => {
    const ids = new Set(multiSelected);
    if (selectedWaypointId) ids.add(selectedWaypointId);
    return [...ids].filter(id => !hiddenNodeIds.has(id) && waypoints.some(w => w.id === id));
  }, [multiSelected, selectedWaypointId, hiddenNodeIds, waypoints]);
  // Make a diagram (Dec 11, diagrams-menu Part B): a popover above the
  // selection bar with a name, a door type (default Feature) and Create.
  const [makeDiagramOpen, setMakeDiagramOpen] = useState(false);
  const [makeDiagramName, setMakeDiagramName] = useState('');
  const [makeDiagramType, setMakeDiagramType] = useState<WaypointType>('Feature');
  const makeDiagramRef = useRef<HTMLSpanElement>(null);
  const closeMakeDiagram = useCallback(() => {
    setMakeDiagramOpen(false);
    setMakeDiagramName('');
    setMakeDiagramType('Feature');
  }, []);
  // Show on… (Dec 11, waypoint-on-several-diagrams): a popover above the
  // selection bar listing the other diagrams; picking one shows the selected
  // waypoints there too (the app skips any already on it).
  const [showOnOpen, setShowOnOpen] = useState(false);
  const showOnRef = useRef<HTMLSpanElement>(null);
  const closeShowOn = useCallback(() => setShowOnOpen(false), []);
  const clearBatch = useCallback(() => {
    setMultiSelected(new Set());
    setConfirmingDelete(false);
    closeMakeDiagram();
    setShowOnOpen(false);
  }, [closeMakeDiagram]);
  useEffect(() => {
    if (batchIds.length < 2) closeMakeDiagram();
  }, [batchIds.length, closeMakeDiagram]);
  useEffect(() => {
    if (!showOnOpen) return;
    const handler = (e: PointerEvent) => {
      if (showOnRef.current && !showOnRef.current.contains(e.target as globalThis.Node)) closeShowOn();
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [showOnOpen, closeShowOn]);
  // A click anywhere outside the popover (and its button) cancels it:
  // capture-phase pointerdown, the Tours menu's pattern.
  useEffect(() => {
    if (!makeDiagramOpen) return;
    const handler = (e: PointerEvent) => {
      if (makeDiagramRef.current && !makeDiagramRef.current.contains(e.target as globalThis.Node)) closeMakeDiagram();
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [makeDiagramOpen, closeMakeDiagram]);

  // Escape clears a multi-selection before anything else sees it (capture
  // phase, so the app's Escape never ends a tour because of it). With the
  // Make a diagram popover open it closes the popover and keeps the selection.
  useEffect(() => {
    if (batchIds.length < 2) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (makeDiagramOpen) closeMakeDiagram();
      else if (showOnOpen) closeShowOn();
      else clearBatch();
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [batchIds.length, clearBatch, makeDiagramOpen, closeMakeDiagram, showOnOpen, closeShowOn]);

  // Create (or Enter): the door goes at the centre of the selection's
  // bounding box (measured sizes where React Flow has them, else a nominal
  // node), placed by its top-left as a nominal node. A blank name cancels.
  const submitMakeDiagram = useCallback(() => {
    const name = makeDiagramName.trim();
    if (!name) {
      closeMakeDiagram();
      return;
    }
    const chosen = waypoints.filter(w => batchIds.includes(w.id));
    if (chosen.length < 2) {
      closeMakeDiagram();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const w of chosen) {
      const size = measured.get(w.id) ?? { width: NEW_NODE_WIDTH, height: NEW_NODE_HEIGHT };
      minX = Math.min(minX, w.position.x);
      minY = Math.min(minY, w.position.y);
      maxX = Math.max(maxX, w.position.x + size.width);
      maxY = Math.max(maxY, w.position.y + size.height);
    }
    const at = {
      x: Math.round((minX + maxX) / 2 - NEW_NODE_WIDTH / 2),
      y: Math.round((minY + maxY) / 2 - NEW_NODE_HEIGHT / 2),
    };
    const ids = chosen.map(w => w.id);
    const type = makeDiagramType;
    closeMakeDiagram();
    onMakeDiagram?.(ids, name, type, at);
  }, [makeDiagramName, makeDiagramType, waypoints, batchIds, measured, closeMakeDiagram, onMakeDiagram]);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const tourKey = activeTourWaypointIds.join(',');
  // No stop is followed: the camera fits the tour once (below) and a step
  // pans only if the stop is out of view (the effect after). Opening or
  // closing the dialog never moves the camera.
  // Clearing a search leaves the camera where the search put it.
  const searchHadFocusRef = useRef(false);

  useEffect(() => {
    if (!currentMatchId && searchHadFocusRef.current) {
      searchHadFocusRef.current = false;
      return;
    }
    searchHadFocusRef.current = !!currentMatchId;
    const focusId = currentMatchId;
    // Wait a couple of frames so the tour header (whose height varies with
    // description length, and disappears entirely in full-map mode) has
    // finished resizing the canvas before we measure it.
    //
    // We deliberately use getNodesBounds + setViewport here instead of the
    // fitView() helper: fitView() only takes effect the next time React Flow
    // internally processes a node update (a nodes-prop sync or a per-node
    // resize) — if nothing else happens to trigger that afterward, the fit
    // silently never applies. setViewport() applies immediately.
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const container = paneRef.current;
        if (!container) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width <= 0 || height === 0) return;

        if (focusId) {
          // Center the current search match at a readable zoom: zoom in to
          // at least 1.0 if zoomed out, but don't push an already-close view
          // further.
          const node = getInternalNode(focusId);
          if (node) {
            const { x, y } = node.internals.positionAbsolute;
            const w = node.measured.width ?? 0;
            const h = node.measured.height ?? 0;
            const zoom = Math.min(1.5, Math.max(1, getViewport().zoom));
            setCenter(x + w / 2, y + h / 2, { zoom, duration: 400 });
            return;
          }
        }

        // On a minimal map (Dec 10, NEXT_PUBLIC_MINIMAL_MAP) the whole diagram
        // is fitted, tour or no tour (Jon: "make the diagram fit at launch"):
        // the diagram is the unit of reading there, and a tour's stops may be
        // only part of it. Elsewhere a tour fits its stops, as since Dec 9.
        // A tour may run across diagrams (Dec 11, tour-across-diagrams): only
        // its stops drawn here are fitted, and with none here the diagram is.
        const shownIds = new Set(nodesRef.current.map(n => n.id));
        const stopsHere = tourKey && !MINIMAL_MAP ? tourKey.split(',').filter(id => shownIds.has(id)) : [];
        const fitTour = stopsHere.length > 0;
        const ids = fitTour ? stopsHere : [...shownIds];
        if (ids.length === 0) return;

        const bounds = getNodesBounds(ids);
        if (bounds.width === 0 && bounds.height === 0) return;

        // A tour's overview sits in the upper part of the view, with some
        // room on the right for a rightmost stop's card. (Until Dec 10 the
        // left also made room for the Start here arrow beside stop 1.)
        const padding = fitTour
          ? { top: '10%' as const, bottom: '30%' as const, left: '5%' as const, right: `${Math.max(width * 0.05, 216)}px` as const }
          : ({ top: '8%', bottom: '8%', left: '5%', right: '5%' } as const);
        const viewport = getViewportForBounds(bounds, width, height, 0.05, 1.5, padding);
        setViewport(viewport, { duration: 400 });
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [tourKey, currentMatchId, filterState, fitRequest, getNodesBounds, setViewport, setCenter, getInternalNode, getViewport]);

  // On a step (Prev or Next in the card, from one open stop to another; not
  // on selecting the tour, which the fit above handles, nor on opening a
  // stop by clicking it, which is in view by definition): the map holds
  // still unless the new stop is outside the canvas, or under the reading
  // card (coveredRef), in which case it pans the least distance that brings
  // it into the clear, at the same zoom. A pan or zoom by hand is never
  // undone by a step.
  const lastStepRef = useRef<{ tourKey: string; stopId: string | null }>({ tourKey: '', stopId: null });
  useEffect(() => {
    const prev = lastStepRef.current;
    lastStepRef.current = { tourKey, stopId: currentStopId };
    const isStep = prev.tourKey === tourKey && prev.stopId !== null && currentStopId !== null && prev.stopId !== currentStopId;
    if (!isStep || searching) return;
    const stopId = currentStopId;
    const frame = requestAnimationFrame(() => {
      const container = paneRef.current;
      const node = getInternalNode(stopId);
      if (!container || !node) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height === 0) return;
      const { x: tx, y: ty, zoom } = getViewport();
      const { x, y } = node.internals.positionAbsolute;
      const w = (node.measured.width ?? NEW_NODE_WIDTH) * zoom;
      const h = (node.measured.height ?? NEW_NODE_HEIGHT) * zoom;
      const sx = x * zoom + tx;
      const sy = y * zoom + ty;
      const left = sx - STEP_MARGIN;
      const right = sx + w + STEP_MARGIN;
      const top = sy - STEP_MARGIN;
      const bottom = sy + h + STEP_MARGIN;
      // The least shift on each axis; if the view is too small for both
      // edges, the stop's own side (left, top) wins.
      let dx = 0;
      if (right > width) dx = width - right;
      if (left + dx < 0) dx = -left;
      let dy = 0;
      if (bottom > height) dy = height - bottom;
      if (top + dy < 0) dy = -top;
      // Under the card: shift it clear along one axis, the shorter way (left
      // of the card or above it), as long as that keeps it on the canvas.
      const card = coveredRef?.current;
      if (card) {
        const c = card.getBoundingClientRect();
        const r = container.getBoundingClientRect();
        const cLeft = c.left - r.left;
        const cTop = c.top - r.top;
        const cRight = cLeft + c.width;
        const cBottom = cTop + c.height;
        const covered = right + dx > cLeft && left + dx < cRight && bottom + dy > cTop && top + dy < cBottom;
        if (covered) {
          const shiftLeft = cLeft - (right + dx);
          const shiftUp = cTop - (bottom + dy);
          const leftFits = left + dx + shiftLeft >= 0;
          const upFits = top + dy + shiftUp >= 0;
          if (leftFits && (!upFits || Math.abs(shiftLeft) <= Math.abs(shiftUp))) dx += shiftLeft;
          else if (upFits) dy += shiftUp;
          else dx += shiftLeft;
        }
      }
      if (dx === 0 && dy === 0) return;
      setViewport({ x: tx + dx, y: ty + dy, zoom }, { duration: 400 });
    });
    return () => cancelAnimationFrame(frame);
  }, [tourKey, currentStopId, searching, getInternalNode, getViewport, setViewport, coveredRef]);

  // Link label size follows the zoom. React Flow measures a label's
  // background only when the label text changes, so on a step change the
  // labels are left out for one frame and come back at the new size. Read
  // after every move ends (fits, and hand pans and zooms once they settle),
  // never mid-gesture, and once after the initial fit.
  const [linkStepIdx, setLinkStepIdx] = useState(0);
  const linkStepRef = useRef(0);
  const [relabelling, setRelabelling] = useState(false);
  const linkSize = LINK_SIZE_STEPS[linkStepIdx];
  const linkLabelSize = linkSize.label;
  const updateLinkStep = useCallback((zoom: number) => {
    const next = pickLinkStepIndex(zoom, linkStepRef.current);
    if (next === linkStepRef.current) return;
    linkStepRef.current = next;
    setLinkStepIdx(next);
    setRelabelling(true);
    requestAnimationFrame(() => setRelabelling(false));
  }, []);
  const onGraphMoveEnd = useCallback((_e: unknown, viewport: { zoom: number }) => {
    updateLinkStep(viewport.zoom);
  }, [updateLinkStep]);
  const onGraphInit = useCallback(() => {
    // The initial fit applies a frame or two after init.
    requestAnimationFrame(() => requestAnimationFrame(() => updateLinkStep(getViewport().zoom)));
  }, [updateLinkStep, getViewport]);

  // The tour's path, in both views: each pair of consecutive stops walked so
  // far (i → i+1 with i+1 ≤ current) is the trail; the current stop → next is
  // the bridge. Keyed "a|b" in stop order; a link either way round counts.
  const tourPath = useMemo(() => {
    const trail = new Map<string, number>();
    let bridge: { key: string; index: number } | null = null;
    if (searching || activeTourWaypointIds.length < 2) return { trail, bridge };
    for (let i = 0; i < activeTourWaypointIds.length - 1; i++) {
      const key = `${activeTourWaypointIds[i]}|${activeTourWaypointIds[i + 1]}`;
      if (i < tourStepIndex) trail.set(key, i);
      else if (i === tourStepIndex) bridge = { key, index: i };
    }
    return { trail, bridge };
  }, [activeTourWaypointIds, tourStepIndex, searching]);

  // Where each link attaches on this diagram (Dec 11, link-sides-per-diagram):
  // the points pinned by hand if they were pinned on this diagram, else the
  // sides of its two boxes that face each other here (positions as drawn,
  // the frame box's and appearances' included, and measured sizes), so a
  // dragged box re-picks its links' sides as it moves. Computed, never saved.
  const shownDiagramId = diagramIdProp ?? diagramPath[diagramPath.length - 1]?.id ?? null;
  const edgeSides = useMemo(() => {
    const boxes = new Map<string, SideBox>();
    for (const n of nodes) {
      boxes.set(n.id, {
        x: n.position.x,
        y: n.position.y,
        w: n.measured?.width ?? NEW_NODE_WIDTH,
        h: n.measured?.height ?? NEW_NODE_HEIGHT,
      });
    }
    const sides = new Map<string, { source?: HandleId; target?: HandleId }>();
    for (const e of edges) {
      const pinned = !!shownDiagramId && e.handlesDiagramId === shownDiagramId;
      const a = boxes.get(e.source);
      const b = boxes.get(e.target);
      const facing = a && b ? facingSides(a, b) : undefined;
      sides.set(e.id, {
        source: (pinned ? e.sourceHandle : undefined) ?? facing?.source,
        target: (pinned ? e.targetHandle : undefined) ?? facing?.target,
      });
    }
    return sides;
  }, [nodes, edges, shownDiagramId]);

  const rfEdges: Edge[] = useMemo(() => {
    const pairKey = (a: string, b: string) => `${a}|${b}`;
    const result: Edge[] = edges
      .filter(e => !hiddenNodeIds.has(e.source) && !hiddenNodeIds.has(e.target))
      .map(e => {
        // Full strength only between two matches (or two tour stops).
        const lit = searching ? matchIds : activeTourWaypointIds;
        let dimmed = lit.length > 0 && !(lit.includes(e.source) && lit.includes(e.target));
        const tourLinkBetweenStops = !searching && !dimmed && lit.length > 0;
        let tourLink = false;
        const forward = pairKey(e.source, e.target);
        const backward = pairKey(e.target, e.source);
        const isTrail = tourPath.trail.has(forward) || tourPath.trail.has(backward);
        const isBridge = !!tourPath.bridge && (tourPath.bridge.key === forward || tourPath.bridge.key === backward);
        if (!isTrail && !isBridge) {
          // During a tour, a link between two stops off the path (or, before
          // any stop is open, every one) is a tour link at middle strength.
          if (tourLinkBetweenStops) tourLink = true;
          else if (tourPath.trail.size > 0 || tourPath.bridge) dimmed = true;
        }
        const stroke = isBridge || isTrail ? linkSize.stroke * 1.5 : linkSize.stroke;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          // Pinned here, or facing (edgeSides above).
          sourceHandle: edgeSides.get(e.id)?.source,
          targetHandle: edgeSides.get(e.id)?.target,
          // A dimmed link keeps its label; the edge's class fades the whole group.
          label: relabelling ? undefined : e.label,
          labelStyle: { fontSize: linkLabelSize },
          labelBgPadding: [linkLabelSize * 0.4, linkLabelSize * 0.2],
          selected: e.id === selectedEdgeId,
          // Dimmed as a whole (the class is styled on the canvas wrapper
          // below), so the end symbols fade with the line.
          className: dimmed ? 'ct-dimmed' : tourLink ? 'ct-tour-link' : isBridge ? 'ct-bridge' : isTrail ? 'ct-trail' : undefined,
          type: e.lineStyle === 'double' ? 'ct-double' : undefined,
          markerStart: markerFor(e.startMarker, isBridge),
          markerEnd: markerFor(e.endMarker, isBridge),
          // Drawn above the dimmed links.
          zIndex: isBridge || isTrail ? 1 : undefined,
          // The Aa step's stroke (half again on the path); dashes four
          // strokes long, gaps two and a half.
          style: {
            stroke: isBridge ? BRIDGE_COLOR : undefined,
            strokeWidth: stroke,
            strokeDasharray:
              e.lineStyle === 'dashed' ? `${stroke * 4} ${stroke * 2.5}` :
              e.lineStyle === 'dotted' ? `0 ${stroke * 3}` : undefined,
            strokeLinecap: e.lineStyle === 'dotted' ? 'round' : undefined,
          },
        };
      });
    return result;
  }, [edges, edgeSides, activeTourWaypointIds, tourPath, selectedEdgeId, hiddenNodeIds, searching, matchIds, linkLabelSize, linkSize, relabelling]);

  const [pendingConnection, setPendingConnection] = useState<LinkEnds | null>(null);
  const [pendingLabel, setPendingLabel] = useState('');

  // While a link is being drawn or an end dragged, every attachment point
  // shows (React Flow reports a reconnect through onConnectStart/End too).
  const [connecting, setConnecting] = useState(false);
  const onConnectStart = useCallback(() => setConnecting(true), []);
  const onConnectEnd = useCallback(() => setConnecting(false), []);
  // Which end of a link is being dragged, so only that end's point changes.
  // React Flow reports the type of the end that stays put (the connection is
  // drawn from it), so the dragged end is the other one.
  const reconnectingEndRef = useRef<HandleType | null>(null);
  const onReconnectStart = useCallback((_: unknown, __: Edge, fixedEnd: HandleType) => {
    reconnectingEndRef.current = fixedEnd === 'source' ? 'target' : 'source';
  }, []);

  // Dropped on an attachment point: the dragged end moves there, the other
  // end stays exactly where it is drawn. Dropped on empty canvas, React Flow
  // never calls this, and the link stays: detaching never deletes. The moved
  // end's waypoint is sent only if it is another one (Dec 11,
  // frame-box-as-stop), never the fixed end's, so a handle-only change never
  // asks the server to check the link's diagrams. Both attachment points are
  // sent, the fixed end's as drawn here (pinned or facing), and pinned on
  // this diagram (Dec 11, link-sides-per-diagram): elsewhere the link keeps
  // choosing its facing sides.
  const onReconnect = useCallback(
    (oldEdge: Edge, connection: Connection) => {
      const [moved] = reconnectEdge(oldEdge, connection, [oldEdge], { shouldReplaceId: false });
      const draggedEnd = reconnectingEndRef.current;
      reconnectingEndRef.current = null;
      if (!moved) return;
      const change: LinkEndsChange = {};
      if (draggedEnd === 'source') {
        if (moved.source !== oldEdge.source) change.source = moved.source;
        if (isHandleId(moved.sourceHandle)) change.sourceHandle = moved.sourceHandle;
        change.targetHandle = isHandleId(oldEdge.targetHandle) ? oldEdge.targetHandle : 'left';
      } else {
        if (moved.target !== oldEdge.target) change.target = moved.target;
        if (isHandleId(moved.targetHandle)) change.targetHandle = moved.targetHandle;
        change.sourceHandle = isHandleId(oldEdge.sourceHandle) ? oldEdge.sourceHandle : 'right';
      }
      if (shownDiagramId) change.handlesDiagramId = shownDiagramId;
      onReconnectEdge(oldEdge.id, change);
    },
    [onReconnectEdge, shownDiagramId]
  );

  // Make room (app/lib/make-room.ts): push waypoints that overlap the given
  // ones aside, like moving stickies; nothing else moves. Sizes come from
  // React Flow's measurements (180x60 for one not drawn, e.g. filtered out).
  const [roomAnimating, setRoomAnimating] = useState(false);
  const runMakeRoom = useCallback(
    (fixedIds: string[]) => {
      const boxes: Box[] = waypoints.map(w => {
        const internal = getInternalNode(w.id);
        const pos = internal?.position ?? w.position;
        return { id: w.id, x: pos.x, y: pos.y, w: internal?.measured.width ?? 180, h: internal?.measured.height ?? 60 };
      });
      const moved = makeRoom(boxes, fixedIds);
      if (moved.size === 0) return;
      setRoomAnimating(true);
      moved.forEach((pos, id) => onNodePositionChange(id, pos));
      setTimeout(() => setRoomAnimating(false), 400);
    },
    [waypoints, getInternalNode, onNodePositionChange]
  );

  // Once every waypoint to make room for has been drawn and measured.
  useEffect(() => {
    if (!makeRoomFor || makeRoomFor.length === 0) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const ready = makeRoomFor.every(id => getInternalNode(id)?.measured.width || hiddenNodeIds.has(id));
      if (ready || ++tries > 30) {
        runMakeRoom(makeRoomFor);
        onRoomMade?.();
      } else {
        frame = requestAnimationFrame(attempt);
      }
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [makeRoomFor, getInternalNode, hiddenNodeIds, runMakeRoom, onRoomMade]);

  // Zoom to what was just added: one waypoint is centred at a readable zoom
  // (1.0 to 1.5, as for a tour stop); several are fitted. Waits a few
  // frames, after the map's own first fit, until they've been measured.
  const focusKey = focusRequest ? `${focusRequest.key}:${focusRequest.ids.join(',')}` : '';
  useEffect(() => {
    if (!focusRequest || focusRequest.ids.length === 0) return;
    const ids = focusRequest.ids;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      tries++;
      const measured = ids.filter(id => getInternalNode(id)?.measured.width);
      const container = paneRef.current;
      if ((tries < 4 || measured.length < ids.length) && tries < 30) {
        frame = requestAnimationFrame(attempt);
        return;
      }
      if (!container || measured.length === 0) return;
      const width = container.clientWidth;
      if (width <= 0) return;
      if (measured.length === 1) {
        const node = getInternalNode(measured[0])!;
        const { x, y } = node.internals.positionAbsolute;
        const zoom = Math.min(1.5, Math.max(1, getViewport().zoom));
        setCenter(x + (node.measured.width ?? 0) / 2, y + (node.measured.height ?? 0) / 2, {
          zoom,
          duration: 400,
        });
      } else {
        const bounds = getNodesBounds(measured);
        const pad = { top: '15%', bottom: '15%', left: '10%', right: '10%' } as const;
        setViewport(getViewportForBounds(bounds, width, container.clientHeight, 0.05, 1.5, pad), { duration: 400 });
      }
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
    // The key decides when to run; the ids come with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, getInternalNode, getViewport, setCenter, getNodesBounds, setViewport]);

  // Dropping a waypoint on others pushes them aside. The frame box isn't
  // draggable; should a drag end on it anyway, nothing moves and nothing is
  // saved.
  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.id === frameId) return;
      runMakeRoom([node.id]);
    },
    [runMakeRoom, frameId]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const sizes = changes.filter(c => c.type === 'dimensions' && c.dimensions);
      if (sizes.length > 0) {
        setMeasured(prev => {
          let next: typeof prev | null = null;
          for (const c of sizes) {
            if (c.type !== 'dimensions' || !c.dimensions) continue;
            const was = prev.get(c.id);
            if (was && was.width === c.dimensions.width && was.height === c.dimensions.height) continue;
            (next ??= new Map(prev)).set(c.id, { width: c.dimensions.width, height: c.dimensions.height });
          }
          return next ?? prev;
        });
      }
      const selects = changes.filter(c => c.type === 'select');
      if (selects.length > 0) {
        setMultiSelected(prev => {
          const next = new Set(prev);
          for (const c of selects) {
            if (c.type !== 'select') continue;
            if (c.selected) next.add(c.id);
            else next.delete(c.id);
          }
          return next;
        });
        setConfirmingDelete(false);
      }
      changes.forEach(change => {
        // The frame box's position is computed, never saved.
        if (change.type === 'position' && change.position && change.id !== frameId) {
          onNodePositionChange(change.id, change.position);
        }
      });
    },
    [onNodePositionChange, frameId]
  );

  // React Flow's own selection changes: a click on a waypoint or the canvas
  // deselects the shown link. Selecting one is onEdgeClick's job (below):
  // React Flow also selects the links between the waypoints of a box
  // selection, and those must not open the link's dialog over the selection
  // bar (they stay unselected, since the link's selected flag is ours).
  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      for (const change of changes) {
        if (change.type === 'remove') onDeleteEdge(change.id);
        if (change.type === 'select' && !change.selected && change.id === selectedEdgeId) onSelectEdge(null);
      }
    },
    [onDeleteEdge, onSelectEdge, selectedEdgeId]
  );

  // A new link between two waypoints (a self-loop or duplicate is refused by
  // the app with a message). It records no attachment points and pins
  // nothing (Dec 11, link-sides-per-diagram): it attaches at the facing
  // sides on every diagram until an end is reattached by hand.
  const handleConnect = useCallback(
    (connection: Connection) => {
      // The frame box takes links like any waypoint (Dec 11,
      // frame-box-links): the server counts the door as one of its
      // diagram's waypoints.
      if (!connection.source || !connection.target) return;
      setPendingConnection({ source: connection.source, target: connection.target });
      setPendingLabel('');
    },
    []
  );

  const confirmConnect = useCallback(() => {
    if (!pendingConnection) return;
    onConnect({ ...pendingConnection, label: pendingLabel.trim() || undefined });
    setPendingConnection(null);
  }, [pendingConnection, pendingLabel, onConnect]);

  const cancelConnect = useCallback(() => {
    setPendingConnection(null);
  }, []);

  // Clicking a waypoint opens its card, and also ends a search, so there's
  // no box to clear. A ⌘/Ctrl-click adds the waypoint to the batch selection
  // (React Flow's own multi-select) instead of opening anything. The card
  // opens after a short pause, which a double-click cancels: opened at once,
  // it could land over the waypoint and take the second click of a
  // double-click, and double-click to descend through a door (Dec 10; to
  // edit, Nov 4 to Dec 10) would not fire.
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
  }, []);
  // The Tours menu (Dec 10, tour-icon), above the Route button in the
  // bottom-left stack: every tour of the site, under its home diagram, to select (the active one
  // checked), None, New tour (a name box in the menu; Enter or Create makes
  // an empty tour of this diagram and selects it) and, during a tour, Delete
  // tour (asks first, in the editor's words). Grouped and ordered as the
  // header's selector lists them (tourGroups).
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  const [namingTour, setNamingTour] = useState(false);
  const [newTourName, setNewTourName] = useState('');
  const [confirmingTourDelete, setConfirmingTourDelete] = useState(false);
  const tourMenuRef = useRef<HTMLDivElement>(null);
  const activeTour = tours.find(t => t.id === activeTourId) ?? null;
  const closeTourMenu = useCallback(() => {
    setTourMenuOpen(false);
    setNamingTour(false);
    setNewTourName('');
  }, []);
  const cancelNaming = useCallback(() => {
    setNamingTour(false);
    setNewTourName('');
  }, []);
  // Enter or Create: a blank name cancels the name box, as Escape does.
  const submitNewTour = useCallback(() => {
    const name = newTourName.trim();
    if (!name) {
      cancelNaming();
      return;
    }
    onCreateTour?.(name);
    closeTourMenu();
  }, [newTourName, onCreateTour, cancelNaming, closeTourMenu]);
  // The app blocks the card's Escape while the menu is open (else one Escape
  // would close both). Reset on unmount: the graph remounts per diagram.
  useEffect(() => {
    onTourMenuOpenChange?.(tourMenuOpen);
    return () => onTourMenuOpenChange?.(false);
  }, [tourMenuOpen, onTourMenuOpenChange]);
  // A click anywhere else closes the menu: capture-phase pointerdown, the
  // filter panel's pattern, since React Flow stops mousedown bubbling from
  // the canvas.
  useEffect(() => {
    if (!tourMenuOpen) return;
    const handler = (e: PointerEvent) => {
      if (tourMenuRef.current && !tourMenuRef.current.contains(e.target as globalThis.Node)) closeTourMenu();
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [tourMenuOpen, closeTourMenu]);
  // Escape (capture phase, so it never reaches anything that could leave a
  // tour): with the question open it keeps the tour; with the name box open
  // it cancels the name; else it closes the menu.
  useEffect(() => {
    if (!tourMenuOpen && !confirmingTourDelete) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (confirmingTourDelete) setConfirmingTourDelete(false);
      else if (namingTour) cancelNaming();
      else closeTourMenu();
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [tourMenuOpen, namingTour, confirmingTourDelete, cancelNaming, closeTourMenu]);

  // The Diagrams menu (Dec 11, diagrams-menu Part A), above its Boxes button
  // between New waypoint and Tours, in the New diagram popover's place: every
  // diagram of the site as a tree (the diagram shown checked; a click goes
  // there as a breadcrumb link does), then New diagram, which reveals the
  // popover's name box, door-type select (default Feature) and Create inside
  // the menu. Enter or Create hands the pair to the app
  // (createDiagramWithDoor); a blank name or Escape cancels the box and the
  // menu stays. Click-away and Escape follow the Tours menu's pattern, and the
  // app is told the menu is open, so the card's Escape yields to it.
  const [diagramMenuOpen, setDiagramMenuOpen] = useState(false);
  const [namingDiagram, setNamingDiagram] = useState(false);
  const [newDiagramName, setNewDiagramName] = useState('');
  const [newDiagramType, setNewDiagramType] = useState<WaypointType>('Feature');
  const diagramMenuRef = useRef<HTMLDivElement>(null);
  const currentDiagramId = diagramPath[diagramPath.length - 1]?.id ?? null;
  const cancelNamingDiagram = useCallback(() => {
    setNamingDiagram(false);
    setNewDiagramName('');
    setNewDiagramType('Feature');
  }, []);
  const closeDiagramMenu = useCallback(() => {
    setDiagramMenuOpen(false);
    cancelNamingDiagram();
  }, [cancelNamingDiagram]);
  const submitNewDiagram = useCallback(() => {
    const name = newDiagramName.trim();
    if (!name) {
      cancelNamingDiagram();
      return;
    }
    onCreateDiagram?.(name, newDiagramType);
    closeDiagramMenu();
  }, [newDiagramName, newDiagramType, onCreateDiagram, cancelNamingDiagram, closeDiagramMenu]);
  useEffect(() => {
    onDiagramMenuOpenChange?.(diagramMenuOpen);
    return () => onDiagramMenuOpenChange?.(false);
  }, [diagramMenuOpen, onDiagramMenuOpenChange]);
  useEffect(() => {
    if (!diagramMenuOpen) return;
    const handler = (e: PointerEvent) => {
      if (diagramMenuRef.current && !diagramMenuRef.current.contains(e.target as globalThis.Node)) closeDiagramMenu();
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [diagramMenuOpen, closeDiagramMenu]);
  useEffect(() => {
    if (!diagramMenuOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (namingDiagram) cancelNamingDiagram();
      else closeDiagramMenu();
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [diagramMenuOpen, namingDiagram, cancelNamingDiagram, closeDiagramMenu]);

  const onNodeClick = useCallback(
    (e: React.MouseEvent, node: Node) => {
      // Clicking a waypoint: the next new one goes just below it, not on it.
      const h = getInternalNode(node.id)?.measured.height ?? NEW_NODE_HEIGHT;
      const wNode = getInternalNode(node.id)?.measured.width ?? NEW_NODE_WIDTH;
      lastClickRef.current = { x: node.position.x + wNode / 2, y: node.position.y + h + NEW_NODE_HEIGHT };
      if (e.metaKey || e.ctrlKey) return;
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
      // The second click of a double-click: the double-click handler takes it.
      if (e.detail > 1) return;
      clickTimerRef.current = setTimeout(() => {
        clickTimerRef.current = null;
        onSelectWaypoint(node.id, true);
        if (searchQuery) onSearchChange('');
      }, CLICK_OPEN_DELAY);
    },
    [onSelectWaypoint, searchQuery, onSearchChange, getInternalNode]
  );

  // Double-click: the frame box goes up to the parent diagram, as the breadcrumb's ancestor link does;
  // a door descends; anything else does nothing (onDescendThrough decides).
  const onNodeDoubleClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
      if (node.id === frameId) {
        const parent = diagramPath[diagramPath.length - 2];
        if (parent) onGoToDiagram?.(parent.id);
        return;
      }
      onDescendThrough(node.id);
    },
    [onDescendThrough, onGoToDiagram, frameId, diagramPath]
  );

  const onPaneClick = useCallback((e: React.MouseEvent) => {
    lastClickRef.current = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    onSelectWaypoint(null, false);
    if (searchQuery) onSearchChange('');
  }, [onSelectWaypoint, searchQuery, onSearchChange, screenToFlowPosition]);

  // A click (or double-click) on a link opens About this link in the card;
  // Delete lives there, where it can be seen before it happens.
  const onEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      if (edge.id !== selectedEdgeId) onSelectEdge(edge.id);
    },
    [onSelectEdge, selectedEdgeId]
  );

  // The tour's description opens from an eye icon beside the title into a
  // dialog, instead of taking a row above the map (Jon, Dec 9: "The tour
  // description is showing up valuable screen real estate... put a little
  // eye in a circle icon next to the title. And it opens up into a modal").
  const [describingTour, setDescribingTour] = useState(false);
  const describedTour = tourDescription?.trim() ?? '';
  // Renaming the tour in place (Dec 11): the name becomes a wrapping text area.
  const [renamingTour, setRenamingTour] = useState(false);
  const [tourNameDraft, setTourNameDraft] = useState('');
  const tourNameRef = useRef<HTMLTextAreaElement>(null);
  const cancelTourRename = useCallback(() => setRenamingTour(false), []);
  const saveTourRename = () => {
    const next = tourNameDraft.replace(/\s*[\r\n]+\s*/g, ' ').trim();
    if (!next) return;
    if (next !== tourName) onRenameTour?.(next);
    setRenamingTour(false);
  };
  useEffect(() => {
    if (!renamingTour) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setRenamingTour(false);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [renamingTour]);
  useEffect(() => {
    const el = tourNameRef.current;
    if (!renamingTour || !el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 84)}px`;
  }, [renamingTour, tourNameDraft]);
  // The tour ending (or another one starting) closes an open box.
  useEffect(() => {
    setRenamingTour(false);
  }, [tourName]);

  // Escape closes the dialog and nothing else: capture phase, so no other
  // Escape handler sees it.
  useEffect(() => {
    if (!describingTour) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setDescribingTour(false);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [describingTour]);

  // The row above the map (Dec 10): the breadcrumb of diagrams, from the
  // root to the one shown, at the left; the tour's name (and the eye that
  // opens its description) in the middle during a tour. Shown when the site
  // has more than one diagram or a tour is running; on a one-diagram site
  // with no tour it takes no room, as before. A plain breadcrumb trail
  // (minimal-map Part A, Dec 10; the ↑ Up control went): "Overview › Podcast",
  // each ancestor a link that goes to it, the current diagram last, in bold
  // and no link. The browser's Back still goes up. DiagramMenu (the app)
  // portals rename/delete into this nav and listens for clicks on
  // breadcrumb-current: keep the nav and that testid.
  const isRoot = diagramPath.length <= 1;
  const showBreadcrumb = diagramCount > 1 || diagramPath.length > 1;
  const breadcrumb = showBreadcrumb && (
    <nav aria-label="Diagrams" data-testid="breadcrumb" className="flex items-center gap-1 min-w-0 text-sm">
      <ol className="flex items-center gap-1 min-w-0">
        {diagramPath.map((d, i) => {
          const last = i === diagramPath.length - 1;
          return (
            <li key={d.id} className="flex items-center gap-1 min-w-0">
              {i > 0 && <span aria-hidden="true" className="text-gray-400">›</span>}
              {last ? (
                <span aria-current="page" data-testid="breadcrumb-current" className="font-bold text-gray-900 truncate max-w-[24ch]" title={d.name}>
                  {d.name}
                </span>
              ) : (
                <button
                  onClick={() => onGoToDiagram?.(d.id)}
                  data-testid="breadcrumb-item"
                  title={`Go to ${d.name}`}
                  className="text-blue-700 hover:text-blue-900 underline-offset-2 hover:underline truncate max-w-[24ch]"
                >
                  {d.name}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );

  const tourHeader = (tourName || showBreadcrumb) && (
    <div
      data-testid="tour-header"
      className="shrink-0 bg-white border-b border-gray-200 px-4 py-1.5 flex items-center gap-3 min-w-0"
    >
      {breadcrumb}
      {/* The tour's name takes the middle of what the breadcrumb leaves. */}
      <div className="flex-1 min-w-0 flex items-center justify-center gap-2">
        {tourName && !renamingTour && (
          <h2
            id="tour-header-name"
            className={`text-lg font-bold text-gray-900 truncate ${onRenameTour ? 'cursor-pointer' : ''}`}
            title={onRenameTour ? 'Click to rename' : tourName}
            onClick={
              onRenameTour
                ? () => {
                    setTourNameDraft(tourName);
                    setRenamingTour(true);
                  }
                : undefined
            }
          >
            {tourName}
          </h2>
        )}
        {tourName && renamingTour && (
          <form
            data-testid="tour-rename-form"
            className="flex items-start gap-1 min-w-0 flex-1 justify-center"
            onSubmit={e => {
              e.preventDefault();
              saveTourRename();
            }}
          >
            <h2 id="tour-header-name" className="sr-only">
              {tourName}
            </h2>
            <textarea
              ref={tourNameRef}
              autoFocus
              rows={1}
              data-testid="tour-name-input"
              aria-label="Tour name"
              value={tourNameDraft}
              onChange={e => setTourNameDraft(e.target.value.replace(/\s*[\r\n]+\s*/g, ' '))}
              onFocus={e => e.target.select()}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveTourRename();
                }
              }}
              className="border border-gray-300 rounded px-2 py-0.5 text-lg font-bold text-gray-900 w-full max-w-xl resize-none overflow-y-auto leading-snug"
            />
            <button
              type="submit"
              data-testid="tour-rename-save"
              disabled={!tourNameDraft.trim()}
              className="px-2 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
            >
              Save
            </button>
            <button
              type="button"
              data-testid="tour-rename-cancel"
              onClick={cancelTourRename}
              className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
            >
              Cancel
            </button>
          </form>
        )}
        {/* Not on a minimal map (Dec 10): the description is then in the data only. */}
        {tourName && describedTour && !MINIMAL_MAP && (
          <button
            onClick={() => setDescribingTour(true)}
            aria-label="About this tour"
            title="About this tour"
            data-testid="tour-description-button"
            className="shrink-0 w-7 h-7 rounded-full border border-gray-400 text-gray-600 flex items-center justify-center hover:bg-gray-100 hover:text-gray-900"
          >
            <Eye size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {describingTour && describedTour && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
          onClick={() => setDescribingTour(false)}
        >
          <div
            role="dialog"
            aria-labelledby="tour-header-name"
            data-testid="tour-description-dialog"
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg mx-4 max-h-[80vh] flex flex-col gap-3 text-left"
          >
            <h3 className="text-base font-bold text-gray-900">Tour description</h3>
            <p className="text-gray-700 whitespace-pre-wrap overflow-y-auto">{describedTour}</p>
            <div className="flex justify-end">
              <button
                autoFocus
                onClick={() => setDescribingTour(false)}
                className="px-4 py-1.5 text-sm border rounded hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // A diagram that has a frame box (Dec 11, Part B: one just made from the New
  // diagram icon) keeps the canvas, so the frame, the stack and the breadcrumb
  // are there; the hint is a panel on it. The root, which nothing opens, and
  // a child no door opens get the plain screen.
  if (waypoints.length === 0 && !frameWaypoint) {
    return (
      <div className="h-full w-full flex flex-col">
        {tourHeader}
        <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-start pt-16 pb-8 px-4 text-gray-400 flex-col gap-3">
          <p>{isRoot ? 'No waypoints yet.' : 'Nothing on this diagram yet.'}</p>
          <p className="mt-2 text-gray-500">{isRoot ? 'Or manually start adding waypoints:' : 'Start adding waypoints:'}</p>
          <button
            onClick={onAddWaypointClick}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
          >
            Add first waypoint
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col">
      {tourHeader}
      <div
        // Waypoints slide aside while making room, and only then (drags stay instant).
        // GRAPH_CSS: attachment points show on a hovered waypoint and while a
        // link is drawn or reattached; a link's two end grips show while it's
        // hovered or selected (React Flow draws them transparent); dimmed
        // links fade as a whole; waypoints slide aside while making room, and
        // only then (drags stay instant).
        className={`ct-graph flex-1 min-h-0 relative ${roomAnimating ? 'ct-room-animating' : ''}`}
        data-link-size={linkLabelSize}
        data-connecting={connecting ? 'true' : undefined}
        ref={paneRef}
        onMouseMove={onPaneMouseMove}
      >
        <style>{GRAPH_CSS}</style>
        <ReactFlow
          // NEXT_PUBLIC_CANVAS_COLOR (app/lib/project.ts); unset, React Flow's white.
          style={CANVAS_COLOR ? { background: CANVAS_COLOR } : undefined}
          nodes={nodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={handleConnect}
          onConnectStart={onConnectStart}
          onConnectEnd={onConnectEnd}
          // Loose: every attachment point both starts and receives links (see HANDLE_SPOTS).
          connectionMode={ConnectionMode.Loose}
          // The view-only presentation build (NEXT_PUBLIC_PRESENTATION): no
          // drags, no links drawn or reattached, no box or ⌘-click selection.
          nodesDraggable={!PRESENTATION}
          nodesConnectable={!PRESENTATION}
          edgesReconnectable={!PRESENTATION}
          selectionKeyCode={PRESENTATION ? null : undefined}
          multiSelectionKeyCode={PRESENTATION ? null : undefined}
          onReconnectStart={onReconnectStart}
          onReconnect={onReconnect}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          onNodeDragStop={onNodeDragStop}
          onPaneClick={onPaneClick}
          onEdgeClick={onEdgeClick}
          onEdgeDoubleClick={onEdgeClick}
          onInit={onGraphInit}
          onMoveEnd={onGraphMoveEnd}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          // React Flow's default minimum is 0.5, too close to show a large map
          // whole; 0.1 lets scrolling out and the fit-view control reach it.
          minZoom={0.1}
          deleteKeyCode={null}
        >
          <Background />
          {/* An empty diagram's hint, on the canvas (Dec 11, Part B): the frame
              box is the only node, and the stack below is the way to add. */}
          {waypoints.length === 0 && (
            <Panel position="top-center" className="text-sm text-gray-400 pointer-events-none">
              Nothing on this diagram yet.
            </Panel>
          )}
          {/* The bottom-left stack: New waypoint above React Flow's controls
              (+ − fit lock) and the Aa button. One Panel holds both, so the
              Controls' own panel is made a plain flex child (it is otherwise
              absolutely positioned at the same corner). The create button is on
              every site, a minimal map included (Dec 10, feature-diagrams: "make
              a create waypoint feature accessed from a new icon above the stack";
              there it is the only way to add). */}
          <Panel position="bottom-left" className="flex flex-col items-start gap-2">
            {/* An empty box about to be filled (Dec 10, tour-icon; SquarePlus
                until then: "new waypoint needs a different icon than + which is
                taken by zoom in"). */}
            {/* Not in the view-only presentation build (NEXT_PUBLIC_PRESENTATION). */}
            {!PRESENTATION && (
            <button
              type="button"
              onClick={onAddWaypointClick}
              data-testid="create-waypoint"
              aria-label="New waypoint"
              title="New waypoint"
              className={STACK_BUTTON_CLASS}
            >
              <SquareDashed size={18} aria-hidden="true" />
            </button>
            )}
            {/* The Diagrams menu (Dec 11, diagrams-menu Part A), anchored above
                its button: every diagram as a tree, then New diagram (a name, a
                type for the door, Create; the app makes all three and descends). */}
            <div ref={diagramMenuRef} className="relative">
              {diagramMenuOpen && (
                <div
                  role="menu"
                  aria-label="Diagrams"
                  data-testid="diagrams-menu-popover"
                  className="absolute bottom-full left-0 mb-2 w-64 max-h-[70vh] overflow-y-auto rounded-lg bg-white border border-gray-300 shadow-lg p-1.5 text-sm flex flex-col gap-0.5"
                >
                  {diagramTree.map(({ id, name, depth }) => {
                    const current = id === currentDiagramId;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={current}
                        data-testid="diagrams-menu-item"
                        data-diagram-id={id}
                        data-depth={depth}
                        title={name}
                        onClick={() => {
                          closeDiagramMenu();
                          if (!current) onGoToDiagram?.(id);
                        }}
                        style={{ paddingLeft: `${0.5 + depth}rem` }}
                        className={`${MENU_ITEM_CLASS} ${current ? 'font-medium text-gray-900' : 'text-gray-800'}`}
                      >
                        <span className="w-4 shrink-0">{current && <Check size={14} aria-hidden="true" />}</span>
                        <span className="truncate">{name}</span>
                      </button>
                    );
                  })}
                  {/* View-only presentation: the tree alone, no New diagram. */}
                  {!PRESENTATION && (<>
                  <div className="border-t border-gray-200 my-1" />
                  {namingDiagram ? (
                    <div className="flex flex-col gap-2 px-1 py-0.5">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-600">Name</span>
                        <input
                          type="text"
                          data-testid="diagram-name"
                          placeholder="Diagram name"
                          autoFocus
                          value={newDiagramName}
                          onChange={e => setNewDiagramName(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              submitNewDiagram();
                            }
                          }}
                          className="w-full min-w-0 border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-600">Door type</span>
                        <select
                          data-testid="diagram-door-type"
                          value={newDiagramType}
                          onChange={e => setNewDiagramType(e.target.value as WaypointType)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                        >
                          {WAYPOINT_TYPES.map(t => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        data-testid="diagram-create"
                        onClick={submitNewDiagram}
                        className="self-end px-2.5 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                      >
                        Create
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="diagrams-menu-new"
                      onClick={() => setNamingDiagram(true)}
                      className={`${MENU_ITEM_CLASS} text-blue-700`}
                    >
                      <span className="w-4 shrink-0" />
                      <span>New diagram</span>
                    </button>
                  )}
                  </>)}
                </div>
              )}
              <button
                type="button"
                onClick={() => (diagramMenuOpen ? closeDiagramMenu() : setDiagramMenuOpen(true))}
                data-testid="diagram-menu-icon"
                aria-label="Diagrams"
                title="Diagrams"
                aria-haspopup="menu"
                aria-expanded={diagramMenuOpen}
                className={STACK_BUTTON_CLASS}
              >
                <Boxes size={18} aria-hidden="true" />
              </button>
            </div>
            {/* The Tours menu (Dec 10, tour-icon), anchored above its button. */}
            <div ref={tourMenuRef} className="relative">
              {tourMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tours"
                  data-testid="tour-menu-popover"
                  className="absolute bottom-full left-0 mb-2 w-64 rounded-lg bg-white border border-gray-300 shadow-lg p-1.5 text-sm flex flex-col gap-0.5"
                >
                  {tourGroups.length === 0 ? (
                    <p className="px-2 py-1.5 text-gray-500">No tours yet</p>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={!activeTourId}
                        data-testid="tour-menu-item"
                        data-tour-id=""
                        onClick={() => {
                          onSelectTour?.(null);
                          closeTourMenu();
                        }}
                        className={`${MENU_ITEM_CLASS} text-gray-600`}
                      >
                        <span className="w-4 shrink-0">{!activeTourId && <Check size={14} aria-hidden="true" />}</span>
                        <span className="truncate">None (show this diagram)</span>
                      </button>
                      {tourGroups.map(g => (
                        <div key={g.id} role="group" aria-label={g.name} className="flex flex-col gap-0.5">
                          <p data-testid="tour-menu-group" data-diagram-id={g.id} className="px-2 pt-1.5 text-xs font-medium text-gray-500 truncate">{g.name}</p>
                          {g.tours.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={t.id === activeTourId}
                          data-testid="tour-menu-item"
                          data-tour-id={t.id}
                          title={t.name}
                          onClick={() => {
                            onSelectTour?.(t.id);
                            closeTourMenu();
                          }}
                          className={`${MENU_ITEM_CLASS} ${t.id === activeTourId ? 'font-medium text-gray-900' : 'text-gray-800'}`}
                        >
                          <span className="w-4 shrink-0">{t.id === activeTourId && <Check size={14} aria-hidden="true" />}</span>
                          <span className="truncate">{t.name}</span>
                        </button>
                      ))}
                        </div>
                      ))}
                    </>
                  )}
                  {/* View-only presentation: the tours alone, no New or Delete tour. */}
                  {!PRESENTATION && (<>
                  <div className="border-t border-gray-200 my-1" />
                  {namingTour ? (
                    <div className="flex items-center gap-1.5 px-1 py-0.5">
                      <input
                        type="text"
                        data-testid="tour-menu-name"
                        aria-label="New tour name"
                        placeholder="Tour name"
                        autoFocus
                        value={newTourName}
                        onChange={e => setNewTourName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            submitNewTour();
                          }
                        }}
                        className="flex-1 min-w-0 border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                      <button
                        type="button"
                        data-testid="tour-menu-create"
                        onClick={submitNewTour}
                        className="shrink-0 px-2.5 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                      >
                        Create
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tour-menu-new"
                      onClick={() => setNamingTour(true)}
                      className={`${MENU_ITEM_CLASS} text-blue-700`}
                    >
                      <span className="w-4 shrink-0" />
                      <span>New tour</span>
                    </button>
                  )}
                  {activeTour && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tour-menu-delete"
                      onClick={() => {
                        closeTourMenu();
                        setConfirmingTourDelete(true);
                      }}
                      className={`${MENU_ITEM_CLASS} text-red-600 hover:bg-red-50`}
                    >
                      <span className="w-4 shrink-0" />
                      <span>Delete tour</span>
                    </button>
                  )}
                  </>)}
                </div>
              )}
              <button
                type="button"
                onClick={() => (tourMenuOpen ? closeTourMenu() : setTourMenuOpen(true))}
                data-testid="tour-menu"
                aria-label="Tours"
                title="Tours"
                aria-haspopup="menu"
                aria-expanded={tourMenuOpen}
                className={STACK_BUTTON_CLASS}
              >
                <Route size={18} aria-hidden="true" />
              </button>
            </div>
            <Controls position="bottom-left" className="!static !m-0" />
          </Panel>
          <EdgeMarkerDefs size={linkSize.symbol} />
          {/* Add Waypoint lives on the canvas (the dialog shows one waypoint at a
              time). Not on a minimal map (Dec 10, NEXT_PUBLIC_MINIMAL_MAP): neither
              it nor the search box, so the diagram has the screen; everything that
              reads them (the placement rule's controlsRef, the search spotlight)
              copes with their absence. */}
          {!MINIMAL_MAP && (
          <div ref={controlsRef} className="absolute top-3 right-3 z-10 flex gap-2">
            <button
              onClick={onAddWaypointClick}
              data-testid="canvas-add-waypoint"
              className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm shadow-sm hover:bg-gray-50"
            >
              + Add Waypoint
            </button>
            <input
              type="text"
              value={searchQuery}
              onChange={e => onSearchInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') stepMatch(e.shiftKey ? -1 : 1);
                if (e.key === 'Escape') onSearchChange('');
              }}
              placeholder="Search…"
              className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm shadow-sm w-40 focus:outline-none focus:border-gray-400"
            />
            {searchQuery.trim() && (
              <div
                data-testid="search-counter"
                className="flex items-center gap-1 px-2 py-1 bg-white border border-gray-300 rounded-lg text-sm shadow-sm"
              >
                {searching ? (
                  <>
                    <button onClick={() => stepMatch(-1)} aria-label="Previous match" className="px-1 hover:text-blue-600">
                      ‹
                    </button>
                    <span className="tabular-nums whitespace-nowrap">
                      {matchIndex + 1} of {matchIds.length}
                    </span>
                    <button onClick={() => stepMatch(1)} aria-label="Next match" className="px-1 hover:text-blue-600">
                      ›
                    </button>
                  </>
                ) : (
                  <span className="text-gray-500 whitespace-nowrap">No matches</span>
                )}
                <button
                  onClick={() => onSearchChange('')}
                  aria-label="Exit search"
                  title="Exit search"
                  className="px-1 ml-1 text-gray-400 hover:text-gray-700"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
          )}
          {batchIds.length >= 2 && !PRESENTATION && (
            <div
              data-testid="selection-bar"
              role="toolbar"
              aria-label="Selected waypoints"
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-lg bg-white border border-gray-300 px-4 py-2 text-sm shadow-lg"
            >
              <span className="font-medium text-gray-800">{batchIds.length} waypoints selected</span>
              <span ref={makeDiagramRef} className="relative">
                {makeDiagramOpen && (
                  <div
                    role="dialog"
                    aria-label="Make a diagram"
                    data-testid="make-diagram-popover"
                    className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 rounded-lg bg-white border border-gray-300 shadow-lg p-2.5 text-sm flex flex-col gap-2"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-gray-600">Name</span>
                      <input
                        type="text"
                        data-testid="make-diagram-name"
                        placeholder="Diagram name"
                        autoFocus
                        value={makeDiagramName}
                        onChange={e => setMakeDiagramName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            submitMakeDiagram();
                          }
                        }}
                        className="w-full min-w-0 border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-gray-600">Door type</span>
                      <select
                        data-testid="make-diagram-type"
                        value={makeDiagramType}
                        onChange={e => setMakeDiagramType(e.target.value as WaypointType)}
                        className="w-full border border-gray-300 rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                      >
                        {WAYPOINT_TYPES.map(t => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      data-testid="make-diagram-create"
                      onClick={submitMakeDiagram}
                      className="self-end px-2.5 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                    >
                      Create
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  data-testid="selection-make-diagram"
                  aria-haspopup="dialog"
                  aria-expanded={makeDiagramOpen}
                  onClick={() => (makeDiagramOpen ? closeMakeDiagram() : setMakeDiagramOpen(true))}
                  className="px-3 py-1 border border-blue-300 text-blue-700 rounded hover:bg-blue-50"
                >
                  Make a diagram
                </button>
              </span>
              {onShowOn && diagramTree.some(d => d.id !== currentDiagramId) && (
                <span ref={showOnRef} className="relative">
                  {showOnOpen && batchIds.length >= 2 && (
                    <div
                      role="dialog"
                      aria-label="Show on"
                      data-testid="show-on-popover"
                      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-56 max-h-72 overflow-y-auto rounded-lg bg-white border border-gray-300 shadow-lg p-1.5 text-sm flex flex-col"
                    >
                      <span className="px-2 py-1 text-xs font-medium text-gray-600">Show on</span>
                      {diagramTree
                        .filter(d => d.id !== currentDiagramId)
                        .map(d => (
                          <button
                            key={d.id}
                            type="button"
                            data-testid="show-on-option"
                            data-diagram-id={d.id}
                            title={`Show the selected waypoints on ${d.name}`}
                            onClick={() => {
                              const ids = batchIds;
                              closeShowOn();
                              onShowOn(ids, d.id);
                            }}
                            className="text-left px-2 py-1 rounded hover:bg-gray-100 truncate"
                          >
                            {d.name}
                          </button>
                        ))}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="selection-show-on"
                    aria-haspopup="dialog"
                    aria-expanded={showOnOpen}
                    onClick={() => setShowOnOpen(o => !o)}
                    className="px-3 py-1 border border-blue-300 text-blue-700 rounded hover:bg-blue-50"
                  >
                    Show on…
                  </button>
                </span>
              )}
              <button
                onClick={() => setConfirmingDelete(true)}
                className="px-3 py-1 border border-red-300 text-red-600 rounded hover:bg-red-50"
              >
                Delete
              </button>
              <button onClick={clearBatch} className="px-3 py-1 border rounded hover:bg-gray-50">
                Clear
              </button>
            </div>
          )}
          {/* Delete tour from the Tours menu (Dec 10, tour-icon): the editor's
              question, word for word; Keep tour is the safe default. */}
          {confirmingTourDelete && activeTour && (() => {
            const narratives = activeTour.stops.filter(s => s.narrative?.trim()).length;
            return (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20">
                <div
                  role="alertdialog"
                  aria-labelledby="tour-delete-question"
                  data-testid="tour-delete-question"
                  className="bg-white rounded-xl shadow-xl p-5 flex flex-col gap-4 max-w-sm"
                >
                  <p id="tour-delete-question" className="text-sm text-gray-800">
                    {`Delete the tour “${activeTour.name}”${narratives > 0 ? ` and its ${narratives} stop narrative${narratives === 1 ? '' : 's'}` : ''}? This can't be undone.`}
                  </p>
                  <div className="flex gap-2 justify-end">
                    <button
                      autoFocus
                      onClick={() => setConfirmingTourDelete(false)}
                      className="px-4 py-1.5 text-sm border rounded hover:bg-gray-50"
                    >
                      Keep tour
                    </button>
                    <button
                      onClick={() => {
                        setConfirmingTourDelete(false);
                        onDeleteTour?.(activeTour.id);
                      }}
                      className="px-4 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
          {confirmingDelete && batchIds.length >= 2 && (() => {
            // Waypoints that only appear here are removed from this diagram,
            // not deleted (Dec 11); the question counts both.
            const homeIds = batchIds.filter(id => !appearingIds.has(id));
            const k = batchIds.length - homeIds.length;
            const n = homeIds.length;
            const idSet = new Set(homeIds);
            const links = edges.filter(e => idSet.has(e.source) || idSet.has(e.target)).length;
            const { stops, tours } = n > 0 ? countTourStops(homeIds) : { stops: 0, tours: 0 };
            const parts = [`${n} waypoint${n === 1 ? '' : 's'}`];
            if (links > 0) parts.push(`their ${links} link${links === 1 ? '' : 's'}`);
            if (stops > 0) parts.push(`their ${stops} stop${stops === 1 ? '' : 's'} in ${tours} tour${tours === 1 ? '' : 's'}`);
            const deleteQuestion =
              parts.length === 1 ? `Delete ${parts[0]}` : `Delete ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
            const removePart = `remove ${k} that live${k === 1 ? 's' : ''} on other diagrams from this one`;
            const question =
              n === 0
                ? `Remove ${k} waypoint${k === 1 ? '' : 's'} from this diagram? ${k === 1 ? 'It lives' : 'They live'} on other diagrams and stay there.`
                : k > 0
                  ? `${deleteQuestion}, and ${removePart}?`
                  : `${deleteQuestion}?`;
            return (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20">
                <div
                  role="alertdialog"
                  aria-labelledby="batch-delete-question"
                  className="bg-white rounded-xl shadow-xl p-5 flex flex-col gap-4 max-w-sm"
                >
                  <p id="batch-delete-question" className="text-sm text-gray-800">
                    {question}
                    {stops > 0 && <span className="block mt-1 text-gray-500">The tours themselves stay.</span>}
                    <span className="block mt-1 text-gray-500">You can undo this for a while afterwards.</span>
                  </p>
                  <div className="flex gap-2 justify-end">
                    <button
                      autoFocus
                      onClick={() => setConfirmingDelete(false)}
                      className="px-4 py-1.5 text-sm border rounded hover:bg-gray-50"
                    >
                      Keep
                    </button>
                    <button
                      onClick={() => {
                        onDeleteWaypoints(batchIds);
                        clearBatch();
                      }}
                      className="px-4 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
          {pendingConnection && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20">
              <div className="bg-white rounded-xl shadow-xl p-5 flex flex-col gap-3 w-72">
                <p className="text-sm font-medium text-gray-800">Add a label to this connection</p>
                <input
                  autoFocus
                  className="border border-gray-300 rounded px-3 py-1.5 text-sm"
                  value={pendingLabel}
                  onChange={e => setPendingLabel(e.target.value)}
                  placeholder="e.g. depends on, implements… (optional)"
                  onKeyDown={e => {
                    if (e.key === 'Enter') confirmConnect();
                    if (e.key === 'Escape') cancelConnect();
                  }}
                />
                <div className="flex gap-2 justify-end">
                  <button onClick={cancelConnect} className="px-3 py-1.5 text-sm border rounded hover:bg-gray-50">
                    Cancel
                  </button>
                  <button onClick={confirmConnect} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700">
                    Add Connection
                  </button>
                </div>
              </div>
            </div>
          )}
        </ReactFlow>
      </div>
    </div>
  );
}

export default function WaypointGraph(props: WaypointGraphProps) {
  return (
    <ReactFlowProvider>
      <Graph {...props} />
    </ReactFlowProvider>
  );
}
