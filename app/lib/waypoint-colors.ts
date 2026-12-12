import type { WaypointType } from './types';

export const WAYPOINT_COLORS: Record<WaypointType, string> = {
  'Goal':            'bg-violet-200 border-violet-600 text-violet-950',
  // Fuchsia (Dec 10): a map's root is usually the Product with its Features
  // beside it, so it must be unmistakable next to Feature's light green
  // (emerald, tried first, was too close: "make product a different color
  // from feature").
  'Product':         'bg-fuchsia-200 border-fuchsia-600 text-fuchsia-950',
  'User Need':       'bg-blue-100 border-blue-300 text-blue-900',
  'Feature':         'bg-green-100 border-green-300 text-green-900',
  'ADR':             'bg-yellow-100 border-yellow-300 text-yellow-900',
  'Code Component':  'bg-purple-100 border-purple-300 text-purple-900',
  'Operation':       'bg-teal-100 border-teal-300 text-teal-900',
  'Model':           'bg-indigo-100 border-indigo-300 text-indigo-900',
  // Data (Dec 11): lime, apart from Operation's teal, which reads and writes it.
  'Data':            'bg-lime-100 border-lime-500 text-lime-900',
  'Test':            'bg-pink-100 border-pink-300 text-pink-900',
  'Risk':            'bg-red-100 border-red-300 text-red-900 border-dotted',
  'AI Instruction':  'bg-orange-100 border-orange-300 text-orange-900',
  'Open Question':   'bg-gray-100 border-gray-300 text-gray-900',
  'Deprecated':      'bg-black border-gray-700 text-white',
  // Group (Dec 11): neutral slate, a shade darker than Open Question's grey,
  // so a set doesn't compete with the coloured types it holds.
  'Group':           'bg-slate-200 border-slate-500 text-slate-900',
};
