import { Archive, Bot, Boxes, Brain, CircleHelp, Code, Database, Flag, FlaskConical, Package, Puzzle, Scale, TriangleAlert, User, Workflow } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WaypointType } from './types';

// One icon per waypoint type, beside WAYPOINT_COLORS, so types can be told
// apart without colour (colour-blind readers, black-and-white printouts).
// Chosen with the user on Nov 5 from a mockup of three placements.
// Operation and Model (Dec 9): a unit of runtime work, and the model it uses.
// Product (Dec 10): the thing being made, the root of a map.
// Group (Dec 11): a set of waypoints on one diagram; Boxes, like the Diagrams menu.
// Data (Dec 11): what an Operation reads or writes; Database.
export const WAYPOINT_ICONS: Record<WaypointType, LucideIcon> = {
  'Goal':           Flag,
  'Product':        Package,
  'User Need':      User,
  'Feature':        Puzzle,
  'ADR':            Scale,
  'Code Component': Code,
  'Operation':      Workflow,
  'Model':          Brain,
  'Data':           Database,
  'Test':           FlaskConical,
  'Risk':           TriangleAlert,
  'AI Instruction': Bot,
  'Open Question':  CircleHelp,
  'Deprecated':     Archive,
  'Group':          Boxes,
};

// The icon is decoration: the type's name is always shown beside it as
// text, so screen readers skip the icon. It takes the surrounding text
// colour.
export function WaypointTypeIcon({ type, size = 14 }: { type: WaypointType; size?: number }) {
  const Icon = WAYPOINT_ICONS[type];
  return <Icon size={size} strokeWidth={2} aria-hidden="true" data-waypoint-icon={type} className="shrink-0" />;
}
