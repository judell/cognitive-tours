'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Diagram, Waypoint, WaypointType } from '@/app/lib/types';
import { WAYPOINT_TYPES } from '@/app/lib/types';
import { MINIMAL_MAP } from '@/app/lib/project';

/**
 * What the form saves (Dec 10, doors-and-tours-per-diagram): the waypoint's
 * fields, with `opensDiagramId` (null for no door), or `newDiagramName` when
 * the user chose "New diagram…": the app then creates that diagram first and
 * saves the waypoint as its door.
 */
export type WaypointFormData = Omit<Waypoint, 'id' | 'position' | 'diagramId' | 'opensDiagramId'> & {
  opensDiagramId: string | null;
  newDiagramName?: string;
};

/** The "Opens a diagram" choice for "New diagram…" (never a diagram id). */
const NEW_DIAGRAM = '__new__';

interface WaypointFormProps {
  mode: 'create' | 'edit';
  initialValues?: Partial<Omit<Waypoint, 'id' | 'position'>>;
  onSave: (data: WaypointFormData) => void;
  onCancel: () => void;
  /** Clicking into Description clears a waypoint's red "new" halo (app/lib/seen.ts). */
  onDescriptionFocus?: () => void;
  /** Every diagram of the site, for "Opens a diagram" (the waypoint's own is left out). */
  diagrams?: Diagram[];
  /** The diagram the waypoint is (or will be) on: a door never opens its own diagram. */
  diagramId?: string;
}

export default function WaypointForm({
  mode,
  initialValues,
  onSave,
  onCancel,
  onDescriptionFocus,
  diagrams = [],
  diagramId,
}: WaypointFormProps) {
  const [label, setLabel] = useState(initialValues?.label ?? '');
  const [type, setType] = useState<WaypointType | ''>(initialValues?.type ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [notes, setNotes] = useState(initialValues?.notes ?? '');
  const [filePath, setFilePath] = useState(initialValues?.filePath ?? '');
  // "Opens a diagram": '' for none, a diagram's id, or NEW_DIAGRAM. The new
  // diagram's name follows the title until the user edits it (the operation
  // box and the diagram below it are usually the same thing).
  const [opens, setOpens] = useState<string>(initialValues?.opensDiagramId ?? '');
  const [opensListOpen, setOpensListOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNameEdited, setNewNameEdited] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onCancel]);

  const ownDiagramId = initialValues?.diagramId ?? diagramId;
  const otherDiagrams = diagrams.filter(d => d.id !== ownDiagramId);
  // The choices, as a select would list them: None, each other diagram, New diagram…
  const opensChoices: { value: string; name: string }[] = [
    { value: '', name: 'None' },
    ...otherDiagrams.map(d => ({ value: d.id, name: d.name })),
    { value: NEW_DIAGRAM, name: 'New diagram…' },
  ];
  // A door to a diagram that no longer exists reads as None.
  const opensChoice = opensChoices.find(c => c.value === opens) ?? opensChoices[0];
  const newDiagramName = (newNameEdited ? newName : label).trim();
  const canSave = label.trim() !== '' && type !== '' && (opens !== NEW_DIAGRAM || newDiagramName !== '');

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      label: label.trim(),
      type: type as WaypointType,
      description: description.trim() || undefined,
      notes: notes.trim() || undefined,
      filePath: filePath.trim() || undefined,
      opensDiagramId: opensChoice.value && opensChoice.value !== NEW_DIAGRAM ? opensChoice.value : null,
      newDiagramName: opensChoice.value === NEW_DIAGRAM ? newDiagramName : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <h2 className="text-base font-semibold px-6 pt-6 pb-4 shrink-0">
          {mode === 'create' ? 'Add Waypoint' : 'Edit Waypoint'}
        </h2>

        <div className="flex flex-col gap-4 px-6 pb-4 overflow-y-auto">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Title *</label>
          <input
            autoFocus
            className="border border-gray-300 rounded px-3 py-1.5 text-sm"
            value={label}
            onChange={e => setLabel(e.target.value)}
            placeholder="Short descriptive title"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Type *</label>
          <select
            className="border border-gray-300 rounded px-3 py-1.5 text-sm bg-white"
            value={type}
            onChange={e => setType(e.target.value as WaypointType)}
          >
            <option value="">Select a type…</option>
            {WAYPOINT_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Description <span className="text-gray-400 font-normal">(optional)</span></label>
          <textarea
            className="border border-gray-300 rounded px-3 py-1.5 text-sm resize-none"
            rows={3}
            value={description}
            onChange={e => setDescription(e.target.value)}
            onFocus={onDescriptionFocus}
            placeholder="What is this waypoint about?"
          />
        </div>

        {!MINIMAL_MAP && (<>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Notes <span className="text-gray-400 font-normal">(optional)</span></label>
          <textarea
            className="border border-gray-300 rounded px-3 py-1.5 text-sm resize-none"
            rows={2}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Supplementary notes"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Linked artifact <span className="text-gray-400 font-normal">(optional)</span></label>
          <input
            className="border border-gray-300 rounded px-3 py-1.5 text-sm font-mono"
            value={filePath}
            onChange={e => setFilePath(e.target.value)}
            placeholder="e.g. src/components/MyComponent.tsx, or a full https:// link"
          />
        </div>
        </>)}

        {/* A door (Dec 10): the diagram this waypoint opens. None, any other
            diagram of the site, or a new one named after the title; clearing
            to None leaves the diagram in place. A button and a listbox rather
            than a second <select>: the Type select is the form's one <select>,
            and the test suite finds it as such. The list opens in the flow
            (not over it), so the form's scrolling body can't clip it. */}
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium" id="opens-diagram-label">
            Opens a diagram <span className="text-gray-400 font-normal">(optional)</span>
          </span>
          <button
            type="button"
            data-testid="opens-diagram-select"
            aria-haspopup="listbox"
            aria-expanded={opensListOpen}
            aria-labelledby="opens-diagram-label"
            onClick={() => setOpensListOpen(o => !o)}
            onKeyDown={e => {
              if (e.key === 'Escape' && opensListOpen) {
                e.stopPropagation();
                setOpensListOpen(false);
              }
            }}
            className="flex items-center justify-between border border-gray-300 rounded px-3 py-1.5 text-sm bg-white text-left hover:bg-gray-50"
          >
            <span className="truncate" data-testid="opens-diagram-value">{opensChoice.name}</span>
            <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-gray-500" />
          </button>
          {opensListOpen && (
            <ul
              role="listbox"
              aria-labelledby="opens-diagram-label"
              className="border border-gray-200 rounded max-h-40 overflow-y-auto text-sm shadow-sm"
            >
              {opensChoices.map(choice => (
                <li
                  key={choice.value || 'none'}
                  role="option"
                  aria-selected={choice.value === opensChoice.value}
                  tabIndex={0}
                  data-value={choice.value}
                  onClick={() => {
                    setOpens(choice.value);
                    setOpensListOpen(false);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setOpens(choice.value);
                      setOpensListOpen(false);
                    }
                  }}
                  className={`px-3 py-1.5 cursor-pointer hover:bg-blue-50 ${
                    choice.value === opensChoice.value ? 'bg-blue-50 font-medium' : ''
                  } ${choice.value === NEW_DIAGRAM ? 'border-t border-gray-100 text-blue-700' : ''}`}
                >
                  {choice.name}
                </li>
              ))}
            </ul>
          )}
          {opensChoice.value === NEW_DIAGRAM && (
            <input
              data-testid="new-diagram-name"
              aria-label="New diagram's name"
              className="border border-gray-300 rounded px-3 py-1.5 text-sm"
              value={newNameEdited ? newName : label}
              onChange={e => {
                setNewName(e.target.value);
                setNewNameEdited(true);
              }}
              placeholder="Name of the new diagram"
            />
          )}
        </div>
        </div>

        <div className="flex gap-2 justify-end border-t px-6 py-4 shrink-0">
          <button onClick={onCancel} className="px-4 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!canSave}
            className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
