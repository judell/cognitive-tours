'use client';

import { useEffect, useState } from 'react';
import type { EdgeMarker, LineStyle, Waypoint, WaypointEdge } from '@/app/lib/types';
import { EDGE_MARKERS } from '@/app/lib/types';
import { WAYPOINT_COLORS } from '@/app/lib/waypoint-colors';
import { WaypointTypeIcon } from '@/app/lib/waypoint-icons';
import type { PanelEditGuard } from './WaypointDetail';
import { PRESENTATION } from '@/app/lib/project';

interface LinkDetailProps {
  edge: WaypointEdge;
  /** The two ends; either may be missing for a moment while the map refreshes. */
  from: Waypoint | undefined;
  to: Waypoint | undefined;
  /** Saves the label edited in place (empty clears it). */
  onSaveLabel: (id: string, label: string) => void;
  /** Swaps the link's two ends. */
  onReverse: (id: string) => void;
  onDelete: (id: string) => void;
  /** Saves the symbol at an end or the line style; each click saves at once. */
  onSetStyle: (id: string, style: { startMarker?: EdgeMarker; endMarker?: EdgeMarker; lineStyle?: LineStyle }) => void;
  /**
   * Whether this link's attachment points are pinned on the diagram shown
   * (Dec 11, link-sides-per-diagram); Unpin returns it to the facing sides.
   */
  pinnedHere?: boolean;
  onUnpin?: (id: string) => void;
  onCollapse?: () => void;
  tourSuspended?: boolean;
  onResumeTour?: () => void;
  /** Filled in while the label is being edited, so the app can ask before leaving it. */
  editGuardRef?: React.MutableRefObject<PanelEditGuard | null>;
}

const MARKER_NAMES: Record<EdgeMarker, string> = { none: 'None', arrow: 'Arrow', diamond: 'Diamond', circle: 'Circle', socket: 'Socket (runs on)', bar: 'Bar (does not depend on)' };

/** A small picture of a line ending in the symbol, the way it draws on the map. */
function MarkerPicture({ kind, end }: { kind: EdgeMarker; end: 'start' | 'end' }) {
  // Drawn with the symbol at the right; the start row mirrors it.
  const symbol =
    kind === 'arrow' ? <path d="M19 3 L27 8 L19 13 Z" /> :
    kind === 'diamond' ? <path d="M17 8 L22 3 L27 8 L22 13 Z" /> :
    kind === 'circle' ? <circle cx="22.5" cy="8" r="4.5" /> :
    kind === 'socket' ? <path d="M21 2.5 A5.5 5.5 0 0 1 21 13.5" fill="none" strokeWidth="1.5" strokeLinecap="round" /> :
    kind === 'bar' ? <path d="M26 2.5 L26 13.5" fill="none" strokeWidth="2" strokeLinecap="round" /> :
    null;
  const lineEnd = kind === 'none' ? 27 : kind === 'bar' ? 26 : kind === 'socket' ? 21 : 19;
  return (
    <svg aria-hidden="true" width="28" height="16" viewBox="0 0 28 16" className="fill-gray-700 stroke-gray-700">
      <g transform={end === 'start' ? 'translate(28 0) scale(-1 1)' : undefined}>
        <line x1="1" y1="8" x2={lineEnd} y2="8" strokeWidth="1.5" />
        {symbol}
      </g>
    </svg>
  );
}

/** One end's four choices: none, arrow, diamond, circle, socket, bar. */
function MarkerRow({
  heading,
  end,
  value,
  onPick,
}: {
  heading: string;
  end: 'start' | 'end';
  value: EdgeMarker;
  onPick: (m: EdgeMarker) => void;
}) {
  return (
    <div role="group" aria-label={heading} className="flex flex-wrap items-center gap-2">
      <span className="w-24 shrink-0 text-sm text-gray-500 truncate" title={heading}>
        {heading}
      </span>
      <div className="inline-flex rounded-md border border-gray-300 overflow-hidden">
        {EDGE_MARKERS.map(m => {
          const active = m === value;
          return (
            <button
              key={m}
              type="button"
              aria-label={MARKER_NAMES[m]}
              title={MARKER_NAMES[m]}
              aria-pressed={active}
              onClick={() => onPick(m)}
              className={`px-2 py-1 border-r last:border-r-0 border-gray-300 ${
                active ? 'bg-blue-100 ring-1 ring-inset ring-blue-500' : 'bg-white hover:bg-gray-50'
              }`}
            >
              <MarkerPicture kind={m} end={end} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The right-hand panel for a selected link: About this link, the counterpart of About this waypoint. */
export default function LinkDetail({
  edge,
  from,
  to,
  onSaveLabel,
  onReverse,
  onDelete,
  onSetStyle,
  pinnedHere = false,
  onUnpin,
  onCollapse,
  tourSuspended,
  onResumeTour,
  editGuardRef,
}: LinkDetailProps) {
  // Editing the label in place (the panel is remounted per link, so this
  // never carries over to another one).
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const original = edge.label ?? '';
  const dirty = editing && draft.trim() !== original.trim();

  const startEditing = () => {
    setDraft(original);
    setEditing(true);
  };
  const cancelEditing = () => setEditing(false);
  const saveEditing = () => {
    if (dirty) onSaveLabel(edge.id, draft.trim());
    setEditing(false);
  };

  useEffect(() => {
    if (!editGuardRef) return;
    editGuardRef.current = editing ? { dirty, save: saveEditing } : null;
    return () => {
      editGuardRef.current = null;
    };
  });

  const endpoint = (w: Waypoint | undefined, fallbackId: string) =>
    w ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-sm font-medium border ${WAYPOINT_COLORS[w.type]}`}
        >
          <WaypointTypeIcon type={w.type} size={14} />
          {w.type}
        </span>
        <span className="text-base font-semibold text-gray-900 leading-snug">{w.label}</span>
      </span>
    ) : (
      <span className="text-base text-gray-400 italic">{fallbackId} (gone)</span>
    );

  return (
    <div className="flex flex-col h-full" data-testid="link-detail">
      <div className="p-4 border-b border-gray-200 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-bold text-gray-900">About this link</h2>
        {onCollapse && (
          <button onClick={onCollapse} title="Collapse waypoint panel" className="text-gray-400 hover:text-gray-700 text-xs px-1">
            »
          </button>
        )}
      </div>
      {tourSuspended && onResumeTour && (
        <div className="p-4 border-b border-gray-200 shrink-0">
          <button
            onClick={onResumeTour}
            className="w-full px-3 py-1.5 text-sm font-semibold text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700"
          >
            ↩ Resume tour
          </button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        <div className="flex flex-col gap-2" data-testid="link-ends">
          <div className="flex items-baseline gap-2">
            <span className="w-10 shrink-0 text-sm font-medium text-gray-500">From</span>
            {endpoint(from, edge.source)}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="w-10 shrink-0 text-sm font-medium text-gray-500">to</span>
            {endpoint(to, edge.target)}
          </div>
        </div>

        <div className="border-t pt-3">
          <div className="font-medium text-gray-600 mb-1 text-base">Label</div>
          {PRESENTATION ? (
            // The view-only presentation build: the label as text, no editor.
            edge.label ? (
              <p data-testid="link-label" className="text-base text-gray-700 leading-relaxed whitespace-pre-wrap">
                {edge.label}
              </p>
            ) : (
              <p className="text-sm text-gray-400">No label.</p>
            )
          ) : editing ? (
            <div className="flex flex-col gap-2" data-testid="edit-label">
              <textarea
                aria-label="Label"
                autoFocus
                rows={2}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    // Stop the app's Escape handlers (clear the link, exit the
                    // tour) from seeing this one: it only cancels the edit.
                    e.stopPropagation();
                    e.nativeEvent.stopImmediatePropagation();
                    cancelEditing();
                  }
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    saveEditing();
                  }
                }}
                placeholder="e.g. implemented by, motivates, alternative to"
                className="w-full border border-blue-300 rounded px-2 py-1.5 text-base text-gray-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <div className="flex items-center gap-2">
                <button onClick={saveEditing} className="px-3 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700">
                  Save
                </button>
                <button onClick={cancelEditing} className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50">
                  Cancel
                </button>
                <span className="text-xs text-gray-400">⌘/Ctrl-Enter saves · Esc cancels</span>
              </div>
            </div>
          ) : edge.label ? (
            <p
              onClick={startEditing}
              title="Click to edit"
              data-testid="link-label"
              className="text-base text-gray-700 leading-relaxed whitespace-pre-wrap cursor-text rounded -mx-1 px-1 hover:bg-blue-50"
            >
              {edge.label}
            </p>
          ) : (
            <button onClick={startEditing} className="text-sm font-medium text-blue-600 hover:underline">
              + Add a label
            </button>
          )}
        </div>

        {/* Not in the view-only presentation build: From, to and the label only. */}
        {!PRESENTATION && (<>
        <div className="border-t pt-3 flex flex-col gap-3" data-testid="link-style">
          <div className="font-medium text-gray-600 text-base">Symbols and line</div>
          <MarkerRow
            heading={`At ${from?.label ?? edge.source}`}
            end="start"
            value={edge.startMarker ?? 'none'}
            onPick={m => onSetStyle(edge.id, { startMarker: m })}
          />
          <MarkerRow
            heading={`At ${to?.label ?? edge.target}`}
            end="end"
            value={edge.endMarker ?? 'none'}
            onPick={m => onSetStyle(edge.id, { endMarker: m })}
          />
          <div role="group" aria-label="Line" className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-sm text-gray-500 truncate">Line</span>
            <div className="inline-flex rounded-md border border-gray-300 overflow-hidden">
              {(['solid', 'dashed', 'dotted', 'double'] as LineStyle[]).map(style => {
                const active = (edge.lineStyle ?? 'solid') === style;
                return (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetStyle(edge.id, { lineStyle: style })}
                    className={`px-3 py-1 text-sm capitalize ${active ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    {style}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {pinnedHere && onUnpin && (
          <p data-testid="link-pinned" className="text-sm text-gray-500">
            Sides pinned on this diagram ·{' '}
            <button
              type="button"
              data-testid="link-unpin"
              onClick={() => onUnpin(edge.id)}
              title="Attach at the sides that face each other, as on other diagrams"
              className="text-blue-600 hover:underline"
            >
              Unpin
            </button>
          </p>
        )}

        <div className="flex gap-2 border-t pt-3">
          <button
            onClick={() => onReverse(edge.id)}
            title="Swap the link's two ends"
            className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Reverse
          </button>
          <button
            onClick={() => onDelete(edge.id)}
            className="flex-1 px-3 py-1.5 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
          >
            Delete
          </button>
        </div>
        </>)}
      </div>
    </div>
  );
}
