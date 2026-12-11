'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  ConnectionMode,
  ControlButton,
  Controls,
  Handle,
  Panel,
  Position,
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
} from '@xyflow/react';
import { Boxes, Check, Eye, Route, SquareDashed } from 'lucide-react';
import type { Waypoint, WaypointEdge, FilterState, EdgeMarker, HandleId, Tour, WaypointType } from '@/app/lib/types';
import { HANDLE_IDS, WAYPOINT_TYPES } from '@/app/lib/types';
import { WAYPOINT_COLORS } from '@/app/lib/waypoint-colors';
import { WaypointTypeIcon } from '@/app/lib/waypoint-icons';
import { makeRoom, type Box } from '@/app/lib/make-room';
import { CANVAS_COLOR, MINIMAL_MAP } from '@/app/lib/project';
import { CopyCommand, PLUGIN_INSTALL_URL, skillCommand, useSiteOrigin } from '@/app/components/ClaudeCodePanel';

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
  /** Its links to waypoints on other diagrams, by diagram: one boundary chip each (Dec 11, diagrams-menu). */
  externalGroups?: ExternalLinkGroup[];
  /** A chip's click: open (or close) its list of links, anchored to the chip. */
  onToggleExternal?: (waypointId: string, diagramId: string, chip: HTMLElement) => void;
  /** The diagram whose chip's list is open on this waypoint, if any. */
  openExternalDiagramId?: string | null;
  /** Just arrived at by Go in a chip's list (Dec 11): a breathing glow for about 4 s. */
  isArrived?: boolean;
  /** Lives on another diagram and appears on this one (Dec 11); drawn the same. */
  appearsHere?: boolean;
};

/** A link from a waypoint here to one on another diagram (Dec 11, diagrams-menu). */
export type ExternalLink = {
  edgeId: string;
  label: string;
  /** This waypoint is the link's source. */
  outgoing: boolean;
  otherId: string;
  otherLabel: string;
};
/** One waypoint's links to one other diagram: a boundary chip. */
export type ExternalLinkGroup = { diagramId: string; diagramName: string; links: ExternalLink[] };
/** The link a Go followed, and the diagram it was followed from. */
export type ExternalVia = { edgeId: string; fromDiagramId: string };
/** Where Go landed: the waypoint, the link followed and the diagram left. */
export type Arrival = { waypointId: string } & ExternalVia;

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

// The Aa control's three steps, remembered per browser as the label size
// (React Flow's default label is 10px). The line's stroke and the end
// symbols' size follow the same step, so bigger labels mean bigger symbols;
// the first step is already half again the size the symbols were first drawn
// at (12px on a 1px line), which read as tiny at the zoom a whole map needs.
// (24/30/36 was tried first and read as too big: "one font size smaller".)
const LINK_SIZE_STEPS = [
  { label: 10, symbol: 18, stroke: 2 },
  { label: 13, symbol: 24, stroke: 2.5 },
  { label: 16, symbol: 30, stroke: 3 },
] as const;
type LinkSizeStep = (typeof LINK_SIZE_STEPS)[number];
const LINK_LABEL_SIZES: readonly number[] = LINK_SIZE_STEPS.map(s => s.label);
const LINK_LABEL_SIZE_KEY = 'cognitiveTours.linkLabelSize';
function linkSizeStep(labelSize: number): LinkSizeStep {
  return LINK_SIZE_STEPS.find(s => s.label === labelSize) ?? LINK_SIZE_STEPS[0];
}
function nextLinkLabelSize(labelSize: number): number {
  return LINK_LABEL_SIZES[(LINK_LABEL_SIZES.indexOf(labelSize) + 1) % LINK_LABEL_SIZES.length];
}
function storedLinkLabelSize(): number {
  if (typeof window === 'undefined') return LINK_LABEL_SIZES[0];
  const n = Number(window.localStorage.getItem(LINK_LABEL_SIZE_KEY));
  return LINK_LABEL_SIZES.includes(n) ? n : LINK_LABEL_SIZES[0];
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
// A boundary chip's list cuts the other waypoint's label here (full text in its title).
const EXTERNAL_LABEL_MAX = 60;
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
      data-arrived={data.isArrived ? 'true' : undefined}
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
      className={`nopan px-3 py-2 rounded-lg ${data.isFrame ? 'border-[3px] !border-slate-700' : 'border-2'} transition-transform text-sm font-medium max-w-[180px] shadow-sm ${colorClass} ${
        data.isActiveTourStep || data.isCurrentMatch
          ? 'scale-[1.2] ring-[6px] ring-offset-2 ring-blue-500 shadow-xl shadow-blue-500/60'
          : data.isArrived
            // Just arrived at by Go (Dec 11): the start stop's breathing glow,
            // so the eye finds it after the jump; then the selected ring.
            ? 'ring-4 ring-offset-1 ring-amber-500 ct-start-pulse'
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
          className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-bold leading-none flex items-center justify-center shadow-sm pointer-events-none"
        >
          {data.stopNumber}
        </span>
      )}
      <div className="flex items-center gap-1 text-xs mb-0.5">
        <WaypointTypeIcon type={data.waypoint.type} />
        <span className="opacity-60">{data.waypoint.type}</span>
      </div>
      {/* A door into another diagram carries no badge (the amber corner arrow
          went Dec 10, feature-diagrams: "get rid of orange/white arrows"); a door
          is told by what a double-click does, and by the frame box inside. */}
      <div className="leading-tight">{data.waypoint.label}</div>
      {data.externalGroups && data.externalGroups.length > 0 && (
        // Boundary chips (Dec 11, diagrams-menu): one per other diagram this
        // waypoint links to, on its bottom edge, with the link count. No line
        // leaves the diagram; a click lists the links, each with Go.
        <div className="absolute -bottom-3 right-2 flex gap-1">
          {data.externalGroups.map(g => (
            <button
              key={g.diagramId}
              type="button"
              data-testid="external-chip"
              data-diagram-id={g.diagramId}
              title={`Links to ${g.diagramName}`}
              aria-expanded={data.openExternalDiagramId === g.diagramId}
              className="nodrag nopan px-1.5 py-px rounded-full bg-white border border-slate-400 text-slate-700 text-[10px] font-normal leading-tight whitespace-nowrap shadow-sm hover:bg-slate-50"
              onPointerDown={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onDoubleClick={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                data.onToggleExternal?.(data.waypoint.id, g.diagramId, e.currentTarget);
              }}
            >
              ↗ {g.diagramName} · {g.links.length}
            </button>
          ))}
        </div>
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

// React Flow's default edge stroke; the end symbols are filled with it.
const EDGE_STROKE = '#b1b1b7';
const ARROW_MARKER_ID = 'ct-marker-arrow';
const DIAMOND_MARKER_ID = 'ct-marker-diamond';
const CIRCLE_MARKER_ID = 'ct-marker-circle';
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
/** What a reattach changes: only the fields that moved (see onReconnect). */
export type LinkEndsChange = Partial<LinkEnds>;

const isHandleId = (id: string | null | undefined): id is HandleId =>
  !!id && (HANDLE_IDS as readonly string[]).includes(id);

interface WaypointGraphProps {
  waypoints: Waypoint[];
  /**
   * The links to draw: both ends in `waypoints`, or one end there and the
   * other the frame box. Links that leave the diagram are `externalLinks`.
   */
  edges: WaypointEdge[];
  /**
   * The frame box (Dec 10, feature-diagrams): the door that opens the diagram
   * shown, drawn in it, centred above its waypoints, as the same waypoint
   * (one React Flow node per id; it is not otherwise on this diagram). Null
   * on the root, which nothing opens.
   */
  frameWaypoint?: Waypoint | null;
  /** Per waypoint here, its links to waypoints on other diagrams, by diagram: drawn as boundary chips, not lines. */
  externalLinks?: Map<string, ExternalLinkGroup[]>;
  /**
   * Go in a boundary chip's list: go to that waypoint's diagram with it
   * selected. `via` names the link followed and the diagram left.
   */
  onTravelTo?: (waypointId: string, via?: ExternalVia) => void;
  /**
   * Set when this diagram was reached by Go (Dec 11): the waypoint glows for
   * about 4 s and, once the fit settles, its chip for the diagram left opens
   * with the followed link highlighted. Once per arrival.
   */
  arrival?: Arrival | null;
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

const NO_DIAGRAM_TREE: { id: string; name: string; depth: number }[] = [];
const NO_EXTERNALS = new Map<string, ExternalLinkGroup[]>();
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
  externalLinks = NO_EXTERNALS,
  onTravelTo,
  arrival = null,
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
  onSelectTour,
  onCreateTour,
  onDeleteTour,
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

  // The boundary chips' list (Dec 11, diagrams-menu): one open at a time,
  // keyed by waypoint and diagram, placed under its chip in the window's
  // coordinates (a portal, so it reads at any zoom and sits above the nodes).
  const [openExternal, setOpenExternal] = useState<{ waypointId: string; diagramId: string; left: number; chipTop: number; chipBottom: number; followedEdgeId?: string } | null>(null);
  // Where the list goes once it has a size: below the chip if it fits, else
  // above if there is more room there; never past the window's edges, and
  // scrolling inside when even the larger side is too short.
  const [externalPlace, setExternalPlace] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const externalListRef = useRef<HTMLDivElement>(null);
  const onToggleExternal = useCallback((waypointId: string, diagramId: string, chip: HTMLElement) => {
    const r = chip.getBoundingClientRect();
    setOpenExternal(prev =>
      prev && prev.waypointId === waypointId && prev.diagramId === diagramId
        ? null
        : { waypointId, diagramId, left: r.left, chipTop: r.top, chipBottom: r.bottom },
    );
  }, []);
  useLayoutEffect(() => {
    if (!openExternal) { setExternalPlace(null); return; }
    const el = externalListRef.current;
    if (!el) return;
    const margin = 8, gap = 4;
    const vw = window.innerWidth, vh = window.innerHeight;
    const natural = el.scrollHeight;
    const below = vh - openExternal.chipBottom - gap - margin;
    const above = openExternal.chipTop - gap - margin;
    const useBelow = natural <= below || below >= above;
    const maxHeight = Math.max(80, useBelow ? below : above);
    const height = Math.min(natural, maxHeight);
    const top = useBelow ? openExternal.chipBottom + gap : openExternal.chipTop - gap - height;
    const left = Math.max(margin, Math.min(openExternal.left, vw - el.offsetWidth - margin));
    setExternalPlace({ left, top, maxHeight });
  }, [openExternal]);
  // Arrival by Go (Dec 11; Jon: "the destinations don't look anything like
  // what the source links describe"): the waypoint glows for about 4 s, and
  // once the diagram's fit has settled (two frames and a 400 ms animation)
  // its chip for the diagram left opens on its own, the followed link
  // highlighted. Once per arrival; nothing if that chip isn't there
  // (filtered out). The graph remounts per diagram, so this runs on entry.
  // The glow is derived: on until its timer marks this arrival done.
  const [glowDone, setGlowDone] = useState<Arrival | null>(null);
  const arrivedId = arrival && glowDone !== arrival ? arrival.waypointId : null;
  // Keyed on the arrival object, which the app makes once per Go.
  useEffect(() => {
    if (!arrival) return;
    const glow = window.setTimeout(() => setGlowDone(arrival), 4000);
    let tries = 0;
    let open = 0;
    const tryOpen = () => {
      const chip = document.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(arrival.waypointId)}"] [data-testid="external-chip"][data-diagram-id="${CSS.escape(arrival.fromDiagramId)}"]`,
      );
      if (!chip) {
        if (++tries < 6) open = window.setTimeout(tryOpen, 200);
        return;
      }
      const r = chip.getBoundingClientRect();
      setOpenExternal({
        waypointId: arrival.waypointId,
        diagramId: arrival.fromDiagramId,
        left: r.left,
        chipTop: r.top,
        chipBottom: r.bottom,
        followedEdgeId: arrival.edgeId,
      });
    };
    open = window.setTimeout(tryOpen, 650);
    return () => {
      window.clearTimeout(glow);
      window.clearTimeout(open);
    };
  }, [arrival]);
  const openExternalGroup = openExternal
    ? externalLinks.get(openExternal.waypointId)?.find(g => g.diagramId === openExternal.diagramId) ?? null
    : null;
  const closeExternalOnMove = useCallback(() => setOpenExternal(null), []);
  // Gone if its waypoint or its links are (a refresh, a filter).
  useEffect(() => {
    if (openExternal && (!openExternalGroup || hiddenNodeIds.has(openExternal.waypointId))) setOpenExternal(null);
  }, [openExternal, openExternalGroup, hiddenNodeIds]);
  // Click-away (capture-phase pointerdown, the Tours menu's pattern; a click
  // on a chip is left to the chip, which toggles or switches) and Escape
  // (capture phase, so it never reaches the card or anything that could
  // leave a tour) close it.
  useEffect(() => {
    if (!openExternal) return;
    const onPointer = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (externalListRef.current?.contains(t)) return;
      if (t?.closest?.('[data-testid="external-chip"]')) return;
      setOpenExternal(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setOpenExternal(null);
    };
    document.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [openExternal]);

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
              externalGroups: externalLinks.get(w.id),
              onToggleExternal,
              openExternalDiagramId: openExternal?.waypointId === w.id ? openExternal.diagramId : null,
              isArrived: w.id === arrivedId,
              appearsHere: appearingIds.has(w.id),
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
          } satisfies WaypointNodeData,
          draggable: false,
          connectable: false,
          selected: frameWaypoint.id === selectedWaypointId,
          measured: measured.get(frameWaypoint.id),
          zIndex: isCurrentStop ? 1000 : undefined,
          style: faded,
        });
      }
    }
    return result;
  }, [waypoints, appearingIds, frameWaypoint, externalLinks, onToggleExternal, openExternal, arrivedId, selectedWaypointId, multiSelected, measured, activeTourWaypointIds, currentStopId, lastReadStopId, highlightStartStop, hiddenNodeIds, searching, currentMatchId, matchIds, isNewWaypoint, justCreatedIds]);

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
        const fitTour = !!tourKey && !MINIMAL_MAP;
        const ids = fitTour ? tourKey.split(',') : nodesRef.current.map(n => n.id);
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

  // Link label size (the Aa control in the corner). React Flow measures a
  // label's background only when the label text changes, so on a size change
  // the labels are left out for one frame and come back at the new size.
  // Read once on mount: the graph only renders client-side, after the data
  // has loaded, so there is no server render to disagree with.
  const [linkLabelSize, setLinkLabelSize] = useState<number>(() => storedLinkLabelSize());
  const [relabelling, setRelabelling] = useState(false);
  const linkSize = linkSizeStep(linkLabelSize);
  const cycleLinkLabelSize = useCallback(() => {
    const next = nextLinkLabelSize(linkLabelSize);
    window.localStorage.setItem(LINK_LABEL_SIZE_KEY, String(next));
    setLinkLabelSize(next);
    setRelabelling(true);
    requestAnimationFrame(() => setRelabelling(false));
  }, [linkLabelSize]);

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

  const rfEdges: Edge[] = useMemo(() => {
    const pairKey = (a: string, b: string) => `${a}|${b}`;
    const result: Edge[] = edges
      .filter(e => !hiddenNodeIds.has(e.source) && !hiddenNodeIds.has(e.target))
      .map(e => {
        // Full strength only between two matches (or two tour stops).
        const lit = searching ? matchIds : activeTourWaypointIds;
        let dimmed = lit.length > 0 && !(lit.includes(e.source) && lit.includes(e.target));
        const forward = pairKey(e.source, e.target);
        const backward = pairKey(e.target, e.source);
        const isTrail = tourPath.trail.has(forward) || tourPath.trail.has(backward);
        const isBridge = !!tourPath.bridge && (tourPath.bridge.key === forward || tourPath.bridge.key === backward);
        if (!isTrail && !isBridge && (tourPath.trail.size > 0 || tourPath.bridge)) {
          // During a tour, links between two stops that aren't consecutive
          // dim like the rest: the path is the thing.
          dimmed = true;
        }
        const stroke = isBridge || isTrail ? linkSize.stroke * 1.5 : linkSize.stroke;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          // Unset: React Flow takes the first handle of each kind, right-middle -> left-middle.
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
          label: dimmed || relabelling ? undefined : e.label,
          labelStyle: { fontSize: linkLabelSize },
          labelBgPadding: [linkLabelSize * 0.4, linkLabelSize * 0.2],
          selected: e.id === selectedEdgeId,
          // Dimmed as a whole (the class is styled on the canvas wrapper
          // below), so the end symbols fade with the line.
          className: dimmed ? 'ct-dimmed' : isBridge ? 'ct-bridge' : isTrail ? 'ct-trail' : undefined,
          markerStart: markerFor(e.startMarker, isBridge),
          markerEnd: markerFor(e.endMarker, isBridge),
          // Drawn above the dimmed links.
          zIndex: isBridge || isTrail ? 1 : undefined,
          // The Aa step's stroke (half again on the path); dashes four
          // strokes long, gaps two and a half.
          style: {
            stroke: isBridge ? BRIDGE_COLOR : undefined,
            strokeWidth: stroke,
            strokeDasharray: e.lineStyle === 'dashed' ? `${stroke * 4} ${stroke * 2.5}` : undefined,
          },
        };
      });
    return result;
  }, [edges, activeTourWaypointIds, tourPath, selectedEdgeId, hiddenNodeIds, searching, matchIds, linkLabelSize, linkSize, relabelling]);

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
  // end stays exactly as it was (stored or default). Dropped on empty canvas,
  // React Flow never calls this, and the link stays: detaching never deletes.
  // Only what changed is sent (Dec 11, frame-box-as-stop): the moved end's
  // attachment point, its waypoint only if it is another one, and the fixed
  // end's attachment point only if it had none stored (so it keeps the
  // default it was drawn with). Never the fixed end's waypoint, so a
  // handle-only change never asks the server to check the link's diagrams.
  const onReconnect = useCallback(
    (oldEdge: Edge, connection: Connection) => {
      const [moved] = reconnectEdge(oldEdge, connection, [oldEdge], { shouldReplaceId: false });
      const draggedEnd = reconnectingEndRef.current;
      reconnectingEndRef.current = null;
      if (!moved) return;
      // The frame box isn't connectable, so a moved end can't land on it.
      const change: LinkEndsChange = {};
      if (draggedEnd === 'source') {
        if (moved.source !== oldEdge.source) change.source = moved.source;
        if (isHandleId(moved.sourceHandle)) change.sourceHandle = moved.sourceHandle;
        if (!isHandleId(oldEdge.targetHandle)) change.targetHandle = 'left';
      } else {
        if (moved.target !== oldEdge.target) change.target = moved.target;
        if (isHandleId(moved.targetHandle)) change.targetHandle = moved.targetHandle;
        if (!isHandleId(oldEdge.sourceHandle)) change.sourceHandle = 'right';
      }
      onReconnectEdge(oldEdge.id, change);
    },
    [onReconnectEdge]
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

  // A new link, from the attachment point it left to the one it landed on
  // (a self-loop or duplicate is refused by the app with a message).
  const handleConnect = useCallback(
    (connection: Connection) => {
      // Not to or from the frame box (it isn't connectable; the
      // server would refuse a link across diagrams anyway).
      const ends = [connection.source, connection.target];
      if (ends.some(id => !id || id === frameId)) return;
      if (connection.source && connection.target) {
        setPendingConnection({
          source: connection.source,
          target: connection.target,
          sourceHandle: isHandleId(connection.sourceHandle) ? connection.sourceHandle : undefined,
          targetHandle: isHandleId(connection.targetHandle) ? connection.targetHandle : undefined,
        });
        setPendingLabel('');
      }
    },
    [frameId]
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
  // bottom-left stack: the diagram's tours to select (the active one
  // checked), None, New tour (a name box in the menu; Enter or Create makes
  // an empty tour of this diagram and selects it) and, during a tour, Delete
  // tour (asks first, in the editor's words). Listed alphabetically, as the
  // header's selector lists them.
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  const [namingTour, setNamingTour] = useState(false);
  const [newTourName, setNewTourName] = useState('');
  const [confirmingTourDelete, setConfirmingTourDelete] = useState(false);
  const tourMenuRef = useRef<HTMLDivElement>(null);
  const sortedTours = useMemo(() => [...tours].sort((a, b) => a.name.localeCompare(b.name)), [tours]);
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
        {tourName && (
          <h2 id="tour-header-name" className="text-lg font-bold text-gray-900 truncate" title={tourName}>
            {tourName}
          </h2>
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
          {/* The first-tours card is for an empty site; a child diagram just starts empty. */}
          {isRoot && <FirstToursCard />}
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
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={handleConnect}
          onConnectStart={onConnectStart}
          onConnectEnd={onConnectEnd}
          // Loose: every attachment point both starts and receives links (see HANDLE_SPOTS).
          connectionMode={ConnectionMode.Loose}
          edgesReconnectable
          onReconnectStart={onReconnectStart}
          onReconnect={onReconnect}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          onNodeDragStop={onNodeDragStop}
          onPaneClick={onPaneClick}
          onEdgeClick={onEdgeClick}
          onEdgeDoubleClick={onEdgeClick}
          // A boundary chip's list is placed in the window's coordinates, so
          // any pan or zoom closes it rather than leave it behind its chip.
          onMoveStart={closeExternalOnMove}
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
                  {sortedTours.length === 0 ? (
                    <p className="px-2 py-1.5 text-gray-500">No tours on this diagram yet</p>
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
                      {sortedTours.map(t => (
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
                    </>
                  )}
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
            <Controls position="bottom-left" className="!static !m-0">
              {/* Link size: labels 10 → 13 → 16 px and round again, lines and
                  symbols with them, remembered per browser. */}
              <ControlButton
                onClick={cycleLinkLabelSize}
                title={`Link labels ${linkLabelSize}px, symbols ${linkSize.symbol}px. Click for ${nextLinkLabelSize(linkLabelSize)}px labels`}
                aria-label="Link label size"
                data-testid="link-label-size"
                data-size={linkLabelSize}
              >
                <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>Aa</span>
              </ControlButton>
            </Controls>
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
          {openExternal && openExternalGroup && typeof document !== 'undefined' &&
            createPortal(
              // A boundary chip's list (Dec 11, diagrams-menu): the links from
              // this waypoint to one other diagram, each with Go.
              <div
                ref={externalListRef}
                data-testid="external-chip-list"
                role="dialog"
                aria-label={`Links to ${openExternalGroup.diagramName}`}
                style={{
                  position: 'fixed',
                  left: externalPlace?.left ?? openExternal.left,
                  top: externalPlace?.top ?? openExternal.chipBottom + 4,
                  maxHeight: externalPlace?.maxHeight,
                  overflowY: 'auto',
                  visibility: externalPlace ? 'visible' : 'hidden',
                }}
                className="z-30 w-80 max-w-[90vw] rounded-lg bg-white border border-slate-300 shadow-lg p-2 text-sm"
              >
                <div className="px-1 pb-1 text-xs text-slate-500">Links to {openExternalGroup.diagramName}</div>
                <ul className="flex flex-col gap-1">
                  {openExternalGroup.links.map(l => {
                    const other =
                      l.otherLabel.length > EXTERNAL_LABEL_MAX ? `${l.otherLabel.slice(0, EXTERNAL_LABEL_MAX - 1)}…` : l.otherLabel;
                    // The link followed to get here (an arrival by Go) is marked.
                    const followed = openExternal.followedEdgeId === l.edgeId;
                    return (
                      <li
                        key={l.edgeId}
                        data-testid="external-link-row"
                        data-followed={followed ? 'true' : undefined}
                        className={`flex items-center justify-between gap-2 px-1 py-0.5 ${followed ? 'bg-amber-50 ring-1 ring-amber-300 rounded' : ''}`}
                      >
                        {/* Two lines (Dec 11): where the link goes ("to") or
                            comes from ("from"), then its label, if any. */}
                        <span className="min-w-0 leading-tight">
                          <span className="block" title={l.otherLabel}>
                            <span className="text-slate-500">{l.outgoing ? 'to' : 'from'}</span>{' '}
                            <span className="text-gray-800">{other}</span>
                          </span>
                          {l.label && <span className="block text-xs text-slate-500">{l.label}</span>}
                        </span>
                        <button
                          type="button"
                          data-testid="external-go"
                          title={`Go to ${l.otherLabel} on ${openExternalGroup.diagramName}`}
                          onClick={() => {
                            setOpenExternal(null);
                            onTravelTo?.(
                              l.otherId,
                              currentDiagramId ? { edgeId: l.edgeId, fromDiagramId: currentDiagramId } : undefined,
                            );
                          }}
                          className="shrink-0 px-2 py-0.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          Go
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>,
              document.body,
            )}
          {batchIds.length >= 2 && (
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

// Empty-map pointer to the first-tours skill in the Cognitive Tours plugin
// for Claude Code (plugins/cognitive-tours). A web page can't run a skill
// (it runs in the user's terminal, in their checkout), so this copies the
// command with this site's address filled in. The header's "Claude Code
// skills" panel (ClaudeCodePanel.tsx) lists all five the same way.
function FirstToursCard() {
  const origin = useSiteOrigin();

  return (
    <section
      aria-label="Don't start from a blank page"
      className="mt-2 w-full max-w-md rounded-lg border border-gray-200 bg-white p-4 text-left text-sm text-gray-700"
    >
      <h2 className="text-base font-semibold text-gray-900">Don&apos;t start from a blank page</h2>
      <p className="mt-2">
        New to this repo? Open Claude Code inside it and run the <code>first-tours</code>{' '}skill. It reads the
        code and docs, then adds a starting map here: about a dozen waypoints and two short tours
        (one from the user&apos;s side, one from the builder&apos;s; at most 8 stops each).
      </p>
      <p className="mt-2">
        It shows you the plan before adding anything, and marks everything it adds as drafted by
        Claude, for you to check and rewrite in your own words.
      </p>
      <div className="mt-3">
        <CopyCommand
          command={skillCommand('first-tours', origin)}
          testId="first-tours-command"
          copyLabel="Copy command"
        />
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Needs the{' '}
        <a href={PLUGIN_INSTALL_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-700">
          Cognitive Tours plugin
        </a>{' '}
        for Claude Code. The skill offers to remember this site, so later skills need only{' '}
        <code>/cognitive-tours:</code> and their name. This card only appears while the map is
        completely empty.
      </p>
    </section>
  );
}

export default function WaypointGraph(props: WaypointGraphProps) {
  return (
    <ReactFlowProvider>
      <Graph {...props} />
    </ReactFlowProvider>
  );
}
