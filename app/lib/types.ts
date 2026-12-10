export type WaypointType =
  | 'Goal'
  | 'User Need'
  | 'Feature'
  | 'ADR'
  | 'Code Component'
  | 'Operation'
  | 'Model'
  | 'Test'
  | 'Risk'
  | 'AI Instruction'
  | 'Open Question'
  | 'Deprecated';

export const WAYPOINT_TYPES: WaypointType[] = [
  'Goal',
  'User Need',
  'Feature',
  'ADR',
  'Code Component',
  'Operation',
  'Model',
  'Test',
  'Risk',
  'AI Instruction',
  'Open Question',
  'Deprecated',
];

export type FilterState = Record<WaypointType, boolean>;

export interface Waypoint {
  id: string;
  label: string;
  type: WaypointType;
  description?: string;
  notes?: string;
  filePath?: string;
  position: { x: number; y: number };
}

/** The symbol drawn at one end of a link. */
export type EdgeMarker = 'none' | 'arrow' | 'diamond' | 'circle';
export const EDGE_MARKERS: EdgeMarker[] = ['none', 'arrow', 'diamond', 'circle'];

export type LineStyle = 'solid' | 'dashed';
export const LINE_STYLES: LineStyle[] = ['solid', 'dashed'];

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
  // Unset means the plain line links always had: no symbols, solid, and
  // attached right-middle -> left-middle.
  startMarker?: EdgeMarker;
  endMarker?: EdgeMarker;
  lineStyle?: LineStyle;
  sourceHandle?: HandleId;
  targetHandle?: HandleId;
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
  stops: TourStop[];
}

export interface AppState {
  waypoints: Waypoint[];
  edges: WaypointEdge[];
  tours: Tour[];
  selectedWaypointId: string | null;
  activeTourId: string | null;
  activeTourStep: number;
}
