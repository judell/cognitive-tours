export type WaypointType =
  | 'Goal'
  // The thing being made: the root of a map (Dec 10). Product → offers → Feature.
  | 'Product'
  | 'User Need'
  | 'Feature'
  | 'ADR'
  | 'Code Component'
  | 'Operation'
  | 'Model'
  // What an Operation reads or writes (Dec 11): a recording, a transcript,
  // a word-timing file. Operation → reads/writes → Data.
  | 'Data'
  | 'Test'
  | 'Risk'
  | 'AI Instruction'
  | 'Open Question'
  | 'Deprecated'
  // A set of waypoints of any types gathered on one diagram (Dec 11): a door
  // whose only job is to open it. Group → contains → anything.
  | 'Group';

export const WAYPOINT_TYPES: WaypointType[] = [
  'Goal',
  'Product',
  'User Need',
  'Feature',
  'ADR',
  'Code Component',
  'Operation',
  'Model',
  'Data',
  'Test',
  'Risk',
  'AI Instruction',
  'Open Question',
  'Deprecated',
  'Group',
];

export type FilterState = Record<WaypointType, boolean>;

/** The id of the diagram every site has: the one map everything was on before Dec 10. */
export const MAP_DIAGRAM_ID = 'd-map';

/**
 * A view of part of the map (Dec 10): at most about fifteen waypoints, linked
 * into a tree by door waypoints (Waypoint.opensDiagramId). A link belongs
 * where its ends are and carries no diagram.
 */
export interface Diagram {
  id: string;
  name: string;
  createdAt: string; // ISO timestamp, set by the database
}

export interface Waypoint {
  id: string;
  label: string;
  type: WaypointType;
  description?: string;
  notes?: string;
  filePath?: string;
  position: { x: number; y: number };
  // The diagram this waypoint is drawn on. Always present from the server;
  // the client's optimistic creates leave it out, meaning MAP_DIAGRAM_ID.
  diagramId?: string;
  // A door: the diagram this waypoint opens (null or absent for none).
  opensDiagramId?: string | null;
}

/**
 * The same waypoint placed on another diagram (Dec 11,
 * waypoint-on-several-diagrams): a waypoint has one home (diagramId,
 * position) and any number of appearances, each on another diagram at that
 * diagram's own position. It draws there exactly as at home; editing it
 * anywhere edits it everywhere. Never on its home diagram, nor on the diagram
 * it opens (it is already the frame box there).
 */
export interface Appearance {
  waypointId: string;
  diagramId: string;
  position: { x: number; y: number };
}

/** The symbol drawn at one end of a link. */
export type EdgeMarker = 'none' | 'arrow' | 'diamond' | 'circle' | 'socket' | 'bar';
export const EDGE_MARKERS: EdgeMarker[] = ['none', 'arrow', 'diamond', 'circle', 'socket', 'bar'];

export type LineStyle = 'solid' | 'dashed' | 'dotted' | 'double';
export const LINE_STYLES: LineStyle[] = ['solid', 'dashed', 'dotted', 'double'];

/** A waypoint's attachment points: three per side, at 20%, 50% and 80%. */
export const HANDLE_IDS = [
  'top-left', 'top', 'top-right',
  'bottom-left', 'bottom', 'bottom-right',
  'left-top', 'left', 'left-bottom',
  'right-top', 'right', 'right-bottom',
] as const;
export type HandleId = (typeof HANDLE_IDS)[number];

export interface WaypointEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  // Unset means the plain line: no symbols, solid.
  startMarker?: EdgeMarker;
  endMarker?: EdgeMarker;
  lineStyle?: LineStyle;
  // Attachment points pinned by hand, used only on the diagram
  // `handlesDiagramId` (Dec 11, link-sides-per-diagram). Elsewhere, or with
  // no pin, the link attaches at the sides of its two boxes that face each
  // other on the diagram shown.
  sourceHandle?: HandleId;
  targetHandle?: HandleId;
  handlesDiagramId?: string;
}

export interface TourStop {
  waypointId: string;
  narrative?: string;
}

export interface Tour {
  id: string;
  name: string;
  description: string;
  author?: string;
  createdAt?: string; // ISO timestamp, set by the database
  updatedAt?: string; // ISO timestamp, set by the database on every save
  // The diagram every stop is on. Always present from the server; the
  // client's optimistic creates leave it out, meaning MAP_DIAGRAM_ID.
  diagramId?: string;
  stops: TourStop[];
}

export interface AppState {
  diagrams: Diagram[];
  waypoints: Waypoint[];
  appearances: Appearance[];
  edges: WaypointEdge[];
  tours: Tour[];
  selectedWaypointId: string | null;
  activeTourId: string | null;
  activeTourStep: number;
}
