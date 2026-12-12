'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Appearance, Waypoint, WaypointEdge, Tour, TourStop, FilterState, Diagram, WaypointType } from '@/app/lib/types';
import { WAYPOINT_TYPES } from '@/app/lib/types';
import WaypointGraph, { type LinkEnds, type LinkEndsChange } from './WaypointGraph';
import WaypointDetail, { type PanelEditGuard } from './WaypointDetail';
import WaypointDialog, { type DialogStop } from './WaypointDialog';
import LinkDetail from './LinkDetail';
import TourBar from './TourBar';
import TourMarkdownView from './TourMarkdownView';
import WaypointForm, { type WaypointFormData } from './WaypointForm';
import { tourTitle } from '@/app/lib/tour-markdown';
import { arrangeAroundFrame } from '@/app/lib/arrange';
import type { Box } from '@/app/lib/make-room';
import {
  MINIMAL_MAP,
  OPEN_ON_TOUR,
  PRESENTATION,
  PROJECT_NAME,
  ROOT_DIAGRAM_ID,
  SITE_COLOR,
  SITE_NOTICE,
  START_HERE_TOUR,
  diagramIdFromSearch,
  diagramPathTo,
  diagramSearch,
  dataUrl,
  diagramTree,
  pickStartHereTourId,
} from '@/app/lib/project';
import { StartHere } from '@/app/components/StartHere';
import { EDIT_PASSCODE_HEADER } from '@/app/lib/edit-passcode';
import { useRepoUrl } from '@/app/lib/repo';
import { stopKey, useSeen } from '@/app/lib/seen';

type FormState =
  | { open: false }
  | { open: true; mode: 'create'; position: { x: number; y: number } | null }
  | { open: true; mode: 'edit'; waypoint: Waypoint };

type LoadState = 'loading' | 'ready' | 'error';

// Undo for deletes (this page view only; a reload empties the stack). Each
// entry holds what its delete removed. `saved` settles once the delete has
// reached the server (true if it succeeded), so an undo never races the
// delete it reverses.
type UndoEntry =
  | {
      kind: 'waypoint';
      key: number;
      waypoint: Waypoint;
      edges: WaypointEdge[];
      // The stop's old position in each tour it was in, with its narrative.
      stops: { tourId: string; tourName: string; index: number; stop: TourStop }[];
      // Its appearances on other diagrams (Dec 11), deleted with it on the server.
      appearances: Appearance[];
      saved: Promise<boolean>;
    }
  // A batch delete (the selection bar): one entry, undone as one.
  | {
      kind: 'waypoints';
      key: number;
      waypoints: Waypoint[];
      edges: WaypointEdge[];
      stops: { tourId: string; tourName: string; index: number; stop: TourStop }[];
      // The deleted waypoints' appearances, and the appearances on the diagram
      // shown that the batch removed (waypoints appearing there, not deleted).
      appearances: Appearance[];
      removedAppearances: Appearance[];
      saved: Promise<boolean>;
    }
  | { kind: 'edge'; key: number; edge: WaypointEdge; from: string; to: string; saved: Promise<boolean> }
  // Arrange around frame (Dec 11): the positions before, restored as one step.
  | { kind: 'moves'; key: number; diagramId: string; moves: BoxMove[] };

// One box's position change: a waypoint's own, or an appearance's on `diagramId`.
type BoxMove = { id: string; appearing: boolean; from: { x: number; y: number }; to: { x: number; y: number } };

const UNDO_LIMIT = 20;
const UNDO_TOAST_MS = 10_000;

function undoMessage(entry: UndoEntry): string {
  if (entry.kind === 'moves') return 'Arranged around the frame.';
  if (entry.kind === 'waypoints') {
    const n = entry.waypoints.length;
    const k = entry.removedAppearances.length;
    if (n === 0) return `Removed ${k} waypoint${k === 1 ? '' : 's'} from this diagram.`;
    const deleted = `Deleted ${n} waypoint${n === 1 ? '' : 's'}`;
    return k > 0 ? `${deleted}, removed ${k} from this diagram.` : `${deleted}.`;
  }
  return entry.kind === 'waypoint'
    ? `Deleted ${entry.waypoint.label}.`
    : `Deleted link ${entry.from} → ${entry.to}.`;
}

type StopEntry = { tourId: string; tourName: string; index: number; stop: TourStop };

// Each deleted waypoint's stop in each tour, with its old index, for undo.
function stopsOf(tours: Tour[], ids: Set<string>): StopEntry[] {
  return tours.flatMap(t =>
    t.stops.flatMap((stop, index) =>
      ids.has(stop.waypointId) ? [{ tourId: t.id, tourName: t.name, index, stop }] : [],
    ),
  );
}

// Ctrl/⌘-Z belongs to text undo while you're typing.
function isTyping(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

interface BulkDataResponse {
  waypoints: Waypoint[];
  edges: WaypointEdge[];
  tours: Tour[];
  // Since Dec 10 (diagrams-schema-and-api); a server on the old code sends none.
  diagrams?: Diagram[];
  // Since Dec 11 (waypoint-on-several-diagrams); likewise.
  appearances?: Appearance[];
}

const appearancePath = (a: { waypointId: string; diagramId: string }) =>
  `/api/appearances/${encodeURIComponent(a.waypointId)}/${encodeURIComponent(a.diagramId)}`;
const sameAppearance = (a: Appearance, b: { waypointId: string; diagramId: string }) =>
  a.waypointId === b.waypointId && a.diagramId === b.diagramId;
// Nominal node size for a diagram not shown (no measurements there).
const NOMINAL_WIDTH = 180;
// Where waypoints shown on another diagram go: right of its content, at the
// content's top; the origin on an empty diagram.
function spotRightOf(positions: { x: number; y: number }[]): { x: number; y: number } {
  if (positions.length === 0) return { x: 0, y: 0 };
  return {
    x: Math.max(...positions.map(p => p.x + NOMINAL_WIDTH)) + 80,
    y: Math.min(...positions.map(p => p.y)),
  };
}

/** The one diagram every site has, when the server sends none. */
const ROOT_DIAGRAM: Diagram = { id: ROOT_DIAGRAM_ID, name: 'Map', createdAt: '' };
const diagramsOf = (data: BulkDataResponse): Diagram[] =>
  data.diagrams && data.diagrams.length > 0 ? data.diagrams : [ROOT_DIAGRAM];
// A waypoint or tour the server sent without a diagram (old code) is on the root.
const diagramOf = (item: { diagramId?: string | null }): string => item.diagramId ?? ROOT_DIAGRAM_ID;

/** What createWaypoint takes: the form's fields; the diagram is the one shown unless given. */
type NewWaypointData = Omit<Waypoint, 'id' | 'position' | 'diagramId' | 'opensDiagramId'> &
  Partial<Pick<Waypoint, 'diagramId' | 'opensDiagramId'>>;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** A change to a link (updateEdge): a field left out is unchanged, null clears it. */
type EdgeChange = { [K in Exclude<keyof WaypointEdge, 'id'>]?: WaypointEdge[K] | null };

// A new id for a waypoint, edge, tour or diagram, made in the browser. The
// timestamp alone could repeat when two saves land in the same millisecond
// (two people on one site, or parallel test runs), and the server then
// refuses the second; the random ending makes that practically impossible.
function newId(prefix: 'w' | 'e' | 't' | 'd'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_FILTER_STATE: FilterState = Object.fromEntries(
  WAYPOINT_TYPES.map(t => [t, true])
) as FilterState;

// Edit passcode (app/lib/edit-passcode.ts): on a site that has one, writes
// carry it; this browser asks once and remembers it. Sites without one never ask.
const PASSCODE_KEY = 'cognitive-tours-edit-passcode';

function savedPasscode(): string | null {
  try {
    return localStorage.getItem(PASSCODE_KEY);
  } catch {
    return null;
  }
}

// Several writes refused at once (e.g. deleting a waypoint's edges) share one prompt.
let passcodePrompt: Promise<string | null> | null = null;

function askForPasscode(again: boolean): Promise<string | null> {
  passcodePrompt ??= Promise.resolve().then(() => {
    const entered = window.prompt(
      again
        ? "That passcode didn't work. Enter this map's edit passcode:"
        : 'This map needs a passcode to edit. Enter it once; this browser will remember it.',
    );
    passcodePrompt = null;
    const passcode = entered?.trim() || null;
    if (passcode) {
      try {
        localStorage.setItem(PASSCODE_KEY, passcode);
      } catch {
        // Storage blocked: the passcode works for this edit only.
      }
    }
    return passcode;
  });
  return passcodePrompt;
}

// Saves still on their way to the server; the map doesn't refresh itself
// while any are, so an older copy can't overwrite an optimistic change.
let pendingWrites = 0;

/** A refused write, with the server's reason when it gave one (`{ error }`), for the red banner. */
class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string | null,
  ) {
    super(`HTTP ${status}`);
  }
}

async function apiFetch(url: string, options: RequestInit): Promise<Response> {
  // The view-only presentation build has no server: every write is refused
  // here too, behind the hidden controls.
  if (PRESENTATION && (options.method ?? 'GET').toUpperCase() !== 'GET') {
    throw new ApiError(405, 'This is a view-only presentation.');
  }
  pendingWrites++;
  try {
    let passcode = savedPasscode();
    for (let attempt = 0; attempt < 3; attempt++) {
      const headers = new Headers(options.headers);
      if (passcode) headers.set(EDIT_PASSCODE_HEADER, passcode);
      const res = await fetch(url, { ...options, headers });
      if (res.status !== 401) {
        if (!res.ok) {
          let detail: string | null = null;
          try {
            detail = ((await res.json()) as { error?: string }).error ?? null;
          } catch {
            // No JSON body: the status is all there is.
          }
          throw new ApiError(res.status, detail);
        }
        return res;
      }
      passcode = await askForPasscode(passcode !== null);
      if (!passcode) throw new Error('Edit cancelled: this map needs a passcode');
    }
    throw new ApiError(401, null);
  } finally {
    pendingWrites--;
  }
}

/**
 * The current diagram's menu in the breadcrumb (Dec 10, doors-and-tours-per-
 * diagram): rename in place, and delete. The breadcrumb is drawn by
 * WaypointGraph, so this is rendered into its `nav` through a portal, after
 * the names: a "⋯" button opening Rename diagram / Delete diagram, and, while
 * renaming, a text box with Save and Cancel (Enter saves, Escape cancels) in
 * place of the current name, which a click on also starts. The root can be
 * renamed too (so "Map" can become "Overview"); deleting it, or a diagram
 * that still holds anything, the server refuses and the app says so.
 */
function DiagramMenu({
  container,
  name,
  onRename,
  onDelete,
  onArrange,
}: {
  container: HTMLElement;
  name: string;
  onRename: (name: string) => void;
  onDelete: () => void;
  onArrange?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState(name);
  const menuRef = useRef<HTMLDivElement>(null);

  // A new nav means a new diagram: close the menu and any rename. Derived
  // during render rather than by remounting on a key: unmounting a component
  // whose portal targets a subtree deleted in the same commit (the graph's
  // remount per diagram) left the old diagram's DOM in the document.
  const [seenContainer, setSeenContainer] = useState(container);
  if (seenContainer !== container) {
    setSeenContainer(container);
    setOpen(false);
    setRenaming(false);
  }

  const startRename = useCallback(() => {
    setValue(name);
    setOpen(false);
    setRenaming(true);
  }, [name]);

  // A click on the current name starts the rename (the name is WaypointGraph's
  // element, so the listener sits on the nav).
  useEffect(() => {
    const current = container.querySelector<HTMLElement>('[data-testid="breadcrumb-current"]');
    if (current) {
      current.style.cursor = 'text';
      current.title = `${name} (click to rename)`;
    }
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-testid="breadcrumb-current"]')) startRename();
    };
    container.addEventListener('click', onClick);
    return () => {
      container.removeEventListener('click', onClick);
      if (current) {
        current.style.cursor = '';
        current.title = name;
      }
    };
  }, [container, name, startRename]);

  // The text box takes the name's place while renaming.
  useEffect(() => {
    const current = container.querySelector<HTMLElement>('[data-testid="breadcrumb-current"]');
    if (!current) return;
    current.style.display = renaming ? 'none' : '';
    return () => {
      current.style.display = '';
    };
  }, [container, renaming]);

  // The menu closes on a click anywhere else (capture phase, as the filter
  // panel: React Flow stops pointer events from bubbling off the canvas).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  const finishRename = () => {
    const next = value.trim();
    if (next && next !== name) onRename(next);
    setRenaming(false);
  };

  return createPortal(
    renaming ? (
      <form
        data-testid="diagram-rename-form"
        className="flex items-center gap-1 min-w-0"
        onSubmit={e => {
          e.preventDefault();
          finishRename();
        }}
      >
        <input
          autoFocus
          data-testid="diagram-name-input"
          aria-label="Diagram name"
          value={value}
          onChange={e => setValue(e.target.value)}
          onFocus={e => e.target.select()}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setRenaming(false);
            }
          }}
          className="border border-gray-300 rounded px-2 py-0.5 text-sm font-bold text-gray-900 w-48 max-w-[40vw]"
        />
        <button
          type="submit"
          data-testid="diagram-rename-save"
          disabled={!value.trim()}
          className="px-2 py-0.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          data-testid="diagram-rename-cancel"
          onClick={() => setRenaming(false)}
          className="px-2 py-0.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          Cancel
        </button>
      </form>
    ) : (
      <div
        className="relative shrink-0"
        ref={menuRef}
        onKeyDown={e => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <button
          type="button"
          aria-label="Diagram menu"
          title="Rename or delete this diagram"
          aria-haspopup="menu"
          aria-expanded={open}
          data-testid="diagram-menu-button"
          onClick={() => setOpen(o => !o)}
          className="w-6 h-6 rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 text-base leading-none"
        >
          ⋯
        </button>
        {open && (
          <div
            role="menu"
            data-testid="diagram-menu"
            className="absolute left-0 top-full mt-1 z-20 min-w-[11rem] bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-sm text-gray-900"
          >
            <button
              role="menuitem"
              data-testid="diagram-rename"
              onClick={startRename}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-50"
            >
              Rename diagram
            </button>
            {onArrange && (
              <button
                role="menuitem"
                data-testid="diagram-arrange"
                title="Lay the boxes out under the frame: inputs left, outputs below, runs on right"
                onClick={() => {
                  setOpen(false);
                  onArrange();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-50"
              >
                Arrange around frame
              </button>
            )}
            <button
              role="menuitem"
              data-testid="diagram-delete"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
              className="w-full text-left px-3 py-1.5 text-red-600 hover:bg-red-50"
            >
              Delete diagram
            </button>
          </div>
        )}
      </div>
    ),
    container,
  );
}

/**
 * `presentation`: in the presentation build (NEXT_PUBLIC_PRESENTATION), the
 * name of the presentation this page shows, whose snapshot it loads
 * (app/[name]/page.presentation.tsx). Unset on every normal site.
 */
export default function CognitiveToursApp({ presentation }: { presentation?: string } = {}) {
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [edges, setEdges] = useState<WaypointEdge[]>([]);
  const [tours, setTours] = useState<Tour[]>([]);
  // A waypoint shown on diagrams besides its home (Dec 11,
  // waypoint-on-several-diagrams), each at that diagram's own position.
  const [appearances, setAppearances] = useState<Appearance[]>([]);
  // Diagrams (Dec 10, diagram-navigation): the site is a tree of diagrams and
  // the app shows one at a time, `currentDiagramId`. `diagramPathIds` is the
  // breadcrumb, root first: the path descended, or on a reload or deep link
  // the one computed from the first door that opens each diagram
  // (diagramPathTo). The URL carries the diagram as ?d=<id>; see goToDiagram.
  const [diagrams, setDiagrams] = useState<Diagram[]>([ROOT_DIAGRAM]);
  const [currentDiagramId, setCurrentDiagramId] = useState<string>(ROOT_DIAGRAM_ID);
  const [diagramPathIds, setDiagramPathIds] = useState<string[]>([ROOT_DIAGRAM_ID]);
  // Which door each child diagram was entered through in this page view, so
  // going up lands with that door selected (else the first door that opens it).
  const doorUsedRef = useRef<Map<string, string>>(new Map());
  // The diagram shown, for callbacks that outlive a render (the refresh below).
  const currentDiagramIdRef = useRef(currentDiagramId);
  useEffect(() => {
    currentDiagramIdRef.current = currentDiagramId;
  }, [currentDiagramId]);
  // Open on a tour (below) happens once per page load, on whichever diagram
  // the page lands on (the root, or the one a deep link names).
  const launchedOnTourRef = useRef(false);
  const [selectedWaypointId, setSelectedWaypointId] = useState<string | null>(null);
  // The link shown in the dialog (About this link); never together with a waypoint.
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  // The reading surface (Dec 10): a card docked in the map's bottom-right
  // corner showing the selected waypoint or link. A click opens it; Escape,
  // a click on empty canvas or Close closes it (a search selects without
  // opening it). The card's element, for the graph's step rule, which treats
  // the strip under it as off screen.
  const [dialogOpen, setDialogOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [activeTourId, setActiveTourId] = useState<string | null>(null);
  // The index of the stop last opened (for the markdown view's highlight and
  // where Prev/Next continue from).
  const [activeTourStep, setActiveTourStepRaw] = useState<number>(0);
  // During a tour: the stop whose dialog was closed last ("where you left
  // off", a dashed ring on the map; the trail is drawn up to it), and
  // whether any stop has been opened yet (the Start here arrow shows until
  // one has). Both reset on a tour switch.
  const [lastReadStopId, setLastReadStopId] = useState<string | null>(null);
  const [tourVisited, setTourVisited] = useState(false);
  const [form, setForm] = useState<FormState>({ open: false });
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filterState, setFilterState] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [searchQuery, setSearchQuery] = useState('');
  const [markdownViewOpen, setMarkdownViewOpen] = useState(false);
  const [tourEditorOpen, setTourEditorOpen] = useState(false);
  const { repoUrl } = useRepoUrl();
  // Per-node debounce map for position changes (onNodesChange fires on every drag frame).
  const positionDebounceMap = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  // Set by WaypointGraph while the map is shown: where a new waypoint should go.
  const placementRef = useRef<(() => { x: number; y: number } | null) | null>(null);

  // Red "new" halo on what this browser hasn't seen yet (app/lib/seen.ts).
  const { newAtLoad, arrivedAfterLoad, isNewWaypoint, isNewStop, markWaypointsSeen, markStopsSeen } =
    // Not in the view-only presentation build: nothing is new to a reader,
    // and the seen list is never written.
    useSeen(waypoints, tours, loadState === 'ready' && !PRESENTATION);
  // Waypoints the graph should make room for (app/lib/make-room.ts): ones you
  // create, once per page load the new ones a skill or teammate added, and
  // those that turn up when the map refreshes on your return to the tab.
  const [createdNeedingRoom, setCreatedNeedingRoom] = useState<string[]>([]);
  const [roomMadeOnLoad, setRoomMadeOnLoad] = useState(false);
  const [arrivedRoomed, setArrivedRoomed] = useState(0);
  const makeRoomFor = useMemo(
    () => [
      ...(roomMadeOnLoad ? [] : newAtLoad),
      ...arrivedAfterLoad.slice(arrivedRoomed),
      ...createdNeedingRoom,
    ],
    [roomMadeOnLoad, newAtLoad, arrivedAfterLoad, arrivedRoomed, createdNeedingRoom],
  );
  // What you just created glows, like a skill's new waypoint, until you click
  // into its Description field or it has a description (this page view only),
  // and the map zooms to it. On load, the map zooms to fit the new waypoints a
  // skill or teammate added (they glow via the seen list).
  const [justCreated, setJustCreated] = useState<string[]>([]);
  const [createdFocus, setCreatedFocus] = useState<{ ids: string[]; key: number } | null>(null);
  const focusRequest = useMemo(
    () => createdFocus ?? (newAtLoad.length > 0 ? { ids: newAtLoad, key: 0 } : null),
    [createdFocus, newAtLoad],
  );
  const clearJustCreated = useCallback((id: string | null) => {
    if (id) setJustCreated(prev => (prev.includes(id) ? prev.filter(x => x !== id) : prev));
  }, []);
  const onRoomMade = useCallback(() => {
    setCreatedNeedingRoom([]);
    if (newAtLoad.length > 0) setRoomMadeOnLoad(true);
    setArrivedRoomed(arrivedAfterLoad.length);
  }, [newAtLoad, arrivedAfterLoad]);
  // Selecting a waypoint doesn't count as seeing it: its red halo stays until
  // you click into its Description field (WaypointForm) or it has one. The
  // same goes for the glow on one you just created.
  const glowingCreated = useMemo(
    () => justCreated.filter(id => !waypoints.find(w => w.id === id)?.description?.trim()),
    [justCreated, waypoints],
  );

  // Filter panel's "New to you only": show just the waypoints with a red halo
  // (new to this browser, or just created). It unticks itself once none are
  // left, so you're never left looking at an empty map.
  const newWaypointIds = useMemo(
    () => new Set(waypoints.filter(w => isNewWaypoint(w) || glowingCreated.includes(w.id)).map(w => w.id)),
    [waypoints, isNewWaypoint, glowingCreated],
  );
  const [newOnly, setNewOnly] = useState(false);
  if (newOnly && newWaypointIds.size === 0) setNewOnly(false);

  // What the diagram shown holds: its waypoints, the links with both ends on
  // it (a link carries no diagram; one whose ends are on different diagrams
  // is kept in the data and drawn nowhere), and since doors-and-tours-per-
  // diagram its tours: the selector lists only these, and counts the rest.
  // Since Dec 11 (waypoint-on-several-diagrams) a diagram also draws the
  // waypoints that appear on it, at their appearance's position: the same
  // waypoint (same node id), so editing it here edits it everywhere.
  // `homeWaypoints` are the ones that live here (Export full map, the
  // tour editor's lists); `appearingIds` the ones that only appear here.
  const homeWaypoints = useMemo(
    () => waypoints.filter(w => diagramOf(w) === currentDiagramId),
    [waypoints, currentDiagramId],
  );
  const { diagramWaypoints, appearingIds } = useMemo(() => {
    const here = new Map<string, { x: number; y: number }>();
    for (const a of appearances) if (a.diagramId === currentDiagramId) here.set(a.waypointId, a.position);
    if (here.size === 0) return { diagramWaypoints: homeWaypoints, appearingIds: new Set<string>() };
    const appearing = waypoints.flatMap(w => {
      const position = here.get(w.id);
      // Never at home, nor where it is the frame box (the server refuses both).
      if (!position || diagramOf(w) === currentDiagramId || w.opensDiagramId === currentDiagramId) return [];
      return [{ ...w, position }];
    });
    return { diagramWaypoints: [...homeWaypoints, ...appearing], appearingIds: new Set(appearing.map(w => w.id)) };
  }, [waypoints, appearances, homeWaypoints, currentDiagramId]);
  const appearingIdsRef = useRef(appearingIds);
  useEffect(() => {
    appearingIdsRef.current = appearingIds;
  }, [appearingIds]);
  const diagramTours = useMemo(() => tours.filter(t => diagramOf(t) === currentDiagramId), [tours, currentDiagramId]);
  const diagramNameOf = useCallback(
    (id: string): string | null => diagrams.find(d => d.id === id)?.name ?? null,
    [diagrams],
  );
  // The frame box (Dec 10, feature-diagrams; ADR 009 rule 2, "the child is
  // the parent box opened"): the door that opens the diagram shown is drawn
  // in it, the same waypoint, so what you are inside is never in doubt. It
  // belongs to the parent's data: not in this diagram's waypoints, picker,
  // export or counts. Of several doors, one on the breadcrumb's parent, else
  // the first. The root has none.
  const frameWaypoint = useMemo(() => {
    const doors = waypoints.filter(w => w.opensDiagramId === currentDiagramId);
    if (doors.length === 0) return null;
    const parentId = diagramPathIds[diagramPathIds.length - 2];
    return doors.find(d => diagramOf(d) === parentId) ?? doors[0];
  }, [waypoints, currentDiagramId, diagramPathIds]);
  // The links drawn: both ends here (home or appearing), or one end here and
  // the other the frame box. A link with one end elsewhere is not drawn on
  // this diagram (it stays in the data; show its other end here to see it).
  const diagramEdges = useMemo(() => {
    const here = new Set(diagramWaypoints.map(w => w.id));
    const frameId = frameWaypoint?.id ?? null;
    const shown: WaypointEdge[] = [];
    for (const e of edges) {
      const s = here.has(e.source);
      const t = here.has(e.target);
      if (s && t) shown.push(e);
      else if ((s && e.target === frameId) || (t && e.source === frameId)) shown.push(e);
    }
    return shown;
  }, [edges, diagramWaypoints, frameWaypoint]);
  const currentDiagram = diagrams.find(d => d.id === currentDiagramId) ?? ROOT_DIAGRAM;
  // Off the root, exports and the markdown view title a tour with its diagram's name.
  const exportDiagramName = currentDiagramId === ROOT_DIAGRAM_ID ? null : currentDiagram.name;
  const diagramPath = useMemo(
    () => diagramPathIds.map(id => ({ id, name: diagramNameOf(id) ?? id })),
    [diagramPathIds, diagramNameOf],
  );
  // The Diagrams menu's tree (Dec 11, diagrams-menu Part A): every diagram,
  // each under the diagram holding the first door that opens it.
  const diagramMenuTree = useMemo(
    () =>
      diagramTree(
        diagrams,
        waypoints.map(w => ({ diagramId: diagramOf(w), opensDiagramId: w.opensDiagramId })),
      ).map(({ diagram, depth }) => ({ id: diagram.id, name: diagram.name, depth })),
    [diagrams, waypoints],
  );

  // The Tours menu and the header's selector list every tour of the site
  // (Dec 11, tours-menu-and-label-size Part A), grouped under its home diagram
  // in the Diagrams menu's tree order, alphabetical within a group; a diagram
  // with no tours has no group.
  const tourGroups = useMemo(
    () =>
      diagramMenuTree
        .map(d => ({
          id: d.id,
          name: d.name,
          tours: tours.filter(t => diagramOf(t) === d.id).sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .filter(g => g.tours.length > 0),
    [diagramMenuTree, tours],
  );

  const selectedWaypoint = waypoints.find(w => w.id === selectedWaypointId) ?? null;
  // A link deleted meanwhile (with its waypoint, say) simply stops showing.
  const selectedEdge = edges.find(e => e.id === selectedEdgeId) ?? null;
  const activeTour = tours.find(t => t.id === activeTourId) ?? null;
  const activeTourLength = activeTour?.stops.length ?? 0;
  const showingMarkdown = markdownViewOpen && !!activeTour;

  // The current stop is the one open in the dialog, if it is a stop of the
  // active tour; with the dialog closed there is none (the map keeps the one
  // closed last marked as lastReadStopId). The stop at activeTourStep is
  // only where Prev/Next and the markdown view continue from.
  const selectedStopIndex = activeTour?.stops.findIndex(s => s.waypointId === selectedWaypointId) ?? -1;
  const openStopIndex = dialogOpen && !selectedEdge && selectedStopIndex >= 0 ? selectedStopIndex : -1;
  const currentStopWaypointId = openStopIndex >= 0 ? selectedWaypointId : null;
  const currentNarrative = openStopIndex >= 0 ? activeTour?.stops[openStopIndex]?.narrative?.trim() ?? '' : '';
  const lastReadIndex = activeTour?.stops.findIndex(s => s.waypointId === lastReadStopId) ?? -1;
  // How far the tour has been walked, for the trail: to the open stop, else
  // to the one closed last, else nowhere yet.
  const tourStepIndex = openStopIndex >= 0 ? openStopIndex : lastReadIndex;
  const markdownJumpIndex = selectedStopIndex >= 0 ? selectedStopIndex : activeTourStep;

  useEffect(() => {
    if (!showingMarkdown) return;
    document.getElementById(`stop-${markdownJumpIndex}`)?.scrollIntoView({ behavior: 'auto', block: 'start' });
  }, [showingMarkdown, markdownJumpIndex]);

  // The map as last loaded from the server (its JSON), so a refresh that
  // finds nothing new changes nothing.
  const lastLoadedRef = useRef('');

  // T015: Startup fetch — load all persisted data on mount.
  useEffect(() => {
    void (async () => {
      try {
        // The presentation build reads the presentation's committed snapshot.
        const res = await fetch(dataUrl(presentation));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const data = JSON.parse(text) as BulkDataResponse;
        lastLoadedRef.current = text;
        setWaypoints(data.waypoints);
        setEdges(data.edges);
        setTours(data.tours);
        setAppearances(data.appearances ?? []);
        const loadedDiagrams = diagramsOf(data);
        setDiagrams(loadedDiagrams);
        // The diagram in the URL (?d=<id>), if it exists; else the root, and
        // an unknown or deleted id is taken out of the URL so a reload agrees.
        const asked = diagramIdFromSearch(window.location.search);
        if (asked && loadedDiagrams.some(d => d.id === asked)) {
          setCurrentDiagramId(asked);
          setDiagramPathIds(diagramPathTo(asked, data.waypoints.map(w => ({ diagramId: diagramOf(w), opensDiagramId: w.opensDiagramId }))));
        } else if (asked) {
          window.history.replaceState(null, '', window.location.pathname);
        }
        setLoadState('ready');
      } catch {
        setLoadState('error');
      }
    })();
  }, [presentation]);

  const clearErrorAfterDelay = useCallback(() => {
    setTimeout(() => setErrorMessage(null), 5000);
  }, []);

  // Undo for deletes: a stack of the last UNDO_LIMIT deletes (a ref, so two
  // quick Ctrl/⌘-Z presses never undo the same one twice), and a toast for
  // the most recent, shown for 10 seconds or until the next delete.
  const undoStackRef = useRef<UndoEntry[]>([]);
  const undoKeyRef = useRef(0);
  const [undoToast, setUndoToast] = useState<UndoEntry | null>(null);

  // Refresh on return (Nov 11): when you come back to the tab (say, after
  // running a suggest skill in the terminal), reload the map quietly, so what
  // a skill or teammate added appears with its red halo. At most every 5 s;
  // never while a form, the tour editor or a dialog is open, a save is on its
  // way, or a waypoint is being dragged (it tries again on the next return).
  // Selection, the active tour, the camera and filters stay as they are.
  const busyRef = useRef(false);
  busyRef.current = form.open || tourEditorOpen || loadState !== 'ready';
  useEffect(() => {
    // The presentation build's snapshot never changes under it.
    if (PRESENTATION) return;
    let lastTry = 0;
    const blocked = () =>
      busyRef.current ||
      pendingWrites > 0 ||
      positionDebounceMap.current.size > 0 ||
      !!document.querySelector('[role="dialog"], .react-flow__node.dragging');
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || blocked()) return;
      if (Date.now() - lastTry < 5000) return;
      lastTry = Date.now();
      try {
        const res = await fetch('/api/data', { cache: 'no-store' });
        if (!res.ok) return;
        const text = await res.text();
        if (text === lastLoadedRef.current || blocked()) return;
        const data = JSON.parse(text) as BulkDataResponse;
        lastLoadedRef.current = text;
        setWaypoints(data.waypoints);
        setEdges(data.edges);
        setTours(data.tours);
        setAppearances(data.appearances ?? []);
        const freshDiagrams = diagramsOf(data);
        setDiagrams(freshDiagrams);
        // The diagram shown stays; one deleted elsewhere falls back to the root.
        setCurrentDiagramId(prev => {
          if (freshDiagrams.some(d => d.id === prev)) return prev;
          setDiagramPathIds([ROOT_DIAGRAM_ID]);
          window.history.replaceState(null, '', window.location.pathname);
          return ROOT_DIAGRAM_ID;
        });
        const waypointIds = new Set(data.waypoints.map(w => w.id));
        const edgeIds = new Set(data.edges.map(e => e.id));
        setSelectedWaypointId(prev => (prev && !waypointIds.has(prev) ? null : prev));
        setSelectedEdgeId(prev => (prev && !edgeIds.has(prev) ? null : prev));
        // A tour deleted elsewhere ends. (Until Dec 11 one moved off the
        // diagram shown did too; a tour now runs across diagrams.)
        setActiveTourId(prev => (prev && !data.tours.some(t => t.id === prev) ? null : prev));
        // A delete someone undid or redid elsewhere: don't let undo duplicate it.
        undoStackRef.current = undoStackRef.current.filter(e =>
          e.kind === 'moves'
            ? e.moves.every(m => waypointIds.has(m.id))
            : e.kind === 'waypoint'
            ? !waypointIds.has(e.waypoint.id)
            : e.kind === 'waypoints'
              ? e.waypoints.length === 0 || !e.waypoints.some(w => waypointIds.has(w.id))
              : !edgeIds.has(e.edge.id),
        );
      } catch {
        // Offline or a hiccup: keep what's shown; the next return tries again.
      }
    };
    const onReturn = () => void refresh();
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, []);

  useEffect(() => {
    if (!undoToast) return;
    const timer = setTimeout(() => setUndoToast(null), UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [undoToast]);

  const pushUndo = useCallback((entry: UndoEntry) => {
    if (PRESENTATION) return;
    undoStackRef.current = [...undoStackRef.current, entry].slice(-UNDO_LIMIT);
    setUndoToast(entry);
  }, []);

  // A delete that failed was already rolled back, so there's nothing to undo.
  const dropUndo = useCallback((key: number) => {
    undoStackRef.current = undoStackRef.current.filter(e => e.key !== key);
    setUndoToast(t => (t?.key === key ? null : t));
  }, []);

  // Select a waypoint (or none: empty canvas). `open`: show it in the dialog
  // (a click does; the search box only spotlights). A dialog shows a waypoint
  // or a link, never both. During a tour, opening a stop makes it the current
  // stop, whichever it is: every stop is reachable by a click, in any order.
  const selectWaypoint = useCallback(
    (id: string | null, open: boolean) => {
      setSelectedWaypointId(id);
      setSelectedEdgeId(null);
      setDialogOpen(open && id !== null);
      if (open && id !== null && activeTour) {
        const index = activeTour.stops.findIndex(s => s.waypointId === id);
        if (index >= 0) {
          setActiveTourStepRaw(index);
          setTourVisited(true);
        }
      }
    },
    [activeTour],
  );

  // An in-place edit open in the dialog, and a move waiting on "Save your
  // changes?" (Save / Discard / Keep editing) because of it.
  const panelEditRef = useRef<PanelEditGuard | null>(null);
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null);
  const guardPanelEdit = useCallback((action: () => void) => {
    if (panelEditRef.current?.dirty) setLeaveAction(() => action);
    else action();
  }, []);

  // Selecting a link: the dialog becomes About this link and the waypoint
  // selection clears; the tour, if any, is left as it is. Deselecting (React
  // Flow's own, on a click elsewhere) only clears the link.
  const selectEdge = useCallback((id: string | null) => {
    setSelectedEdgeId(id);
    if (id !== null) {
      setSelectedWaypointId(null);
      setDialogOpen(true);
    }
  }, []);

  // Closing the card (Escape, a click on empty canvas, Close) leaves the tour
  // active and the map where it is; a stop just closed is marked as where you
  // left off. The selection clears with it, so nothing stays highlighted.
  // On a minimal map (Dec 11, new-diagram-and-close-refit Part A) the close
  // also asks the graph to fit the diagram again (fitRequest, a counter), so
  // the pans the steps made to clear the card are undone and the whole
  // diagram is back in frame; with the setting off a hand pan or zoom is
  // never undone by a close, as it is never undone by a step.
  const [fitRequest, setFitRequest] = useState(0);
  const closeDialog = useCallback(() => {
    guardPanelEdit(() => {
      if (currentStopWaypointId) setLastReadStopId(currentStopWaypointId);
      setDialogOpen(false);
      setSelectedWaypointId(null);
      setSelectedEdgeId(null);
      if (MINIMAL_MAP) setFitRequest(n => n + 1);
    });
  }, [guardPanelEdit, currentStopWaypointId]);

  // Go to a diagram (Dec 10). `push`: add a history entry, so the browser's
  // Back goes up (a click does; Back and Forward arrive as popstate and
  // don't). Down through a door remembers the door, so going back up lands
  // with that door selected and its card closed; up to a diagram on the path
  // keeps the path descended; anywhere else (Forward, a deep link) the path
  // is computed from the first door that opens each diagram. The active tour
  // stays (Dec 11, tour-across-diagrams: a tour may run across diagrams; from
  // doors-and-tours-per-diagram until then a diagram change ended it); the
  // search clears; the type filters stay. The graph remounts for the new
  // diagram (its key), which fits it to the window.
  // The breadcrumb and a double-click on a door ask "Save your changes?" first
  // (navigateTo, below); Back and Forward don't, like a reload.
  // `selectId` (Dec 10, feature-diagrams): land with that waypoint selected
  // instead of a door, for travelling to a waypoint on its own diagram.
  // `open` (Dec 11): open `selectId`'s card there too (Prev or Next onto a
  // stop on another diagram).
  const goToDiagram = useCallback(
    (id: string, opts: { push?: boolean; doorId?: string; selectId?: string; open?: boolean } = {}) => {
      const { push = true, doorId, selectId, open = false } = opts;
      if (!diagrams.some(d => d.id === id)) {
        setErrorMessage("That diagram doesn't exist any more.");
        clearErrorAfterDelay();
        return;
      }
      if (id === currentDiagramId) return;
      if (doorId) doorUsedRef.current.set(id, doorId);
      const idx = diagramPathIds.indexOf(id);
      let path: string[];
      let selectDoor: string | null = null;
      if (idx >= 0) {
        path = diagramPathIds.slice(0, idx + 1);
        const child = diagramPathIds[idx + 1];
        const used = doorUsedRef.current.get(child);
        const onTarget = (wid: string) => waypoints.some(w => w.id === wid && diagramOf(w) === id);
        selectDoor =
          (used && onTarget(used) ? used : null) ??
          waypoints.find(w => diagramOf(w) === id && w.opensDiagramId === child)?.id ??
          null;
      } else if (doorId) {
        path = [...diagramPathIds, id];
      } else {
        path = diagramPathTo(id, waypoints.map(w => ({ diagramId: diagramOf(w), opensDiagramId: w.opensDiagramId })));
      }
      setSelectedWaypointId(selectId ?? selectDoor);
      setSelectedEdgeId(null);
      setDialogOpen(open && !!selectId);
      setSearchQuery('');
      setCreatedFocus(null);
      setCurrentDiagramId(id);
      setDiagramPathIds(path);
      if (push) window.history.pushState(null, '', `${window.location.pathname}${diagramSearch(id)}`);
    },
    [diagrams, currentDiagramId, diagramPathIds, waypoints, clearErrorAfterDelay],
  );
  const navigateTo = useCallback(
    (id: string, opts?: { doorId?: string; selectId?: string }) => guardPanelEdit(() => goToDiagram(id, opts)),
    [guardPanelEdit, goToDiagram],
  );

  // Down through a door: a double-click on the door on the map (Dec 10,
  // minimal-map Part A). The card's Open button took the same path until the
  // door row went later that day (feature-diagrams, third round).
  // A double-click on a waypoint that isn't a door does nothing (it opened
  // the edit form from Nov 4 to Dec 10; Edit is under the card's More).
  const descendThrough = useCallback(
    (doorId: string) => {
      const door = waypoints.find(w => w.id === doorId);
      if (door?.opensDiagramId) navigateTo(door.opensDiagramId, { doorId });
    },
    [waypoints, navigateTo],
  );

  // Diagrams from the app (Dec 10, doors-and-tours-per-diagram). A new one
  // comes from the waypoint form's "New diagram…" (handleFormSave, below),
  // which needs it on the server before the door that opens it is saved, so
  // this resolves once the server has it (null if it refused; the caller says
  // so). Rename is optimistic with rollback, like updateEdge. Delete asks the
  // server first: it refuses the root and a diagram that still holds
  // waypoints or tours, and its reason goes in the red banner; on success the
  // app lands on the parent with the door that opened the diagram selected
  // (goToDiagram finds it while the door still opens it), and forgets the
  // diagram and the door's opensDiagramId, as the server did.
  const createDiagram = useCallback(async (name: string): Promise<Diagram | null> => {
    const id = newId('d');
    const diagram: Diagram = { id, name, createdAt: new Date().toISOString() };
    setDiagrams(prev => [...prev, diagram]);
    try {
      await apiFetch('/api/diagrams', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ id, name }) });
      return diagram;
    } catch {
      setDiagrams(prev => prev.filter(d => d.id !== id));
      return null;
    }
  }, []);

  const renameDiagram = useCallback(
    (id: string, name: string) => {
      const original = diagrams.find(d => d.id === id);
      if (!original || original.name === name) return;
      setDiagrams(prev => prev.map(d => (d.id === id ? { ...d, name } : d)));
      void (async () => {
        try {
          await apiFetch(`/api/diagrams/${id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ name }) });
        } catch {
          setDiagrams(prev => prev.map(d => (d.id === id ? original : d)));
          setErrorMessage('Failed to rename diagram.');
          clearErrorAfterDelay();
        }
      })();
    },
    [diagrams, clearErrorAfterDelay],
  );

  const deleteDiagram = useCallback(
    async (id: string) => {
      const parentId = diagramPathIds[diagramPathIds.indexOf(id) - 1] ?? ROOT_DIAGRAM_ID;
      try {
        await apiFetch(`/api/diagrams/${id}`, { method: 'DELETE' });
      } catch (err) {
        setErrorMessage(err instanceof ApiError && err.detail ? err.detail : 'Failed to delete diagram.');
        clearErrorAfterDelay();
        return;
      }
      if (currentDiagramId === id) goToDiagram(parentId);
      setDiagrams(prev => prev.filter(d => d.id !== id));
      setWaypoints(prev => prev.map(w => (w.opensDiagramId === id ? { ...w, opensDiagramId: null } : w)));
    },
    [diagramPathIds, currentDiagramId, goToDiagram, clearErrorAfterDelay],
  );

  // Back and Forward: the diagram the URL now names, without a new entry.
  const goToDiagramRef = useRef(goToDiagram);
  useEffect(() => {
    goToDiagramRef.current = goToDiagram;
  }, [goToDiagram]);
  useEffect(() => {
    const onPop = () => {
      goToDiagramRef.current(diagramIdFromSearch(window.location.search) ?? ROOT_DIAGRAM_ID, { push: false });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // T018. Resolves with the new id once the server has it, null if it refused
  // (the waypoint is then taken off the map and the banner says so), so a
  // caller that needs the waypoint to exist before going on, such as
  // createDiagramWithDoor, can wait; the form doesn't.
  const createWaypoint = useCallback(
    async (data: NewWaypointData, placement: { x: number; y: number } | null): Promise<string | null> => {
      const id = newId('w');
      // Normally where the cursor last was on the map (see WaypointGraph's
      // placementRef). When the map isn't showing (markdown view, or the
      // empty-map screen), fall back to the top-right corner of the diagram.
      const here = diagramWaypoints;
      const maxX = here.length > 0 ? Math.max(...here.map(w => w.position.x)) : 400;
      const minY = here.length > 0 ? Math.min(...here.map(w => w.position.y)) : 100;
      const position = placement ?? { x: maxX + 150, y: minY };
      // On the diagram shown (the client sends diagramId since Dec 10).
      const newWaypoint: Waypoint = {
        id,
        position,
        ...data,
        diagramId: data.diagramId ?? currentDiagramId,
        opensDiagramId: data.opensDiagramId ?? null,
      };
      markWaypointsSeen([id]); // your own waypoint is never "new" to you
      setWaypoints(prev => [...prev, newWaypoint]);
      setCreatedNeedingRoom(prev => [...prev, id]);
      setJustCreated(prev => [...prev, id]);
      setCreatedFocus({ ids: [id], key: Date.now() });
      try {
        await apiFetch('/api/waypoints', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify(newWaypoint),
        });
        return id;
      } catch {
        setWaypoints(prev => prev.filter(w => w.id !== id));
        setErrorMessage('Failed to save waypoint.');
        clearErrorAfterDelay();
        return null;
      }
    },
    [diagramWaypoints, currentDiagramId, clearErrorAfterDelay, markWaypointsSeen],
  );

  // The New diagram icon in the map's bottom-left stack (Dec 11,
  // new-diagram-and-close-refit Part B): three things in order. The diagram
  // (createDiagram); a door to it on the diagram shown, with the name as its
  // label, the chosen type, no description (so it glows red on the parent
  // until it has one) and placed by the New waypoint rule (the last click,
  // else the cursor, else mid-view, with make-room); then the descent through
  // that door, as a double-click on it would. If the diagram can't be created
  // nothing else happens; if the door can't be saved the diagram is deleted
  // again; the red banner says which. The descent reads the latest
  // descendThrough through a ref: this callback's own closure predates the
  // waypoint and the diagram it just made. (Placed after createWaypoint, not
  // right after createDiagram, because it lists createWaypoint among its
  // dependencies, which is declared between the two.)
  const descendThroughRef = useRef(descendThrough);
  useEffect(() => {
    descendThroughRef.current = descendThrough;
  }, [descendThrough]);
  const createDiagramWithDoor = useCallback(
    async (name: string, type: WaypointType) => {
      const diagram = await createDiagram(name);
      if (!diagram) {
        setErrorMessage(`The diagram "${name}" couldn't be created.`);
        clearErrorAfterDelay();
        return;
      }
      const doorId = await createWaypoint(
        { label: name, type, description: '', opensDiagramId: diagram.id },
        placementRef.current?.() ?? null,
      );
      if (!doorId) {
        setDiagrams(prev => prev.filter(d => d.id !== diagram.id));
        try {
          await apiFetch(`/api/diagrams/${diagram.id}`, { method: 'DELETE' });
        } catch {
          // The server kept an empty diagram; the banner below already says the door failed.
        }
        setErrorMessage(`The door to "${name}" couldn't be saved, so the diagram wasn't made.`);
        clearErrorAfterDelay();
        return;
      }
      descendThroughRef.current(doorId);
    },
    [createDiagram, createWaypoint, clearErrorAfterDelay],
  );

  // Arrange around the frame (Dec 11, labels-sides-arrange Part C). Positions
  // save at once, as a drag does (a waypoint that only appears on the diagram
  // saves its appearance's position, never its home one). Sizes come from the
  // drawn nodes where there are any, else the default box.
  const applyMoves = useCallback(
    (diagramId: string, moves: BoxMove[], direction: 'to' | 'from') => {
      const pos = (m: BoxMove) => (direction === 'to' ? m.to : m.from);
      const appearingIdSet = new Set(moves.filter(m => m.appearing).map(m => m.id));
      const moved = new Map(moves.map(m => [m.id, pos(m)]));
      setWaypoints(prev => prev.map(w => (moved.has(w.id) && !appearingIdSet.has(w.id) ? { ...w, position: moved.get(w.id)! } : w)));
      setAppearances(prev =>
        prev.map(a => (a.diagramId === diagramId && appearingIdSet.has(a.waypointId) ? { ...a, position: moved.get(a.waypointId)! } : a)),
      );
      void Promise.allSettled(
        moves.map(m =>
          apiFetch(m.appearing ? appearancePath({ waypointId: m.id, diagramId }) : `/api/waypoints/${m.id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify({ position: pos(m) }),
          }),
        ),
      ).then(results => {
        if (results.some(r => r.status === 'rejected')) {
          setErrorMessage('Failed to save positions.');
          clearErrorAfterDelay();
        }
      });
    },
    [clearErrorAfterDelay],
  );
  const restoreMoves = useCallback(
    (entry: Extract<UndoEntry, { kind: 'moves' }>) => applyMoves(entry.diagramId, entry.moves, 'from'),
    [applyMoves],
  );
  const arrangeBoxes = useCallback(
    (
      diagramId: string,
      frameId: string,
      items: { id: string; position: { x: number; y: number }; appearing: boolean }[],
      linkList: WaypointEdge[],
    ): BoxMove[] => {
      const boxes: Box[] = items.map(i => {
        const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(i.id)}"]`);
        return { id: i.id, x: i.position.x, y: i.position.y, w: el?.offsetWidth || 180, h: el?.offsetHeight || 60 };
      });
      const result = arrangeAroundFrame(frameId, boxes, linkList);
      return items.flatMap(i => {
        const to = result.get(i.id);
        return to ? [{ id: i.id, appearing: i.appearing, from: i.position, to }] : [];
      });
    },
    [],
  );
  // The diagram menu's Arrange around frame: on request, undoable as one step.
  const arrangeCurrentDiagram = useCallback(() => {
    if (!frameWaypoint) return;
    const moves = arrangeBoxes(
      currentDiagramId,
      frameWaypoint.id,
      diagramWaypoints.map(w => ({ id: w.id, position: w.position, appearing: appearingIds.has(w.id) })),
      edges,
    );
    if (moves.length === 0) return;
    applyMoves(currentDiagramId, moves, 'to');
    pushUndo({ kind: 'moves', key: Date.now(), diagramId: currentDiagramId, moves });
  }, [frameWaypoint, currentDiagramId, diagramWaypoints, appearingIds, edges, arrangeBoxes, applyMoves, pushUndo]);

  // Make a diagram from a selection (Dec 11, diagrams-menu Part B): the
  // selection bar's button. Refused first if a selected waypoint is a stop of
  // a tour on this diagram (the tour couldn't draw it). Then in order: the
  // diagram; the door, on the diagram shown at the selection's centre (`at`,
  // from the graph); each selected waypoint moved into the child (PUT with
  // diagramId; positions unchanged, so their layout is kept); then the
  // descent through the door, with nothing open. The waypoints leave the
  // parent in local state as the door arrives, so the make-room for the door
  // (createWaypoint asks for it) never pushes them. Links are untouched: one
  // to a waypoint left behind is a boundary chip on each side. If the door
  // can't be saved the diagram is deleted again; if a move fails the moved
  // ones stay in the child and the banner names the rest. Not undoable.
  const makeDiagramFromSelection = useCallback(
    async (ids: string[], name: string, type: WaypointType, at: { x: number; y: number }) => {
      const idSet = new Set(ids);
      // A waypoint that only appears here lives elsewhere: moving it would
      // take it from its home (Dec 11, waypoint-on-several-diagrams).
      const visitor = ids.find(id => appearingIds.has(id));
      if (visitor) {
        const w = waypoints.find(x => x.id === visitor);
        const home = w ? diagramNameOf(diagramOf(w)) ?? diagramOf(w) : '';
        setErrorMessage(`${w?.label ?? visitor} lives on ${home}. Remove it from this diagram first.`);
        clearErrorAfterDelay();
        return;
      }
      for (const t of tours.filter(t => diagramOf(t) === currentDiagramId)) {
        const i = t.stops.findIndex(s => idSet.has(s.waypointId));
        if (i >= 0) {
          const label = waypoints.find(w => w.id === t.stops[i].waypointId)?.label ?? t.stops[i].waypointId;
          setErrorMessage(`${label} is stop ${i + 1} of “${t.name}”. Remove it from the tour first.`);
          clearErrorAfterDelay();
          return;
        }
      }
      const fromDiagramId = currentDiagramId;
      const diagram = await createDiagram(name);
      if (!diagram) {
        setErrorMessage(`The diagram "${name}" couldn't be created.`);
        clearErrorAfterDelay();
        return;
      }
      const moveLocally = (which: Set<string>, to: string) =>
        setWaypoints(prev => prev.map(w => (which.has(w.id) ? { ...w, diagramId: to } : w)));
      moveLocally(idSet, diagram.id);
      const doorId = await createWaypoint(
        { label: name, type, description: '', diagramId: fromDiagramId, opensDiagramId: diagram.id },
        at,
      );
      if (!doorId) {
        moveLocally(idSet, fromDiagramId);
        setDiagrams(prev => prev.filter(d => d.id !== diagram.id));
        try {
          await apiFetch(`/api/diagrams/${diagram.id}`, { method: 'DELETE' });
        } catch {
          // The server kept an empty diagram; the banner below already says the door failed.
        }
        setErrorMessage(`The door to "${name}" couldn't be saved, so the diagram wasn't made.`);
        clearErrorAfterDelay();
        return;
      }
      const results = await Promise.allSettled(
        ids.map(id =>
          apiFetch(`/api/waypoints/${id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify({ diagramId: diagram.id }),
          }),
        ),
      );
      const unmoved = ids.filter((_, i) => results[i].status === 'rejected');
      if (unmoved.length > 0) {
        moveLocally(new Set(unmoved), fromDiagramId);
        const labels = unmoved.map(id => waypoints.find(w => w.id === id)?.label ?? id);
        setErrorMessage(`Made "${name}", but these stayed where they were: ${labels.join(', ')}.`);
        clearErrorAfterDelay();
      }
      // A just-made diagram is laid out around its frame (the one automatic
      // arrangement), if any box links to the door. Sizes are read from the
      // parent's drawn nodes, before the descent unmounts them. Not an undo step.
      const arranged = arrangeBoxes(
        diagram.id,
        doorId,
        ids.filter(id => !unmoved.includes(id)).flatMap(id => {
          const w = waypoints.find(x => x.id === id);
          return w ? [{ id, position: w.position, appearing: false }] : [];
        }),
        edges,
      );
      if (arranged.length > 0) applyMoves(diagram.id, arranged, 'to');
      descendThroughRef.current(doorId);
    },
    [tours, currentDiagramId, waypoints, edges, appearingIds, diagramNameOf, createDiagram, createWaypoint, arrangeBoxes, applyMoves, clearErrorAfterDelay],
  );

  // T019
  const updateWaypoint = useCallback(
    (id: string, data: Partial<Omit<Waypoint, 'id'>>) => {
      const original = waypoints.find(w => w.id === id);
      if (!original) return;
      setWaypoints(prev => prev.map(w => (w.id === id ? { ...w, ...data } : w)));
      void (async () => {
        try {
          await apiFetch(`/api/waypoints/${id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(data),
          });
        } catch {
          setWaypoints(prev => prev.map(w => (w.id === id ? original : w)));
          setErrorMessage('Failed to update waypoint.');
          clearErrorAfterDelay();
        }
      })();
    },
    [waypoints, clearErrorAfterDelay],
  );

  // The card's Opens a diagram line (minimal map): the same path the form
  // save takes. A new diagram is created first, then the waypoint saved with
  // its door; if the diagram can't be created the door stays as it was and
  // the red banner says so. None clears the door and keeps the diagram.
  const setOpensDiagram = useCallback(
    (id: string, choice: string | null | { newName: string }) => {
      const w = waypoints.find(x => x.id === id);
      if (!w) return;
      if (choice === null || typeof choice === 'string') {
        updateWaypoint(id, { opensDiagramId: choice });
        return;
      }
      void (async () => {
        const diagram = await createDiagram(choice.newName);
        if (diagram) {
          updateWaypoint(id, { opensDiagramId: diagram.id });
          return;
        }
        setErrorMessage(`The diagram "${choice.newName}" couldn't be created.`);
        clearErrorAfterDelay();
      })();
    },
    [waypoints, updateWaypoint, createDiagram, clearErrorAfterDelay],
  );

  // T021 — cascade: waypoint + its edges + tour membership
  const deleteWaypoint = useCallback(
    (id: string) => {
      const waypointSnapshot = waypoints;
      const edgeSnapshot = edges;
      const tourSnapshot = tours;
      const removedEdges = edges.filter(e => e.source === id || e.target === id);
      const modifiedTours = tours
        .filter(t => t.stops.some(s => s.waypointId === id))
        .map(t => ({ ...t, stops: t.stops.filter(s => s.waypointId !== id) }));
      const deleted = waypoints.find(w => w.id === id);
      // The server deletes its appearances with it; so does the client.
      const appearanceSnapshot = appearances;
      const removedAppearances = appearances.filter(a => a.waypointId === id);
      const undoKey = ++undoKeyRef.current;

      setWaypoints(prev => prev.filter(w => w.id !== id));
      if (removedAppearances.length > 0) setAppearances(prev => prev.filter(a => a.waypointId !== id));
      setEdges(prev => prev.filter(e => e.source !== id && e.target !== id));
      setTours(prev =>
        prev.map(t =>
          t.stops.some(s => s.waypointId === id)
            ? { ...t, stops: t.stops.filter(s => s.waypointId !== id) }
            : t,
        ),
      );
      setSelectedWaypointId(prev => (prev === id ? null : prev));
      // Deleting what the dialog showed closes the dialog.
      if (selectedWaypointId === id) setDialogOpen(false);
      setLastReadStopId(prev => (prev === id ? null : prev));

      const saved = (async () => {
        try {
          await apiFetch(`/api/waypoints/${id}`, { method: 'DELETE' });
          await Promise.all(removedEdges.map(e => apiFetch(`/api/edges/${e.id}`, { method: 'DELETE' })));
          await Promise.all(
            modifiedTours.map(t =>
              apiFetch(`/api/tours/${t.id}`, {
                method: 'PUT',
                headers: JSON_HEADERS,
                body: JSON.stringify({ stops: t.stops }),
              }),
            ),
          );
          return true;
        } catch {
          setWaypoints(waypointSnapshot);
          setEdges(edgeSnapshot);
          setTours(tourSnapshot);
          setAppearances(appearanceSnapshot);
          dropUndo(undoKey);
          setErrorMessage('Failed to delete waypoint.');
          clearErrorAfterDelay();
          return false;
        }
      })();

      if (deleted) {
        pushUndo({
          kind: 'waypoint',
          key: undoKey,
          waypoint: deleted,
          edges: removedEdges,
          stops: stopsOf(tours, new Set([id])),
          appearances: removedAppearances,
          saved,
        });
      }
    },
    [waypoints, edges, tours, appearances, selectedWaypointId, clearErrorAfterDelay, pushUndo, dropUndo],
  );

  // Batch delete (the selection bar): the selected waypoints, every link
  // touching them and their stops in every tour, as one action with one undo
  // entry. Tours themselves stay, even if left with no stops. If the stop the
  // tour is on (the one last opened) is among them, the tour ends.
  const stepStopWaypointId = activeTour?.stops[activeTourStep]?.waypointId ?? null;
  const deleteWaypoints = useCallback(
    (allIds: string[]) => {
      // Waypoints that only appear on the diagram shown leave it (their
      // appearance is removed); the rest are deleted (Dec 11).
      const diagramId = currentDiagramId;
      const leaving = allIds.filter(id => appearingIds.has(id));
      const removedAppearances = appearances.filter(a => a.diagramId === diagramId && leaving.includes(a.waypointId));
      const idSet = new Set(allIds.filter(id => !appearingIds.has(id)));
      const deleted = waypoints.filter(w => idSet.has(w.id));
      if (deleted.length === 0 && removedAppearances.length === 0) return;
      const appearanceSnapshot = appearances;
      const deletedAppearances = appearances.filter(a => idSet.has(a.waypointId));
      const waypointSnapshot = waypoints;
      const edgeSnapshot = edges;
      const tourSnapshot = tours;
      const removedEdges = edges.filter(e => idSet.has(e.source) || idSet.has(e.target));
      const modifiedTours = tours
        .filter(t => t.stops.some(s => idSet.has(s.waypointId)))
        .map(t => ({ ...t, stops: t.stops.filter(s => !idSet.has(s.waypointId)) }));
      const stops = stopsOf(tours, idSet);
      const undoKey = ++undoKeyRef.current;

      setWaypoints(prev => prev.filter(w => !idSet.has(w.id)));
      setAppearances(prev =>
        prev.filter(a => !idSet.has(a.waypointId) && !removedAppearances.some(r => sameAppearance(r, a))),
      );
      setEdges(prev => prev.filter(e => !idSet.has(e.source) && !idSet.has(e.target)));
      setTours(prev =>
        prev.map(t =>
          t.stops.some(s => idSet.has(s.waypointId))
            ? { ...t, stops: t.stops.filter(s => !idSet.has(s.waypointId)) }
            : t,
        ),
      );
      const gone = (id: string) => idSet.has(id) || leaving.includes(id);
      setSelectedWaypointId(prev => (prev && gone(prev) ? null : prev));
      if (selectedWaypointId && gone(selectedWaypointId)) setDialogOpen(false);
      setLastReadStopId(prev => (prev && idSet.has(prev) ? null : prev));
      if (stepStopWaypointId && idSet.has(stepStopWaypointId)) setActiveTourId(null);

      const saved = (async () => {
        try {
          await Promise.all(deleted.map(w => apiFetch(`/api/waypoints/${w.id}`, { method: 'DELETE' })));
          await Promise.all(removedAppearances.map(a => apiFetch(appearancePath(a), { method: 'DELETE' })));
          await Promise.all(removedEdges.map(e => apiFetch(`/api/edges/${e.id}`, { method: 'DELETE' })));
          await Promise.all(
            modifiedTours.map(t =>
              apiFetch(`/api/tours/${t.id}`, {
                method: 'PUT',
                headers: JSON_HEADERS,
                body: JSON.stringify({ stops: t.stops }),
              }),
            ),
          );
          return true;
        } catch {
          setWaypoints(waypointSnapshot);
          setEdges(edgeSnapshot);
          setTours(tourSnapshot);
          setAppearances(appearanceSnapshot);
          dropUndo(undoKey);
          setErrorMessage('Failed to delete waypoints.');
          clearErrorAfterDelay();
          return false;
        }
      })();

      pushUndo({
        kind: 'waypoints',
        key: undoKey,
        waypoints: deleted,
        edges: removedEdges,
        stops,
        appearances: deletedAppearances,
        removedAppearances,
        saved,
      });
    },
    [waypoints, edges, tours, appearances, appearingIds, currentDiagramId, stepStopWaypointId, selectedWaypointId, clearErrorAfterDelay, pushUndo, dropUndo],
  );

  // Why a link can't have these ends: a self-loop, or a second link between
  // the same two waypoints the same way round (ignoring the link itself,
  // when one is being reattached). Null when it can.
  const linkProblem = useCallback(
    (ends: LinkEnds, exceptId?: string): string | null => {
      if (ends.source === ends.target) return "A link can't join a waypoint to itself.";
      const labelOf = (wid: string) => waypoints.find(w => w.id === wid)?.label ?? wid;
      if (edges.some(e => e.id !== exceptId && e.source === ends.source && e.target === ends.target)) {
        return `There's already a link from ${labelOf(ends.source)} to ${labelOf(ends.target)}.`;
      }
      return null;
    },
    [edges, waypoints],
  );

  // T022
  const addEdge = useCallback(
    (connection: LinkEnds & { label?: string }) => {
      const problem = linkProblem(connection);
      if (problem) {
        setErrorMessage(problem);
        clearErrorAfterDelay();
        return;
      }
      const id = newId('e');
      const newEdge: WaypointEdge = { id, ...connection };
      setEdges(prev => [...prev, newEdge]);
      void (async () => {
        try {
          await apiFetch('/api/edges', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(newEdge),
          });
        } catch {
          setEdges(prev => prev.filter(e => e.id !== id));
          setErrorMessage('Failed to save connection.');
          clearErrorAfterDelay();
        }
      })();
    },
    [clearErrorAfterDelay, linkProblem],
  );

  // Changes to a link (its label, its ends after Reverse or a reconnect):
  // optimistic, rolled back on failure. Not undoable, like edits and moves.
  // A field set to null is cleared (Unpin sends the attachment points and
  // their diagram as null).
  const updateEdge = useCallback(
    (id: string, data: EdgeChange) => {
      const original = edges.find(e => e.id === id);
      if (!original) return;
      const apply = (e: WaypointEdge): WaypointEdge => {
        const next: Record<string, unknown> = { ...e };
        for (const [k, v] of Object.entries(data)) {
          if (v === null) delete next[k];
          else if (v !== undefined) next[k] = v;
        }
        return next as unknown as WaypointEdge;
      };
      setEdges(prev => prev.map(e => (e.id === id ? apply(e) : e)));
      void (async () => {
        try {
          await apiFetch(`/api/edges/${id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(data),
          });
        } catch {
          setEdges(prev => prev.map(e => (e.id === id ? original : e)));
          setErrorMessage('Failed to update link.');
          clearErrorAfterDelay();
        }
      })();
    },
    [edges, clearErrorAfterDelay],
  );

  // An end dragged to another attachment point (WaypointGraph's onReconnect).
  // The change carries only what moved (Dec 11), so the ends are checked as
  // they would be: the change merged over the link as it is. Refused with a
  // message, and the link snaps back, if that would make a self-loop or a
  // duplicate. Not undoable: drag the end back.
  const reconnectEdgeEnds = useCallback(
    (id: string, change: LinkEndsChange) => {
      const edge = edges.find(e => e.id === id);
      if (!edge) return;
      const problem = linkProblem({ source: change.source ?? edge.source, target: change.target ?? edge.target }, id);
      if (problem) {
        setErrorMessage(problem);
        clearErrorAfterDelay();
        return;
      }
      updateEdge(id, change);
    },
    [edges, linkProblem, updateEdge, clearErrorAfterDelay],
  );

  // Reverse (the link panel): the two ends swap. A link pinned on some
  // diagram keeps its pin, each end keeping its attachment point; an
  // unpinned one keeps facing, so only its ends are sent.
  const reverseEdge = useCallback(
    (id: string) => {
      const edge = edges.find(e => e.id === id);
      if (!edge) return;
      const problem = linkProblem({ source: edge.target, target: edge.source }, id);
      if (problem) {
        setErrorMessage(problem);
        clearErrorAfterDelay();
        return;
      }
      updateEdge(id, {
        source: edge.target,
        target: edge.source,
        ...(edge.handlesDiagramId && {
          sourceHandle: edge.targetHandle ?? 'left',
          targetHandle: edge.sourceHandle ?? 'right',
        }),
      });
    },
    [edges, updateEdge, linkProblem, clearErrorAfterDelay],
  );

  // Unpin (the link panel, Dec 11, link-sides-per-diagram): the link goes back
  // to attaching at the facing sides on every diagram.
  const unpinEdge = useCallback(
    (id: string) => updateEdge(id, { sourceHandle: null, targetHandle: null, handlesDiagramId: null }),
    [updateEdge],
  );

  // T023
  const deleteEdge = useCallback(
    (id: string) => {
      const snapshot = edges.find(e => e.id === id);
      const undoKey = ++undoKeyRef.current;
      setEdges(prev => prev.filter(e => e.id !== id));
      setSelectedEdgeId(prev => (prev === id ? null : prev));
      const saved = (async () => {
        try {
          await apiFetch(`/api/edges/${id}`, { method: 'DELETE' });
          return true;
        } catch {
          if (snapshot) setEdges(prev => [...prev, snapshot]);
          dropUndo(undoKey);
          setErrorMessage('Failed to delete connection.');
          clearErrorAfterDelay();
          return false;
        }
      })();
      if (snapshot) {
        const labelOf = (wid: string) => waypoints.find(w => w.id === wid)?.label ?? wid;
        pushUndo({
          kind: 'edge',
          key: undoKey,
          edge: snapshot,
          from: labelOf(snapshot.source),
          to: labelOf(snapshot.target),
          saved,
        });
      }
    },
    [edges, waypoints, clearErrorAfterDelay, pushUndo, dropUndo],
  );

  // Put back what a waypoint delete removed: the waypoint (same id), its
  // links, and its stop in each tour, at its old position in the tour's
  // current stop list, so stops added or moved since are kept. Restores
  // what it can and says what it couldn't (e.g. a tour deleted meanwhile).
  const restoreWaypoint = useCallback(
    (entry: Extract<UndoEntry, { kind: 'waypoint' }>) => {
      const { waypoint } = entry;
      if (waypoints.some(w => w.id === waypoint.id)) return;
      const problems: string[] = [];

      const linksBack = entry.edges.filter(e => {
        const other = e.source === waypoint.id ? e.target : e.source;
        return other === waypoint.id || waypoints.some(w => w.id === other);
      });
      const linksGone = entry.edges.length - linksBack.length;
      if (linksGone > 0) problems.push(`${linksGone} link${linksGone === 1 ? '' : 's'} to waypoints that are gone`);

      const tourStops = entry.stops.flatMap(({ tourId, tourName, index, stop }) => {
        const tour = tours.find(t => t.id === tourId);
        if (!tour) {
          problems.push(`its stop in "${tourName}" (that tour is gone)`);
          return [];
        }
        if (tour.stops.some(s => s.waypointId === waypoint.id)) return [];
        const stops = [...tour.stops];
        stops.splice(Math.min(index, stops.length), 0, stop);
        return [{ tourId, tourName, stops }];
      });

      const removeStopFrom = (tourIds: string[]) =>
        setTours(prev =>
          prev.map(t =>
            tourIds.includes(t.id) ? { ...t, stops: t.stops.filter(s => s.waypointId !== waypoint.id) } : t,
          ),
        );

      // Its appearances, on diagrams that still exist.
      const appearancesBack = entry.appearances.filter(a => diagrams.some(d => d.id === a.diagramId));
      if (appearancesBack.length < entry.appearances.length) problems.push('its place on a diagram that is gone');

      markWaypointsSeen([waypoint.id]); // not new to you: you made it, or saw it before
      markStopsSeen(tourStops.map(ts => stopKey(ts.tourId, waypoint.id)));
      setWaypoints(prev => [...prev, waypoint]);
      setAppearances(prev => [...prev.filter(a => !appearancesBack.some(b => sameAppearance(a, b))), ...appearancesBack]);
      setEdges(prev => [...prev, ...linksBack]);
      setTours(prev =>
        prev.map(t => {
          const back = tourStops.find(ts => ts.tourId === t.id);
          return back ? { ...t, stops: back.stops } : t;
        }),
      );

      void (async () => {
        // A failed delete was rolled back already and left nothing to undo.
        if (!(await entry.saved)) return;
        try {
          await apiFetch('/api/waypoints', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(waypoint),
          });
        } catch {
          setWaypoints(prev => prev.filter(w => w.id !== waypoint.id));
          setAppearances(prev => prev.filter(a => a.waypointId !== waypoint.id));
          setEdges(prev => prev.filter(e => !linksBack.some(l => l.id === e.id)));
          removeStopFrom(tourStops.map(ts => ts.tourId));
          setErrorMessage(`Couldn't undo: ${waypoint.label} wasn't restored.`);
          clearErrorAfterDelay();
          return;
        }

        // Appearances before links: a link may need its end on the diagram.
        const appearanceResults = await Promise.allSettled(
          appearancesBack.map(a => apiFetch('/api/appearances', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(a) })),
        );
        const appearancesFailed = appearancesBack.filter((_, i) => appearanceResults[i].status === 'rejected');
        if (appearancesFailed.length > 0) {
          setAppearances(prev => prev.filter(a => !appearancesFailed.some(f => sameAppearance(a, f))));
          problems.push(`${appearancesFailed.length} of its places on other diagrams`);
        }

        const linkResults = await Promise.allSettled(
          linksBack.map(e =>
            apiFetch('/api/edges', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(e) }),
          ),
        );
        const linksFailed = linksBack.filter((_, i) => linkResults[i].status === 'rejected');
        if (linksFailed.length > 0) {
          setEdges(prev => prev.filter(e => !linksFailed.some(l => l.id === e.id)));
          problems.push(`${linksFailed.length} link${linksFailed.length === 1 ? '' : 's'}`);
        }

        const stopResults = await Promise.allSettled(
          tourStops.map(ts =>
            apiFetch(`/api/tours/${ts.tourId}`, {
              method: 'PUT',
              headers: JSON_HEADERS,
              body: JSON.stringify({ stops: ts.stops }),
            }),
          ),
        );
        const stopsFailed = tourStops.filter((_, i) => stopResults[i].status === 'rejected');
        if (stopsFailed.length > 0) {
          removeStopFrom(stopsFailed.map(ts => ts.tourId));
          problems.push(...stopsFailed.map(ts => `its stop in "${ts.tourName}"`));
        }

        if (problems.length > 0) {
          setErrorMessage(`Restored ${waypoint.label}, but not ${problems.join(', ')}.`);
          clearErrorAfterDelay();
        }
      })();
    },
    [waypoints, tours, diagrams, markWaypointsSeen, markStopsSeen, clearErrorAfterDelay],
  );

  const restoreEdge = useCallback(
    (entry: Extract<UndoEntry, { kind: 'edge' }>) => {
      const { edge } = entry;
      if (edges.some(e => e.id === edge.id)) return;
      if (!waypoints.some(w => w.id === edge.source) || !waypoints.some(w => w.id === edge.target)) {
        setErrorMessage(`Couldn't undo: the link ${entry.from} → ${entry.to} joins a waypoint that is gone.`);
        clearErrorAfterDelay();
        return;
      }
      setEdges(prev => [...prev, edge]);
      void (async () => {
        if (!(await entry.saved)) return;
        try {
          await apiFetch('/api/edges', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(edge) });
        } catch {
          setEdges(prev => prev.filter(e => e.id !== edge.id));
          setErrorMessage(`Couldn't undo: the link ${entry.from} → ${entry.to} wasn't restored.`);
          clearErrorAfterDelay();
        }
      })();
    },
    [edges, waypoints, clearErrorAfterDelay],
  );

  // Put back what a batch delete removed: the waypoints first (same ids),
  // then the links (one between two deleted waypoints needs both back), then
  // each tour's stops at their old indexes, ascending. Restores what it can
  // and says what it couldn't.
  const restoreWaypoints = useCallback(
    (entry: Extract<UndoEntry, { kind: 'waypoints' }>) => {
      const back = entry.waypoints.filter(w => !waypoints.some(x => x.id === w.id));
      // Appearances: those the batch removed from the diagram (their waypoint
      // still exists), and those of the deleted waypoints; diagrams still there.
      const appearancesBack = [
        ...entry.removedAppearances.filter(a => waypoints.some(w => w.id === a.waypointId)),
        ...entry.appearances.filter(a => back.some(w => w.id === a.waypointId)),
      ].filter(a => diagrams.some(d => d.id === a.diagramId) && !appearances.some(x => sameAppearance(x, a)));
      if (back.length === 0 && appearancesBack.length === 0) return;
      const backIds = new Set(back.map(w => w.id));
      const present = new Set([...waypoints.map(w => w.id), ...backIds]);
      const problems: string[] = [];

      const linksBack = entry.edges.filter(
        e => present.has(e.source) && present.has(e.target) && !edges.some(x => x.id === e.id),
      );
      const linksGone = entry.edges.length - linksBack.length;
      if (linksGone > 0) problems.push(`${linksGone} link${linksGone === 1 ? '' : 's'}`);

      // Each tour's new stop list, with every restored stop spliced in at its
      // old index, lowest first.
      const tourStops = Object.values(
        entry.stops.reduce<Record<string, StopEntry[]>>((acc, s) => {
          (acc[s.tourId] ??= []).push(s);
          return acc;
        }, {}),
      ).flatMap(group => {
        const { tourId, tourName } = group[0];
        const tour = tours.find(t => t.id === tourId);
        if (!tour) {
          problems.push(`stops in "${tourName}" (that tour is gone)`);
          return [];
        }
        const stops = [...tour.stops];
        for (const { index, stop } of [...group].sort((a, b) => a.index - b.index)) {
          if (!backIds.has(stop.waypointId) || stops.some(s => s.waypointId === stop.waypointId)) continue;
          stops.splice(Math.min(index, stops.length), 0, stop);
        }
        return stops.length === tour.stops.length ? [] : [{ tourId, tourName, stops }];
      });

      const removeStopsFrom = (tourIds: string[]) =>
        setTours(prev =>
          prev.map(t =>
            tourIds.includes(t.id) ? { ...t, stops: t.stops.filter(s => !backIds.has(s.waypointId)) } : t,
          ),
        );

      markWaypointsSeen([...backIds]);
      markStopsSeen(tourStops.flatMap(ts => ts.stops.filter(s => backIds.has(s.waypointId)).map(s => stopKey(ts.tourId, s.waypointId))));
      setWaypoints(prev => [...prev, ...back]);
      setAppearances(prev => [...prev, ...appearancesBack]);
      setEdges(prev => [...prev, ...linksBack]);
      setTours(prev =>
        prev.map(t => {
          const ts = tourStops.find(x => x.tourId === t.id);
          return ts ? { ...t, stops: ts.stops } : t;
        }),
      );

      void (async () => {
        if (!(await entry.saved)) return;
        const results = await Promise.allSettled(
          back.map(w => apiFetch('/api/waypoints', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(w) })),
        );
        const failed = new Set(back.filter((_, i) => results[i].status === 'rejected').map(w => w.id));
        if (failed.size > 0) {
          setWaypoints(prev => prev.filter(w => !failed.has(w.id)));
          problems.push(`${failed.size} waypoint${failed.size === 1 ? '' : 's'}`);
        }
        const linksOk = linksBack.filter(e => !failed.has(e.source) && !failed.has(e.target));
        setEdges(prev => prev.filter(e => !linksBack.includes(e) || linksOk.includes(e)));

        // Appearances before links: a link may need its end on the diagram.
        const appearancesOk = appearancesBack.filter(a => !failed.has(a.waypointId));
        const appearanceResults = await Promise.allSettled(
          appearancesOk.map(a => apiFetch('/api/appearances', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(a) })),
        );
        const appearancesFailed = appearancesOk.filter((_, i) => appearanceResults[i].status === 'rejected');
        const appearancesDropped = appearancesBack.filter(a => !appearancesOk.includes(a) || appearancesFailed.includes(a));
        if (appearancesDropped.length > 0) {
          setAppearances(prev => prev.filter(a => !appearancesDropped.some(d => sameAppearance(a, d))));
        }
        if (appearancesFailed.length > 0) {
          problems.push(`${appearancesFailed.length} place${appearancesFailed.length === 1 ? '' : 's'} on other diagrams`);
        }

        const linkResults = await Promise.allSettled(
          linksOk.map(e => apiFetch('/api/edges', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(e) })),
        );
        const linksFailed = linksOk.filter((_, i) => linkResults[i].status === 'rejected');
        if (linksFailed.length > 0) {
          setEdges(prev => prev.filter(e => !linksFailed.some(l => l.id === e.id)));
          problems.push(`${linksFailed.length} link${linksFailed.length === 1 ? '' : 's'}`);
        }

        const stopsOk = tourStops.map(ts => ({ ...ts, stops: ts.stops.filter(s => !failed.has(s.waypointId)) }));
        const stopResults = await Promise.allSettled(
          stopsOk.map(ts =>
            apiFetch(`/api/tours/${ts.tourId}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ stops: ts.stops }) }),
          ),
        );
        const stopsFailed = stopsOk.filter((_, i) => stopResults[i].status === 'rejected');
        if (stopsFailed.length > 0) {
          removeStopsFrom(stopsFailed.map(ts => ts.tourId));
          problems.push(...stopsFailed.map(ts => `stops in "${ts.tourName}"`));
        }

        if (problems.length > 0) {
          setErrorMessage(
            back.length > 0
              ? `Restored ${back.length - failed.size} of ${back.length} waypoints, but not ${problems.join(', ')}.`
              : `Couldn't put back ${problems.join(', ')}.`,
          );
          clearErrorAfterDelay();
        }
      })();
    },
    [waypoints, edges, tours, appearances, diagrams, markWaypointsSeen, markStopsSeen, clearErrorAfterDelay],
  );

  // Undo the most recent delete still on the stack (toast button or Ctrl/⌘-Z).
  const undoLast = useCallback(() => {
    const entry = undoStackRef.current.at(-1);
    if (!entry) return;
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    setUndoToast(null);
    if (entry.kind === 'waypoint') restoreWaypoint(entry);
    else if (entry.kind === 'waypoints') restoreWaypoints(entry);
    else if (entry.kind === 'moves') restoreMoves(entry);
    else restoreEdge(entry);
  }, [restoreWaypoint, restoreWaypoints, restoreEdge, restoreMoves]);

  // T024
  const createTour = useCallback(
    (data: Omit<Tour, 'id' | 'diagramId'> & { diagramId?: string }) => {
      const id = newId('t');
      // A new tour belongs to the diagram shown (its stops are picked from it).
      const newTour: Tour = { id, ...data, diagramId: data.diagramId ?? currentDiagramId };
      markStopsSeen(data.stops.map(st => stopKey(id, st.waypointId)));
      setTours(prev => [...prev, newTour]);
      void (async () => {
        try {
          await apiFetch('/api/tours', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(newTour),
          });
        } catch {
          setTours(prev => prev.filter(t => t.id !== id));
          setErrorMessage('Failed to save tour.');
          clearErrorAfterDelay();
        }
      })();
      return id;
    },
    [currentDiagramId, clearErrorAfterDelay, markStopsSeen],
  );

  const deleteTour = useCallback(
    (id: string) => {
      const snapshot = tours;
      setTours(prev => prev.filter(t => t.id !== id));
      if (activeTourId === id) {
        setActiveTourId(null);
        setActiveTourStepRaw(0);
      }
      void (async () => {
        try {
          await apiFetch(`/api/tours/${id}`, { method: 'DELETE' });
        } catch {
          setTours(snapshot);
          setErrorMessage('Failed to delete tour.');
          clearErrorAfterDelay();
        }
      })();
    },
    [tours, activeTourId, clearErrorAfterDelay],
  );

  // T025
  const updateTour = useCallback(
    (id: string, data: Partial<Omit<Tour, 'id'>>) => {
      const original = tours.find(t => t.id === id);
      if (!original) return;
      // Stops you add in the editor are yours, so not "new"; stops that were
      // already there keep their halo until clicked into or narrated.
      if (data.stops) {
        const before = new Set(original.stops.map(st => st.waypointId));
        markStopsSeen(data.stops.filter(st => !before.has(st.waypointId)).map(st => stopKey(id, st.waypointId)));
      }
      setTours(prev => prev.map(t => (t.id === id ? { ...t, ...data } : t)));
      void (async () => {
        try {
          await apiFetch(`/api/tours/${id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(data),
          });
        } catch {
          setTours(prev => prev.map(t => (t.id === id ? original : t)));
          setErrorMessage('Failed to update tour.');
          clearErrorAfterDelay();
        }
      })();
    },
    [tours, clearErrorAfterDelay, markStopsSeen],
  );

  const onToggleMarkdownView = useCallback(() => setMarkdownViewOpen(v => !v), []);

  // Selecting a tour (the selector, the launch, the Intro) fits the whole
  // tour and opens no stop: the Start here arrow on stop 1 is the way in,
  // and any stop can be clicked. "None" ends a tour; Escape never does
  // (since Dec 10 it closes the dialog, or nothing).
  // (selectTourAnywhere, below, goes to the tour's diagram first when the
  // selector or the Tours menu picks a tour of another one.)
  const selectTour = useCallback((id: string | null) => {
    setActiveTourId(id);
    setActiveTourStepRaw(0);
    setSelectedEdgeId(null);
    setSelectedWaypointId(null);
    setDialogOpen(false);
    setLastReadStopId(null);
    setTourVisited(false);
    if (!id) {
      setMarkdownViewOpen(false);
    } else {
      setFilterState(DEFAULT_FILTER_STATE);
      setNewOnly(false);
    }
  }, []);

  // Selecting from the selector or the Tours menu (Dec 11,
  // tours-menu-and-label-size Part A): both list every tour of the site, so a
  // tour of another diagram goes to that diagram first (`?d=` pushed, as the
  // Diagrams menu does), then is selected as any tour is. A diagram change no
  // longer ends a tour (tour-across-diagrams), and the select that follows
  // clears the card and selection the move set, so the tour starts clean.
  const selectTourAnywhere = useCallback(
    (id: string | null) => {
      const tour = id ? tours.find(t => t.id === id) : null;
      if (tour && diagramOf(tour) !== currentDiagramId) goToDiagram(diagramOf(tour));
      selectTour(id);
    },
    [tours, currentDiagramId, goToDiagram, selectTour],
  );

  // New tour from the map's Tours menu (Dec 10, tour-icon): an empty tour of
  // the diagram shown, selected at once, so its stops can be added from the
  // card in the order they are clicked.
  const createTourFromMenu = useCallback(
    (name: string) => {
      const id = createTour({ name, description: '', stops: [] });
      selectTour(id);
    },
    [createTour, selectTour],
  );
  // While the Tours menu is open the card's Escape yields to it.
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  // And while the Diagrams menu is open (Dec 11, diagrams-menu Part A).
  const [diagramMenuOpen, setDiagramMenuOpen] = useState(false);

  // Ctrl/⌘-Z undoes the most recent delete, except while typing or with a
  // form, the tour editor, or a dialog (the waypoint dialog, the Intro) open.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if (form.open || tourEditorOpen || isTyping() || document.querySelector('[role="dialog"]')) return;
      if (undoStackRef.current.length === 0) return;
      e.preventDefault();
      undoLast();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [form.open, tourEditorOpen, undoLast]);

  // The Intro's "Step through a tour" selects a tour, unless one is running,
  // so the Start here arrow is on screen: the site's
  // NEXT_PUBLIC_START_HERE_TOUR if it's on the diagram shown, else that
  // diagram's first tour (a tour belongs to its diagram).
  const showTourForStartHere = useCallback(() => {
    if (activeTourId) return;
    const id = pickStartHereTourId(tours, START_HERE_TOUR, currentDiagramId);
    if (id) selectTour(id);
  }, [activeTourId, tours, currentDiagramId, selectTour]);

  // Open on a tour (Dec 10; NEXT_PUBLIC_OPEN_ON_TOUR): once the data has
  // loaded, select the same tour Start here would on the diagram the page
  // landed on (the root, or the one a ?d= deep link names), so a site lands
  // in a tour rather than on a bare diagram (Jon, Dec 10: "open on the first
  // available tour, no panel open"); like any tour selection, no stop is open
  // and the Start here arrow points at stop 1. Once per page load: a tour
  // switch and the come-back-to-the-tab refresh never re-open it. A diagram
  // with no tours launches as before.
  useEffect(() => {
    if (!OPEN_ON_TOUR || launchedOnTourRef.current || loadState !== 'ready') return;
    launchedOnTourRef.current = true;
    const id = pickStartHereTourId(tours, START_HERE_TOUR, currentDiagramId);
    if (id) selectTour(id);
  }, [loadState, tours, currentDiagramId, selectTour]);

  // Prev / Next in the dialog, and the Start here arrow: open a stop by its
  // index. The dialog stays open; the graph pans only if the stop is off
  // screen. A tour may run across diagrams (Dec 11, tour-across-diagrams):
  // a stop not on the diagram shown is opened on its home diagram, which the
  // app goes to (?d= pushed, so Back returns). On the diagram shown means
  // living or appearing here; the frame box counts only on the tour's own
  // diagram (a tour that opens with the door), so Prev from a stop inside a
  // door onto the door goes back up to where the door lives.
  const openStop = useCallback(
    (index: number) => {
      if (!activeTour) return;
      const stop = activeTour.stops[index];
      if (!stop) return;
      const id = stop.waypointId;
      const waypoint = waypoints.find(w => w.id === id);
      const here =
        diagramWaypoints.some(w => w.id === id) ||
        (id === frameWaypoint?.id && diagramOf(activeTour) === currentDiagramId);
      if (here || !waypoint) {
        guardPanelEdit(() => selectWaypoint(id, true));
        return;
      }
      guardPanelEdit(() => {
        goToDiagram(diagramOf(waypoint), { selectId: id, open: true });
        setActiveTourStepRaw(index);
        setTourVisited(true);
      });
    },
    [activeTour, waypoints, diagramWaypoints, frameWaypoint, currentDiagramId, guardPanelEdit, selectWaypoint, goToDiagram],
  );

  // The dialog's stepping row, when the open waypoint is a stop of the tour.
  const labelOf = (id: string | undefined) => (id ? waypoints.find(w => w.id === id)?.label ?? id : null);
  const dialogStop: DialogStop | null =
    activeTour && openStopIndex >= 0
      ? {
          stepNumber: openStopIndex + 1,
          stepCount: activeTourLength,
          prevLabel: labelOf(activeTour.stops[openStopIndex - 1]?.waypointId),
          nextLabel: labelOf(activeTour.stops[openStopIndex + 1]?.waypointId),
          onPrev: () => openStop(openStopIndex - 1),
          onNext: () => openStop(openStopIndex + 1),
        }
      : null;
  // Stop 1 glows as the way in until a stop is opened in this visit to the tour (Dec 10).
  const highlightStartStop = !!activeTour && activeTourLength > 0 && !tourVisited;

  // Stops are defined from the card (Dec 10, tour-icon): during a tour, a
  // waypoint of this diagram that is not a stop offers Add to tour, a stop
  // offers Remove from tour, whichever diagram the tour belongs to (Dec 11,
  // tour-across-diagrams). The frame box counts as one of this diagram's
  // waypoints (Dec 11, frame-box-as-stop: the door is a member of the diagram
  // it opens). Neither on a link's card. The card renders only.
  const isFrameSelected = !!selectedWaypoint && selectedWaypoint.id === frameWaypoint?.id;
  const tourMembership: 'add' | 'remove' | null =
    activeTour &&
    selectedWaypoint &&
    !selectedEdge &&
    (isFrameSelected || diagramOf(selectedWaypoint) === currentDiagramId || appearingIds.has(selectedWaypoint.id))
      ? selectedStopIndex >= 0
        ? 'remove'
        : 'add'
      : null;
  // Appends the open waypoint as the last stop; the frame box goes first
  // instead (Dec 11) when the tour is this diagram's own: the door is the
  // establishing shot, and a minimal map has no reordering. In a tour from
  // another diagram the frame box is appended like any waypoint. A PUT replaces the whole stop list, so every other
  // stop goes back with its narrative unchanged. The card then reads Stop N
  // of M for it (it is the open stop), so the first stop's glow goes as if
  // it had been clicked.
  const addToTour = useCallback(() => {
    if (!activeTour || !selectedWaypoint) return;
    const stop = { waypointId: selectedWaypoint.id };
    if (isFrameSelected && diagramOf(activeTour) === currentDiagramId) {
      updateTour(activeTour.id, { stops: [stop, ...activeTour.stops] });
      setActiveTourStepRaw(0);
    } else {
      updateTour(activeTour.id, { stops: [...activeTour.stops, stop] });
      setActiveTourStepRaw(activeTour.stops.length);
    }
    setTourVisited(true);
  }, [activeTour, selectedWaypoint, isFrameSelected, currentDiagramId, updateTour]);
  // Drops the open stop; asks first only if it has a narrative. The tour
  // stays active and the card stays open on the waypoint, now not a stop
  // (as a single delete of the current stop just moves the tour on).
  const [removeStopQuestion, setRemoveStopQuestion] = useState<(() => void) | null>(null);
  const removeFromTour = useCallback(() => {
    if (!activeTour || !selectedWaypoint) return;
    const stop = activeTour.stops.find(s => s.waypointId === selectedWaypoint.id);
    if (!stop) return;
    const remove = () => {
      updateTour(activeTour.id, { stops: activeTour.stops.filter(s => s.waypointId !== selectedWaypoint.id) });
      setLastReadStopId(prev => (prev === selectedWaypoint.id ? null : prev));
      setActiveTourStepRaw(prev => Math.max(0, Math.min(prev, activeTour.stops.length - 2)));
    };
    if (stop.narrative?.trim()) setRemoveStopQuestion(() => remove);
    else remove();
  }, [activeTour, selectedWaypoint, updateTour]);

  // Make-room and the zoom-to-new run on the diagram shown; what's new on
  // another diagram waits until that one is shown.
  const hereIds = useMemo(() => new Set(diagramWaypoints.map(w => w.id)), [diagramWaypoints]);
  const makeRoomForHere = useMemo(() => makeRoomFor.filter(id => hereIds.has(id)), [makeRoomFor, hereIds]);
  const focusRequestHere = useMemo(() => {
    if (!focusRequest) return null;
    const ids = focusRequest.ids.filter(id => hereIds.has(id));
    return ids.length > 0 ? { ids, key: focusRequest.key } : null;
  }, [focusRequest, hereIds]);

  // T020 — debounced per node ID: onNodesChange fires on every drag frame.
  // A waypoint that only appears on the diagram shown (Dec 11) saves its
  // appearance's position there; its home position is never touched.
  const onNodePositionChange = useCallback(
    (id: string, position: { x: number; y: number }) => {
      const diagramId = currentDiagramIdRef.current;
      const appearing = appearingIdsRef.current.has(id);
      if (appearing) {
        setAppearances(prev => prev.map(a => (a.waypointId === id && a.diagramId === diagramId ? { ...a, position } : a)));
      } else {
        setWaypoints(prev => prev.map(w => (w.id === id ? { ...w, position } : w)));
      }
      const key = appearing ? `${id}@${diagramId}` : id;
      const existing = positionDebounceMap.current.get(key);
      if (existing) clearTimeout(existing);
      positionDebounceMap.current.set(
        key,
        setTimeout(() => {
          positionDebounceMap.current.delete(key);
          apiFetch(appearing ? appearancePath({ waypointId: id, diagramId }) : `/api/waypoints/${id}`, {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify({ position }),
          }).catch(() => {
            setErrorMessage('Failed to save position.');
            clearErrorAfterDelay();
          });
        }, 500),
      );
    },
    [clearErrorAfterDelay],
  );

  // Showing waypoints on another diagram (Dec 11, waypoint-on-several-
  // diagrams): the card's Show on another diagram… and the selection bar's
  // Show on…. Each waypoint not already on the target (home, an appearance
  // there, or the door that opens it) gets an appearance; together they keep
  // their layout here, moved so the group's top-left sits right of the
  // target's content. The diagram shown stays. Optimistic, rolled back per
  // waypoint on failure.
  const onDiagram = useCallback(
    (w: Waypoint, diagramId: string) =>
      diagramOf(w) === diagramId ||
      w.opensDiagramId === diagramId ||
      appearances.some(a => a.waypointId === w.id && a.diagramId === diagramId),
    [appearances],
  );
  const showOnDiagram = useCallback(
    (ids: string[], diagramId: string) => {
      if (!diagrams.some(d => d.id === diagramId)) return;
      const chosen = ids
        .map(id => diagramWaypoints.find(w => w.id === id) ?? waypoints.find(w => w.id === id))
        .filter((w): w is Waypoint => !!w && !onDiagram(w, diagramId));
      if (chosen.length === 0) return;
      const content = [
        ...waypoints.filter(w => diagramOf(w) === diagramId).map(w => w.position),
        ...appearances.filter(a => a.diagramId === diagramId).map(a => a.position),
      ];
      const spot = spotRightOf(content);
      const minX = Math.min(...chosen.map(w => w.position.x));
      const minY = Math.min(...chosen.map(w => w.position.y));
      const added: Appearance[] = chosen.map(w => ({
        waypointId: w.id,
        diagramId,
        position: { x: Math.round(spot.x + w.position.x - minX), y: Math.round(spot.y + w.position.y - minY) },
      }));
      setAppearances(prev => [...prev, ...added]);
      void (async () => {
        const results = await Promise.allSettled(
          added.map(a => apiFetch('/api/appearances', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(a) })),
        );
        const failed = added.filter((_, i) => results[i].status === 'rejected');
        if (failed.length > 0) {
          setAppearances(prev => prev.filter(a => !failed.some(f => sameAppearance(a, f))));
          const name = diagramNameOf(diagramId) ?? diagramId;
          const labels = failed.map(f => waypoints.find(w => w.id === f.waypointId)?.label ?? f.waypointId);
          setErrorMessage(`Couldn't show ${labels.join(', ')} on ${name}.`);
          clearErrorAfterDelay();
        }
      })();
    },
    [diagrams, diagramWaypoints, waypoints, appearances, onDiagram, diagramNameOf, clearErrorAfterDelay],
  );
  // Remove from this diagram (the card, on a waypoint that only appears
  // here): drops the appearance, never the waypoint, and closes the card.
  const removeAppearance = useCallback(
    (waypointId: string) => {
      const diagramId = currentDiagramId;
      const original = appearances.find(a => a.waypointId === waypointId && a.diagramId === diagramId);
      if (!original) return;
      setAppearances(prev => prev.filter(a => !sameAppearance(a, original)));
      setDialogOpen(false);
      setSelectedWaypointId(prev => (prev === waypointId ? null : prev));
      setLastReadStopId(prev => (prev === waypointId ? null : prev));
      void (async () => {
        try {
          await apiFetch(appearancePath(original), { method: 'DELETE' });
        } catch {
          setAppearances(prev => (prev.some(a => sameAppearance(a, original)) ? prev : [...prev, original]));
          setErrorMessage('Failed to remove it from this diagram.');
          clearErrorAfterDelay();
        }
      })();
    },
    [currentDiagramId, appearances, clearErrorAfterDelay],
  );
  // The card's Also on row: the other diagrams the open waypoint is on, home
  // first, then its appearances (never the one shown, nor the one it opens);
  // and Show on another diagram…'s choices: the diagrams it is not on, in
  // the Diagrams menu's order.
  const { alsoOn, showOnCandidates } = useMemo(() => {
    if (!selectedWaypoint) return { alsoOn: [], showOnCandidates: [] };
    const w = selectedWaypoint;
    const named = (id: string) => ({ id, name: diagramNameOf(id) ?? id });
    const others = [
      diagramOf(w),
      ...appearances.filter(a => a.waypointId === w.id).map(a => a.diagramId),
    ].filter((id, i, all) => id !== currentDiagramId && id !== w.opensDiagramId && all.indexOf(id) === i);
    const candidates = diagramMenuTree.filter(d => !onDiagram(w, d.id) && d.id !== currentDiagramId);
    return { alsoOn: others.map(named), showOnCandidates: candidates.map(d => named(d.id)) };
  }, [selectedWaypoint, appearances, currentDiagramId, diagramMenuTree, diagramNameOf, onDiagram]);

  // The position is taken when the form opens, so moving the mouse while
  // filling it in doesn't change where the waypoint lands.
  const openCreateForm = useCallback(
    () => setForm({ open: true, mode: 'create', position: placementRef.current?.() ?? null }),
    [],
  );
  const openEditForm = useCallback(
    (waypoint: Waypoint) => setForm({ open: true, mode: 'edit', waypoint }),
    [],
  );
  const closeForm = useCallback(() => setForm({ open: false }), []);

  // Saving the form. With "New diagram…" chosen (doors-and-tours-per-diagram)
  // the diagram is created first, then the waypoint saved as its door; if the
  // diagram can't be created, the waypoint is saved without the new door (an
  // edited waypoint keeps the door it had) and the red banner says so.
  const handleFormSave = useCallback(
    (data: WaypointFormData) => {
      const { newDiagramName, ...fields } = data;
      const opened = form;
      closeForm();
      const save = (values: Omit<WaypointFormData, 'newDiagramName'>) => {
        if (opened.open && opened.mode === 'create') createWaypoint(values, opened.position);
        else if (opened.open && opened.mode === 'edit') updateWaypoint(opened.waypoint.id, values);
      };
      if (!newDiagramName) {
        save(fields);
        return;
      }
      void (async () => {
        const diagram = await createDiagram(newDiagramName);
        if (diagram) {
          save({ ...fields, opensDiagramId: diagram.id });
          return;
        }
        save({ ...fields, opensDiagramId: opened.open && opened.mode === 'edit' ? opened.waypoint.opensDiagramId ?? null : null });
        setErrorMessage(`Saved "${fields.label}" without its door: the diagram "${newDiagramName}" couldn't be created.`);
        clearErrorAfterDelay();
      })();
    },
    [form, createWaypoint, updateWaypoint, closeForm, createDiagram, clearErrorAfterDelay],
  );

  // The current diagram's menu lives in the breadcrumb, which WaypointGraph
  // draws: find its nav whenever the map area's DOM changes (the graph
  // remounts per diagram, and the row comes and goes), and portal into it.
  const mapAreaRef = useRef<HTMLDivElement>(null);
  const [breadcrumbEl, setBreadcrumbEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const area = mapAreaRef.current;
    if (!area) return;
    const find = () => {
      const el = area.querySelector<HTMLElement>('[data-testid="breadcrumb"]');
      setBreadcrumbEl(prev => (prev === el ? prev : el));
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(area, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [loadState]);

  // T016: Loading and error states
  if (loadState === 'loading') {
    return (
      <div className="flex items-center justify-center h-screen text-gray-500">
        Loading…
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="flex items-center justify-center h-screen text-red-600">
        Could not load data. Please refresh.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* One row of chrome above the map (Dec 9), so the map gets the screen: the
          title and tagline, the site's Project pill and notice, the tour controls, the
          exports and Intro, all as outlined pills in one flow. It
          wraps like words in a sentence (each item on its own, no right-aligned group)
          rather than hiding anything. No transform on this row: the walkthrough is a
          fixed-position element inside it.
          NEXT_PUBLIC_SITE_COLOR and NEXT_PUBLIC_SITE_NOTICE (app/lib/project.ts)
          let a site, e.g. a demo, look different so nobody mistakes which one they're on. */}
      <div
        data-testid="app-header"
        className={`relative flex flex-wrap items-center gap-x-1.5 gap-y-1 px-3 py-1 border-b border-gray-200 shrink-0 ${SITE_COLOR ? '' : 'bg-black'}`}
        style={SITE_COLOR ? { backgroundColor: SITE_COLOR } : undefined}
      >
        <h1 className="text-lg font-bold leading-7 text-white whitespace-nowrap">Cognitive Tours</h1>
        {PRESENTATION && (
          <p data-testid="view-only-note" className="text-sm text-gray-300 whitespace-nowrap">
            View-only presentation
          </p>
        )}
        {/* A minimal map (Dec 10, NEXT_PUBLIC_MINIMAL_MAP): the title is the whole row.
            Nothing below here renders, so the Intro never opens and the tour
            editor's Escape handlers are never installed. */}
        {!MINIMAL_MAP && (<>
        {/* Hidden on a narrow window rather than wrapping onto a line of its own; on a
            wider one it takes only the room the controls leave (flex-basis 0, grown to
            its own width at most), truncating rather than pushing a control to a second line. */}
        <p
          className="hidden xl:block flex-1 min-w-0 max-w-fit truncate text-sm text-gray-300"
          title="Understanding as a Deliverable"
        >
          Understanding as a Deliverable
        </p>
        {PROJECT_NAME && (
          (() => {
            // A label, not a button, so it stays a solid pill (white on the dark row).
            const pillClass =
              'max-w-[24ch] truncate px-2.5 py-0.5 rounded-full bg-white text-black text-sm font-semibold';
            // With a known repo, the label opens it on GitHub.
            return repoUrl ? (
              <a
                data-testid="project-name"
                href={repoUrl}
                target="_blank"
                rel="noreferrer"
                title={`Project: ${PROJECT_NAME} (open repo on GitHub)`}
                className={`${pillClass} hover:bg-gray-200 underline-offset-2 hover:underline`}
              >
                Project: {PROJECT_NAME} ↗
              </a>
            ) : (
              <p data-testid="project-name" title={`Project: ${PROJECT_NAME}`} className={pillClass}>
                Project: {PROJECT_NAME}
              </p>
            );
          })()
        )}
        {SITE_NOTICE && (
          <p
            data-testid="site-notice"
            role="note"
            title={SITE_NOTICE}
            className="max-w-[36ch] truncate text-sm font-semibold text-yellow-200"
          >
            {SITE_NOTICE}
          </p>
        )}
        {/* The tour controls, then (as TourBar's children, after the exports) the Start here
            walkthrough and the plugin's commands with this site filled in. The span is the
            walkthrough's ring target, so it stays a box; it wraps on its own like any pill. */}
        <TourBar
          tours={tours}
          tourGroups={tourGroups}
          activeTourId={activeTourId}
          onSelectTour={id => guardPanelEdit(() => selectTourAnywhere(id))}
          onCreateTour={createTour}
          onUpdateTour={updateTour}
          onDeleteTour={deleteTour}
          // Home waypoints only: Export full map lists what lives here.
          waypoints={homeWaypoints}
          frameWaypoint={frameWaypoint}
          allWaypoints={waypoints}
          diagramName={exportDiagramName}
          isNewStop={isNewStop}
          onStopSeen={(tourId, waypointId) => markStopsSeen([stopKey(tourId, waypointId)])}
          markdownViewOpen={markdownViewOpen}
          onToggleMarkdownView={onToggleMarkdownView}
          onEditorOpenChange={setTourEditorOpen}
          filterState={filterState}
          onFilterChange={(type, visible) => setFilterState(prev => ({ ...prev, [type]: visible }))}
          newOnly={newOnly}
          newCount={newWaypointIds.size}
          onNewOnlyChange={setNewOnly}
        >
          <StartHere
            mapIsEmpty={waypoints.length === 0}
            hasTours={diagramTours.length > 0}
            onShowTour={showTourForStartHere}
          />
        </TourBar>
        </>)}
      </div>
      {/* T017: Error banner for mutation failures */}
      {errorMessage !== null && (
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 px-4 py-2 text-sm">
          {errorMessage}
        </div>
      )}
      {/* The map fills the row (since Dec 10 nothing sits beside it; the
          reading card floats over its bottom-right corner, below). The map
          area isolates its stacking context, so React Flow's own z-indexes
          (node toolbars) stay under the card and the fixed dialogs. */}
      <div className="relative flex flex-1 overflow-hidden">
        <div ref={mapAreaRef} data-start-here="map" className="flex-1 relative overflow-hidden isolate">
          {showingMarkdown ? (
            <TourMarkdownView
              // Titled with the diagram's name off the root, as the export is.
              tour={{ ...activeTour, name: tourTitle(activeTour, exportDiagramName) }}
              waypoints={waypoints}
              activeStepIndex={activeTourStep}
            />
          ) : (
            <WaypointGraph
              // A fresh canvas per diagram: entering one fits it to the window.
              key={currentDiagramId}
              waypoints={diagramWaypoints}
              edges={diagramEdges}
              frameWaypoint={frameWaypoint}
              selectedWaypointId={selectedWaypointId}
              activeTourWaypointIds={activeTour?.stops.map(s => s.waypointId) ?? []}
              onSelectWaypoint={(id, open) =>
                // Empty canvas with the card open: a close, so the stop just
                // read keeps its mark (there is no backdrop to click).
                id === null && dialogOpen
                  ? closeDialog()
                  : id === selectedWaypointId && !selectedEdgeId
                    ? selectWaypoint(id, open)
                    : guardPanelEdit(() => selectWaypoint(id, open))
              }
              onDescendThrough={descendThrough}
              onConnect={addEdge}
              onReconnectEdge={reconnectEdgeEnds}
              onDeleteEdge={deleteEdge}
              selectedEdgeId={selectedEdge?.id ?? null}
              onSelectEdge={id => (id === selectedEdgeId ? selectEdge(id) : guardPanelEdit(() => selectEdge(id)))}
              onDeleteWaypoint={deleteWaypoint}
              onDeleteWaypoints={deleteWaypoints}
              countTourStops={ids => {
                const idSet = new Set(ids);
                const withStops = tours.filter(t => t.stops.some(s => idSet.has(s.waypointId)));
                return {
                  stops: withStops.reduce((n, t) => n + t.stops.filter(s => idSet.has(s.waypointId)).length, 0),
                  tours: withStops.length,
                };
              }}
              onNodePositionChange={onNodePositionChange}
              onAddWaypointClick={openCreateForm}
              filterState={filterState}
              newOnlyIds={newOnly ? newWaypointIds : null}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              tourName={activeTour?.name}
              tourDescription={activeTour?.description}
              diagramPath={diagramPath}
              diagramId={currentDiagramId}
              diagramCount={diagrams.length}
              onGoToDiagram={navigateTo}
              tourStepIndex={tourStepIndex}
              currentStopId={currentStopWaypointId}
              lastReadStopId={lastReadStopId}
              highlightStartStop={highlightStartStop}
              placementRef={placementRef}
              isNewWaypoint={isNewWaypoint}
              makeRoomFor={makeRoomForHere}
              onRoomMade={onRoomMade}
              justCreatedIds={glowingCreated}
              focusRequest={focusRequestHere}
              fitRequest={fitRequest}
              coveredRef={cardRef}
              tours={tours}
              tourGroups={tourGroups}
              activeTourId={activeTourId}
              onSelectTour={id => guardPanelEdit(() => selectTourAnywhere(id))}
              onCreateTour={createTourFromMenu}
              onDeleteTour={deleteTour}
              onRenameTour={
                PRESENTATION
                  ? undefined
                  : name => {
                      if (activeTourId) updateTour(activeTourId, { name });
                    }
              }
              onTourMenuOpenChange={setTourMenuOpen}
              onCreateDiagram={createDiagramWithDoor}
              onMakeDiagram={makeDiagramFromSelection}
              appearingIds={appearingIds}
              onShowOn={showOnDiagram}
              diagramTree={diagramMenuTree}
              onDiagramMenuOpenChange={setDiagramMenuOpen}
            />
          )}
          {/* Rename / Delete for the diagram shown, in the breadcrumb's nav (a portal).
              One instance, never keyed: see DiagramMenu. */}
          {breadcrumbEl && !showingMarkdown && !PRESENTATION && (
            <DiagramMenu
              container={breadcrumbEl}
              name={currentDiagram.name}
              onRename={name => renameDiagram(currentDiagramId, name)}
              onDelete={() => void deleteDiagram(currentDiagramId)}
              onArrange={frameWaypoint ? arrangeCurrentDiagram : undefined}
            />
          )}
          {/* The reading surface: the selected link or waypoint in a card
              docked in this area's bottom-right corner, over the map (which
              never resizes for it). The fixed edit form and the "Save your
              changes?" question open on top of it. */}
          {dialogOpen && !showingMarkdown && (selectedEdge || selectedWaypoint) && (
            <WaypointDialog
              labelledBy={selectedEdge ? undefined : 'waypoint-dialog-title'}
              ariaLabel={selectedEdge ? 'About this link' : undefined}
              stop={selectedEdge ? null : dialogStop}
              onClose={closeDialog}
              escapeBlocked={form.open || tourEditorOpen || leaveAction !== null || tourMenuOpen || diagramMenuOpen}
              cardRef={cardRef}
            >
              {selectedEdge ? (
                <LinkDetail
                  // A fresh view per link, so an in-place edit never carries over.
                  key={selectedEdge.id}
                  edge={selectedEdge}
                  from={waypoints.find(w => w.id === selectedEdge.source)}
                  to={waypoints.find(w => w.id === selectedEdge.target)}
                  onSaveLabel={(id, label) => updateEdge(id, { label })}
                  onReverse={reverseEdge}
                  onDelete={deleteEdge}
                  onSetStyle={updateEdge}
                  pinnedHere={selectedEdge.handlesDiagramId === currentDiagramId}
                  onUnpin={PRESENTATION ? undefined : unpinEdge}
                  editGuardRef={panelEditRef}
                />
              ) : (
                <WaypointDetail
                  // A fresh view per waypoint, so an in-place edit never carries over.
                  key={selectedWaypoint!.id}
                  waypoint={selectedWaypoint!}
                  narrative={currentNarrative}
                  // The view-only presentation build passes no editing
                  // handlers, so the card renders as text.
                  onSaveField={PRESENTATION ? undefined : updateWaypoint}
                  onDescriptionFocus={id => {
                    markWaypointsSeen([id]);
                    clearJustCreated(id);
                  }}
                  editGuardRef={panelEditRef}
                  onEdit={openEditForm}
                  onDelete={deleteWaypoint}
                  tourMembership={tourMembership}
                  onAddToTour={PRESENTATION ? undefined : addToTour}
                  onRemoveFromTour={PRESENTATION ? undefined : removeFromTour}
                  alsoOn={alsoOn}
                  onGoToDiagram={diagramId => navigateTo(diagramId, { selectId: selectedWaypoint!.id })}
                  showOnCandidates={isFrameSelected || PRESENTATION ? [] : showOnCandidates}
                  onShowOn={PRESENTATION ? undefined : diagramId => showOnDiagram([selectedWaypoint!.id], diagramId)}
                  appearsHere={!isFrameSelected && appearingIds.has(selectedWaypoint!.id)}
                  diagramChoices={diagrams.map(d => ({ id: d.id, name: d.name }))}
                  homeDiagramId={diagramOf(selectedWaypoint!)}
                  isFrame={isFrameSelected}
                  onSetOpens={PRESENTATION ? undefined : choice => setOpensDiagram(selectedWaypoint!.id, choice)}
                  onRemoveAppearance={PRESENTATION ? undefined : removeAppearance}
                />
              )}
            </WaypointDialog>
          )}
        </div>
      </div>
      {form.open && (
        <WaypointForm
          mode={form.mode}
          initialValues={form.mode === 'edit' ? form.waypoint : undefined}
          diagrams={diagrams}
          diagramId={form.mode === 'edit' ? diagramOf(form.waypoint) : currentDiagramId}
          onSave={handleFormSave}
          onCancel={closeForm}
          onDescriptionFocus={
            form.mode === 'edit'
              ? () => {
                  markWaypointsSeen([form.waypoint.id]);
                  clearJustCreated(form.waypoint.id);
                }
              : undefined
          }
        />
      )}
      {leaveAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div role="alertdialog" aria-labelledby="leave-edit-question" className="bg-white rounded-xl shadow-xl p-5 flex flex-col gap-4 max-w-sm">
            <p id="leave-edit-question" className="text-sm text-gray-800">Save your changes?</p>
            <div className="flex gap-2 justify-end">
              <button
                autoFocus
                onClick={() => setLeaveAction(null)}
                className="px-4 py-1.5 text-sm border rounded hover:bg-gray-50"
              >
                Keep editing
              </button>
              <button
                onClick={() => { const go = leaveAction; setLeaveAction(null); go(); }}
                className="px-4 py-1.5 text-sm border border-red-300 text-red-600 rounded hover:bg-red-50"
              >
                Discard
              </button>
              <button
                onClick={() => { const go = leaveAction; panelEditRef.current?.save(); setLeaveAction(null); go(); }}
                className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      {removeStopQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div role="alertdialog" aria-labelledby="remove-stop-question" data-testid="remove-stop-question" className="bg-white rounded-xl shadow-xl p-5 flex flex-col gap-4 max-w-sm">
            <p id="remove-stop-question" className="text-sm text-gray-800">Remove this stop and its narrative?</p>
            <div className="flex gap-2 justify-end">
              <button
                autoFocus
                onClick={() => setRemoveStopQuestion(null)}
                className="px-4 py-1.5 text-sm border rounded hover:bg-gray-50"
              >
                Keep
              </button>
              <button
                onClick={() => { const go = removeStopQuestion; setRemoveStopQuestion(null); go(); }}
                className="px-4 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
      {undoToast && (
        <div
          data-testid="undo-toast"
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-4 rounded-lg bg-gray-900 px-4 py-2.5 text-base text-white shadow-lg"
        >
          <span>{undoMessage(undoToast)}</span>
          <button
            onClick={undoLast}
            className="font-semibold text-amber-300 hover:text-amber-200 hover:underline"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
