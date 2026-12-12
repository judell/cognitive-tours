'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Markdown } from '@/app/components/Markdown';
import type { Waypoint, WaypointType } from '@/app/lib/types';
import { WAYPOINT_TYPES } from '@/app/lib/types';
import { WAYPOINT_COLORS } from '@/app/lib/waypoint-colors';
import { WaypointTypeIcon } from '@/app/lib/waypoint-icons';
import { useCodeFolder, vscodeLink } from '@/app/lib/code-folder';
import { MINIMAL_MAP, PRESENTATION } from '@/app/lib/project';
import { githubFileLink, isLinkPath, linkLabel, normalizeGitHubRepo, SITE_REPO_URL, useRepoUrl } from '@/app/lib/repo';

interface WaypointDetailProps {
  waypoint: Waypoint;
  onEdit: (waypoint: Waypoint) => void;
  onDelete: (id: string) => void;
  /**
   * During a tour, the stop's narrative (trimmed; empty for none), shown in
   * the narrative's amber right below the description.
   */
  narrative?: string;
  /** Saves one field edited in place (label, description or notes). */
  onSaveField?: (id: string, data: { label?: string; description?: string; notes?: string; type?: WaypointType }) => void;
  /** Clicking into the description clears the red "new" halo, as in the form. */
  onDescriptionFocus?: (id: string) => void;
  /**
   * Filled in while a field is being edited in place, so the app can ask
   * before leaving it (Next, another waypoint, Exit tour).
   */
  editGuardRef?: React.MutableRefObject<PanelEditGuard | null>;
  /**
   * Stops are defined from the card (Dec 10, tour-icon): during a tour,
   * 'add' offers Add to tour (the waypoint is on this diagram and not a
   * stop), 'remove' offers Remove from tour (it is a stop); null shows
   * neither (no tour, the frame box). The app computes it; the card renders.
   */
  tourMembership?: 'add' | 'remove' | null;
  onAddToTour?: () => void;
  onRemoveFromTour?: () => void;
  /**
   * A waypoint on several diagrams (Dec 11, waypoint-on-several-diagrams):
   * the other diagrams it is on, home first (the Also on row; hidden when
   * empty), and going to one with it selected.
   */
  alsoOn?: { id: string; name: string }[];
  onGoToDiagram?: (diagramId: string) => void;
  /** Show on another diagram…: the diagrams it is not on (hidden when empty). */
  showOnCandidates?: { id: string; name: string }[];
  onShowOn?: (diagramId: string) => void;
  /** It only appears on the diagram shown: Delete becomes Remove from this diagram. */
  appearsHere?: boolean;
  onRemoveAppearance?: (id: string) => void;
  /**
   * Minimal map only: the card's Opens a diagram line. The site's diagrams,
   * the waypoint's home diagram (never offered), whether it is the frame box
   * (reads "Opens: this diagram", fixed) and the save: a diagram id, null
   * for None, or a new diagram's name.
   */
  diagramChoices?: { id: string; name: string }[];
  homeDiagramId?: string;
  isFrame?: boolean;
  onSetOpens?: (choice: string | null | { newName: string }) => void;
}

/** An in-place edit in the dialog: whether it has unsaved text, and how to save it. */
export interface PanelEditGuard {
  dirty: boolean;
  save: () => void;
}

type EditableField = 'label' | 'description' | 'notes';

/**
 * The card's three expanders and what this browser remembers of them
 * (localStorage `cognitiveTours.cardSections`, JSON `{description?, notes?,
 * more?}`). A stored value overrides the default; only a toggle by the user
 * stores one, so a reader who opens Description keeps it open at the next
 * stop and after a reload.
 */
export type CardSection = 'description' | 'notes' | 'more';
export const CARD_SECTIONS_KEY = 'cognitiveTours.cardSections';
type SectionState = Partial<Record<CardSection, boolean>>;

function storedSections(): SectionState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CARD_SECTIONS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: SectionState = {};
    for (const key of ['description', 'notes', 'more'] as const) {
      const v = (parsed as Record<string, unknown>)[key];
      if (typeof v === 'boolean') out[key] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Open/closed per section: Description open by default only when there is no
 * narrative to show (the tour's words are what the card is for); Notes and
 * More closed. Read once per mount (the card is remounted per waypoint).
 */
function useCardSections(hasNarrative: boolean) {
  const [stored, setStored] = useState<SectionState>(() => storedSections());
  const open: Record<CardSection, boolean> = {
    description: stored.description ?? !hasNarrative,
    notes: stored.notes ?? false,
    more: stored.more ?? false,
  };
  const toggle = (section: CardSection) => {
    const next = { ...storedSections(), ...stored, [section]: !open[section] };
    setStored(next);
    try {
      window.localStorage.setItem(CARD_SECTIONS_KEY, JSON.stringify(next));
    } catch {
      // Private mode or a full store: the toggle still works for this view.
    }
  };
  return { open, toggle };
}

/** One expander: a button with aria-expanded and a chevron; the body renders only when open. */
function Section({
  section,
  title,
  open,
  onToggle,
  children,
}: {
  section: CardSection;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-gray-100 pt-2 flex flex-col gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        data-testid={`section-${section}`}
        className="flex items-center gap-1 self-start -ml-1 pl-1 pr-2 py-0.5 rounded text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50"
      >
        <ChevronRight size={14} aria-hidden className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        {title}
      </button>
      {open && children}
    </div>
  );
}

/**
 * About this waypoint: the body of the waypoint card (WaypointDialog.tsx;
 * until Dec 10 a right-hand panel). The type chip, label and, for a tour stop,
 * its narrative, then three expanders: Description and Notes (editable in
 * place), and More (file links, Edit and Delete).
 *
 * On a minimal map (MINIMAL_MAP, Dec 10, feature-diagrams third round; Jon:
 * "I don't know what that thing is in the yellow and orange box, but it can
 * go away for now. In its place, editable description. Which is not
 * collapsed... get rid of notes") the card is plainer: no narrative bar, the
 * Description always open under a static heading (not an expander), no Notes
 * section, and More as usual. useCardSections is simply bypassed for the
 * description there; with the setting off nothing changes.
 */
export default function WaypointDetail({
  waypoint,
  onEdit,
  onDelete,
  narrative,
  onSaveField,
  onDescriptionFocus,
  editGuardRef,
  tourMembership = null,
  onAddToTour,
  onRemoveFromTour,
  alsoOn = [],
  onGoToDiagram,
  showOnCandidates = [],
  onShowOn,
  appearsHere = false,
  onRemoveAppearance,
  diagramChoices = [],
  homeDiagramId,
  isFrame = false,
  onSetOpens,
}: WaypointDetailProps) {
  // Opens a diagram's inline list, and its "New diagram…" name box.
  const [opensOpen, setOpensOpen] = useState(false);
  const [newDiagramOpen, setNewDiagramOpen] = useState(false);
  const [newDiagramName, setNewDiagramName] = useState('');
  const [copied, setCopied] = useState(false);
  // Show on another diagram…'s inline list of choices.
  const [showOnOpen, setShowOnOpen] = useState(false);
  // Editing description or notes in place (the component is remounted per
  // waypoint, so this never carries over to another one).
  const [editing, setEditing] = useState<EditableField | null>(null);
  const [draft, setDraft] = useState('');
  const original = editing ? (waypoint[editing] ?? '') : '';
  const dirty = !!editing && draft.trim() !== original.trim();
  // A title can't be blank (Dec 10, feature-diagrams): Save is disabled and
  // Enter does nothing while it is only whitespace.
  const blankLabel = editing === 'label' && draft.trim() === '';
  const sections = useCardSections(!!narrative);
  // The title box wraps and grows with its text (about 5 lines, then scrolls).
  const labelBoxRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = labelBoxRef.current;
    if (!el || editing !== 'label') return;
    el.style.height = 'auto';
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 24;
    const maxHeight = lineHeight * 5 + 10;
    el.style.height = `${Math.min(el.scrollHeight + 2, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight + 2 > maxHeight ? 'auto' : 'hidden';
  }, [draft, editing]);

  const startEditing = (field: EditableField) => {
    if (!onSaveField) return;
    setDraft(waypoint[field] ?? '');
    setEditing(field);
  };
  const cancelEditing = () => setEditing(null);
  const saveEditing = () => {
    if (!editing || blankLabel) return;
    if (dirty) onSaveField?.(waypoint.id, { [editing]: draft.trim() });
    setEditing(null);
  };

  useEffect(() => {
    if (!editGuardRef) return;
    editGuardRef.current = editing ? { dirty, save: saveEditing } : null;
    return () => {
      editGuardRef.current = null;
    };
  });

  const editor = (field: EditableField, label: string) => (
    <div className="flex flex-col gap-2" data-testid={`edit-${field}`}>
      <textarea
        aria-label={label}
        autoFocus
        rows={field === 'description' ? 6 : 4}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onFocus={() => { if (field === 'description') onDescriptionFocus?.(waypoint.id); }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            // Escape here cancels the edit only. The dialog's own Escape
            // (capture phase) already yields while typing; stop the event
            // for any other document listener too.
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
            cancelEditing();
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveEditing(); }
        }}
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
  );
  const [codeFolder, setCodeFolder] = useCodeFolder();
  const [editingFolder, setEditingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');

  const { repoUrl, setRepoUrl, isOwnSetting } = useRepoUrl();
  const [editingRepo, setEditingRepo] = useState(false);
  const [repoDraft, setRepoDraft] = useState('');
  const [repoError, setRepoError] = useState(false);

  // Only one inline setting form open at a time.
  const startEditingFolder = () => {
    setFolderDraft(codeFolder ?? '');
    setEditingRepo(false);
    setEditingFolder(true);
  };

  const startEditingRepo = () => {
    setRepoDraft(repoUrl ?? '');
    setRepoError(false);
    setEditingFolder(false);
    setEditingRepo(true);
  };

  // Drop this browser's own repo, falling back to the site's (or none).
  const clearOwnRepo = () => {
    setRepoUrl(null);
    setEditingRepo(false);
  };

  const saveRepo = () => {
    if (!repoDraft.trim()) {
      clearOwnRepo();
      return;
    }
    const normalized = normalizeGitHubRepo(repoDraft);
    if (!normalized) {
      setRepoError(true);
      return;
    }
    setRepoUrl(normalized);
    setEditingRepo(false);
  };

  const colorClass = WAYPOINT_COLORS[waypoint.type];
  // The Description section's body: the editor, the text (click to edit),
  // "+ Add a description", or the read-only placeholder.
  const descriptionBody =
    editing === 'description' ? (
      editor('description', 'Description')
    ) : waypoint.description ? (
      <div
        onClick={onSaveField ? () => startEditing('description') : undefined}
        title={onSaveField ? 'Click to edit' : undefined}
        data-testid="waypoint-description"
        className={`text-base text-gray-700 leading-relaxed ${
          onSaveField ? 'cursor-text rounded -mx-1 px-1 hover:bg-blue-50' : ''
        }`}
      >
        <Markdown text={waypoint.description} />
      </div>
    ) : onSaveField ? (
      <button
        onClick={() => startEditing('description')}
        className="self-start text-sm font-medium text-blue-600 hover:underline"
      >
        + Add a description
      </button>
    ) : (
      <p className="text-sm text-gray-400">No description yet.</p>
    );
  // Add to tour / Remove from tour, Edit and Delete: under More, or on a
  // minimal map directly under the Description.
  const actionButtons = (
    <>
        {/* Add to tour / Remove from tour (Dec 10, tour-icon), before Edit
            and Delete; only during a tour, for a waypoint of this diagram. */}
        {tourMembership === 'add' && onAddToTour && (
          <button
            onClick={onAddToTour}
            data-testid="add-to-tour"
            className="w-full px-3 py-1.5 text-sm border border-amber-400 bg-amber-50 text-amber-900 rounded-lg hover:bg-amber-100"
          >
            Add to tour
          </button>
        )}
        {tourMembership === 'remove' && onRemoveFromTour && (
          <button
            onClick={onRemoveFromTour}
            data-testid="remove-from-tour"
            className="w-full px-3 py-1.5 text-sm border border-amber-400 text-amber-900 rounded-lg hover:bg-amber-50"
          >
            Remove from tour
          </button>
        )}
        {/* Show on another diagram… (Dec 11): the same waypoint, placed on a
            diagram it is not on yet; the diagram shown stays. */}
        {onShowOn && showOnCandidates.length > 0 && (
          <>
            <button
              onClick={() => setShowOnOpen(o => !o)}
              aria-expanded={showOnOpen}
              data-testid="show-on-diagram"
              className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Show on another diagram…
            </button>
            {showOnOpen && (
              <ul data-testid="show-on-diagram-list" aria-label="Show on" className="flex flex-col gap-1 rounded-lg border border-gray-200 p-1">
                {showOnCandidates.map(d => (
                  <li key={d.id}>
                    <button
                      data-testid="show-on-diagram-option"
                      data-diagram-id={d.id}
                      onClick={() => {
                        setShowOnOpen(false);
                        onShowOn(d.id);
                      }}
                      className="w-full text-left px-2 py-1 text-sm rounded hover:bg-gray-100 truncate"
                      title={`Show on ${d.name}`}
                    >
                      {d.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="flex gap-2">
          {!MINIMAL_MAP && (
            <button
              onClick={() => onEdit(waypoint)}
              className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Edit
            </button>
          )}
          {appearsHere && onRemoveAppearance ? (
            // It lives on another diagram: this drops it from this one only.
            <button
              onClick={() => onRemoveAppearance(waypoint.id)}
              data-testid="remove-appearance"
              className="flex-1 px-3 py-1.5 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
            >
              Remove from this diagram
            </button>
          ) : (
            <button
              onClick={() => onDelete(waypoint.id)}
              className="flex-1 px-3 py-1.5 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
            >
              Delete
            </button>
          )}
        </div>
    </>
  );

  // Opens a diagram (minimal map): "Opens: <name>" or "Opens: none", a button
  // that drops down None, each diagram but the home one, and New diagram….
  const opensName = diagramChoices.find(d => d.id === waypoint.opensDiagramId)?.name;
  const closeOpens = () => {
    setOpensOpen(false);
    setNewDiagramOpen(false);
  };
  const createNewDiagram = () => {
    const name = newDiagramName.trim();
    if (!name) return;
    closeOpens();
    onSetOpens?.({ newName: name });
  };
  const opensLine = !MINIMAL_MAP ? null : isFrame ? (
    <div data-testid="card-opens-frame" className="border-t border-gray-100 pt-2 text-sm text-gray-600">
      Opens: this diagram
    </div>
  ) : onSetOpens ? (
    <div className="border-t border-gray-100 pt-2 flex flex-col gap-1.5">
      <button
        type="button"
        data-testid="card-opens-diagram"
        aria-expanded={opensOpen}
        aria-haspopup="listbox"
        onClick={() => (opensOpen ? closeOpens() : setOpensOpen(true))}
        className="self-start flex items-center gap-1 px-2 py-0.5 -ml-1 rounded text-sm text-gray-700 hover:bg-gray-50"
      >
        Opens: {opensName ?? 'none'}
        <ChevronRight size={14} aria-hidden className={`transition-transform ${opensOpen ? 'rotate-90' : ''}`} />
      </button>
      {opensOpen && (
        <div data-testid="card-opens-list" role="listbox" aria-label="Opens a diagram" className="flex flex-col gap-0.5 rounded-lg border border-gray-200 p-1">
          <button
            role="option"
            aria-selected={!waypoint.opensDiagramId}
            onClick={() => { closeOpens(); onSetOpens(null); }}
            className="w-full text-left px-2 py-1 text-sm rounded hover:bg-gray-100"
          >
            None
          </button>
          {diagramChoices
            .filter(d => d.id !== homeDiagramId)
            .map(d => (
              <button
                key={d.id}
                role="option"
                aria-selected={d.id === waypoint.opensDiagramId}
                data-diagram-id={d.id}
                onClick={() => { closeOpens(); onSetOpens(d.id); }}
                className="w-full text-left px-2 py-1 text-sm rounded hover:bg-gray-100 truncate"
                title={d.name}
              >
                {d.name}
              </button>
            ))}
          <button
            role="option"
            aria-selected={false}
            onClick={() => { setNewDiagramName(waypoint.label); setNewDiagramOpen(true); }}
            className="w-full text-left px-2 py-1 text-sm rounded hover:bg-gray-100"
          >
            New diagram…
          </button>
          {newDiagramOpen && (
            <div className="flex items-center gap-2 px-1 pb-1">
              <input
                type="text"
                aria-label="New diagram name"
                data-testid="card-opens-new-name"
                autoFocus
                value={newDiagramName}
                onChange={e => setNewDiagramName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    // Cancels the name only; reaches no other listener, so it
                    // never closes the card or leaves a tour.
                    e.stopPropagation();
                    e.nativeEvent.stopImmediatePropagation();
                    setNewDiagramOpen(false);
                  }
                  if (e.key === 'Enter') { e.preventDefault(); createNewDiagram(); }
                }}
                className="flex-1 min-w-0 border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <button
                data-testid="card-opens-create"
                onClick={createNewDiagram}
                disabled={!newDiagramName.trim()}
                className="px-3 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-40"
              >
                Create
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  ) : null;

  // A full https:// file path links straight to that page; no setup needed.
  const isLink = !!waypoint.filePath && isLinkPath(waypoint.filePath);
  const webLink = waypoint.filePath ? githubFileLink(repoUrl, waypoint.filePath) : null;

  return (
    <div data-testid="about-this-waypoint" className="p-4 flex flex-col gap-3">
        <span className={`inline-flex items-center gap-1 self-start px-2 py-0.5 rounded text-sm font-medium border ${colorClass}`}>
          <WaypointTypeIcon type={waypoint.type} size={14} />
          {MINIMAL_MAP && onSaveField ? (
            // A compact select in the chip's colours: the type changes at once.
            <select
              data-testid="card-type"
              aria-label="Type"
              value={waypoint.type}
              onChange={e => onSaveField(waypoint.id, { type: e.target.value as WaypointType })}
              className="bg-transparent font-medium cursor-pointer focus:outline-none"
            >
              {WAYPOINT_TYPES.map(t => (
                <option key={t} value={t} className="text-gray-900 bg-white">{t}</option>
              ))}
            </select>
          ) : (
            waypoint.type
          )}
        </span>
        {/* The card is labelled by this (WaypointDialog's aria-labelledby). A
            click edits the title in place (Dec 10, feature-diagrams: "make
            waypoint title editable"): one line, Enter saves, Escape cancels; the
            heading stays, read by screen readers only, so the label holds. */}
        {editing === 'label' ? (
          <>
            <h2 id="waypoint-dialog-title" className="sr-only">{waypoint.label}</h2>
            <div className="flex flex-col gap-2" data-testid="edit-label">
              <textarea
                ref={labelBoxRef}
                rows={1}
                aria-label="Title"
                data-testid="label-input"
                autoFocus
                value={draft}
                // A title is one line of data: a line break (pasted) is a space.
                onChange={e => setDraft(e.target.value.replace(/\s*[\r\n]+\s*/g, ' '))}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    // As in the text areas: cancels this edit only, and
                    // reaches no other listener (so it never leaves a tour).
                    e.stopPropagation();
                    e.nativeEvent.stopImmediatePropagation();
                    cancelEditing();
                  }
                  if (e.key === 'Enter') { e.preventDefault(); saveEditing(); }
                }}
                className="w-full resize-none border border-blue-300 rounded px-2 py-1 text-lg font-semibold text-gray-900 leading-snug focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={saveEditing}
                  disabled={blankLabel}
                  className="px-3 py-1 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Save
                </button>
                <button onClick={cancelEditing} className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50">
                  Cancel
                </button>
                <span className="text-xs text-gray-400">Enter saves · Esc cancels</span>
              </div>
            </div>
          </>
        ) : (
          <h2
            id="waypoint-dialog-title"
            data-testid="waypoint-label"
            onClick={onSaveField ? () => startEditing('label') : undefined}
            title={onSaveField ? 'Click to edit' : undefined}
            className={`text-lg font-semibold text-gray-900 leading-snug ${
              onSaveField ? 'cursor-text rounded -mx-1 px-1 hover:bg-blue-50' : ''
            }`}
          >
            {waypoint.label}
          </h2>
        )}
        {/* Also on (Dec 11): the other diagrams this same waypoint is on, home
            first; each goes there with it selected. */}
        {alsoOn.length > 0 && (
          <div data-testid="also-on" className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm text-gray-500">
            <span>Also on</span>
            {alsoOn.map((d, i) => (
              <span key={d.id} className="inline-flex items-baseline">
                <button
                  data-testid="also-on-item"
                  data-diagram-id={d.id}
                  title={`Go to ${d.name}`}
                  onClick={() => onGoToDiagram?.(d.id)}
                  className="text-blue-600 hover:underline"
                >
                  {d.name}
                </button>
                {i < alsoOn.length - 1 && <span aria-hidden>,</span>}
              </span>
            ))}
          </div>
        )}
        {/* The tour author's words for this stop, in the narrative's amber (the
            test id is the docent bar's, kept since Sep). First, before the
            expanders: they are what the card is for during a tour. */}
        {narrative && !MINIMAL_MAP && (
          <p
            data-testid="docent-narrative-bar"
            className="rounded-lg border-2 bg-amber-50 border-amber-400 text-amber-900 px-3 py-2 text-base leading-relaxed whitespace-pre-wrap"
          >
            {narrative}
          </p>
        )}
        {MINIMAL_MAP ? (
          // Always open, not an expander: the heading keeps the section's
          // test id so the same checks find it, with no button or chevron.
          <div className="border-t border-gray-100 pt-2 flex flex-col gap-2">
            <div data-testid="section-description" className="text-sm font-medium text-gray-600">
              Description
            </div>
            {descriptionBody}
          </div>
        ) : (
          <Section
            section="description"
            title="Description"
            open={sections.open.description || editing === 'description'}
            onToggle={() => sections.toggle('description')}
          >
            {descriptionBody}
          </Section>
        )}
        {!MINIMAL_MAP && (waypoint.notes || onSaveField) && (
          <Section
            section="notes"
            title="Notes"
            open={sections.open.notes || editing === 'notes'}
            onToggle={() => sections.toggle('notes')}
          >
            {editing === 'notes' ? (
              editor('notes', 'Notes')
            ) : waypoint.notes ? (
              // Working asides, often long.
              <div
                data-testid="waypoint-notes"
                onClick={onSaveField ? () => startEditing('notes') : undefined}
                title={onSaveField ? 'Click to edit' : undefined}
                className={`text-base text-gray-500 leading-relaxed ${
                  onSaveField ? 'cursor-text rounded -mx-1 px-1 hover:bg-blue-50' : ''
                }`}
              >
                <Markdown text={waypoint.notes} />
              </div>
            ) : (
              <button
                onClick={() => startEditing('notes')}
                className="self-start text-sm font-medium text-blue-600 hover:underline"
              >
                + Add notes
              </button>
            )}
          </Section>
        )}
        {/* On a minimal map (Dec 11, card-buttons-top-level; Jon: "get rid of
            this and keep the buttons top-level"): no More and no file links,
            the buttons sit under the Description. */}
        {MINIMAL_MAP ? (
          <>
            {opensLine}
            {/* The view-only presentation build passes no editing handlers,
                so title, type and description are text; no buttons either. */}
            {!PRESENTATION && <div className="space-y-2">{actionButtons}</div>}
          </>
        ) : (
        /* File links, Edit and Delete: optional, so folded until wanted. */
        <Section section="more" title="More" open={sections.open.more} onToggle={() => sections.toggle('more')}>
          {waypoint.filePath && (
            <div className="text-sm text-gray-500">
              <div className="font-medium text-gray-600 mb-1">Linked artifact</div>
              <p className="font-mono text-xs text-gray-700 break-all mb-2">{waypoint.filePath}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(waypoint.filePath!).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                >
                  {copied ? <span className="text-green-600 font-medium">Copied!</span> : 'Copy path'}
                </button>
                {webLink ? (
                  <a
                    href={webLink}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                  >
                    {linkLabel(webLink)}
                  </a>
                ) : (
                  !editingRepo && (
                    <button
                      onClick={startEditingRepo}
                      className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                    >
                      Set your team&apos;s GitHub repo
                    </button>
                  )
                )}
                {isLink ? null : codeFolder ? (
                  <a
                    href={vscodeLink(codeFolder, waypoint.filePath) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                  >
                    Open in VS Code
                  </a>
                ) : (
                  !editingFolder && (
                    <button
                      onClick={startEditingFolder}
                      className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                    >
                      Set your code folder to open in VS Code
                    </button>
                  )
                )}
              </div>
              {!isLink && codeFolder && !editingFolder && (
                <button
                  onClick={startEditingFolder}
                  className="mt-1.5 text-xs text-gray-400 hover:text-gray-600 hover:underline"
                >
                  change folder ({codeFolder})
                </button>
              )}
              {editingFolder && (
                <div className="mt-2 flex flex-col gap-1.5">
                  <input
                    type="text"
                    aria-label="Your code folder"
                    value={folderDraft}
                    onChange={e => setFolderDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') { setCodeFolder(folderDraft); setEditingFolder(false); }
                      if (e.key === 'Escape') setEditingFolder(false);
                    }}
                    placeholder="e.g. /Users/you/code/your-repo"
                    className="border border-gray-300 rounded px-2 py-1 text-xs font-mono"
                    autoFocus
                  />
                  <p className="text-gray-400">Where your copy of the repo lives. Saved in this browser only.</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setCodeFolder(folderDraft); setEditingFolder(false); }}
                      className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 font-medium"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingFolder(false)}
                      className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              {!isLink && repoUrl && !editingRepo && (
                <button
                  onClick={startEditingRepo}
                  className="mt-1.5 block text-xs text-gray-400 hover:text-gray-600 hover:underline"
                >
                  change repo
                </button>
              )}
              {editingRepo && (
                <div className="mt-2 flex flex-col gap-1.5">
                  <input
                    type="text"
                    aria-label="Your team's GitHub repo"
                    value={repoDraft}
                    onChange={e => { setRepoDraft(e.target.value); setRepoError(false); }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') saveRepo();
                      if (e.key === 'Escape') setEditingRepo(false);
                    }}
                    placeholder="https://github.com/your-org/your-repo"
                    className="border border-gray-300 rounded px-2 py-1 text-xs font-mono"
                    autoFocus
                  />
                  {repoError ? (
                    <p className="text-red-600">That doesn&apos;t look like a GitHub repo link.</p>
                  ) : !isOwnSetting && SITE_REPO_URL ? (
                    <p className="text-gray-400">
                      Your team&apos;s default is set by your instructor. Saving here overrides it in this browser only.
                    </p>
                  ) : (
                    <p className="text-gray-400">Paste the address of your repo on GitHub. Saved in this browser only.</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={saveRepo}
                      className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 font-medium"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingRepo(false)}
                      className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    {isOwnSetting && (
                      <button
                        onClick={clearOwnRepo}
                        className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50"
                      >
                        {SITE_REPO_URL
                          ? `Use team default (${SITE_REPO_URL.replace('https://github.com/', '')})`
                          : 'Remove my repo setting'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {actionButtons}
        </Section>
        )}
    </div>
  );
}
