'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

// Prev / Next as arrows in the map's door-glyph style (Dec 11, soft-door-arrows):
// no border or fill, a notch larger and bolder than the 16 px / 2.25 glyphs.
// Their accessible names stay "Prev" and "Next"; the title names the neighbour.
const STEP_ARROW_CLASS =
  'p-1 mx-1 rounded-md bg-transparent border-0 text-gray-700 opacity-60 hover:opacity-100 hover:bg-gray-100 focus-visible:opacity-100 disabled:opacity-20 disabled:hover:bg-transparent leading-none';

/**
 * The reading surface (Dec 10): a compact card docked in the map area's
 * bottom-right corner, with no backdrop, that holds what the right-hand panel
 * held until now (About this waypoint, or About this link). The map stays
 * visible and clickable around it: clicking another waypoint swaps the card,
 * clicking empty canvas closes it, Escape or Close closes it, and closing
 * leaves the tour as it is. It opens small (header, type, label, and for a
 * tour stop its narrative) and grows downward as the reader opens the
 * Description, Notes and More sections (WaypointDetail.tsx), to at most 85 %
 * of the map area's height, scrolling inside after that.
 *
 * Replaced a centred 560 px modal over a faint backdrop the same day (Jon:
 * "the modal hides most of the diagram. it should open smaller, with
 * expanders to grow as needed for details and optional info").
 *
 * When the open waypoint is a stop of the active tour, the header reads
 * "Stop N of M" with Prev and Next, each titled with the neighbouring stop's
 * label. A door (a waypoint whose opensDiagramId names another diagram) gets
 * no row of its own: from Dec 10 (diagram-navigation) a second row under the
 * header read "Opens: <name>" with Open and, for a door that was a stop,
 * Continue in <name>; it went later the same day (feature-diagrams, third
 * round: "get rid of the second row that begins with--Opens:"). A
 * double-click on the door is the way down.
 */
export interface DialogStop {
  /** 1-based, for "Stop 2 of 5". */
  stepNumber: number;
  stepCount: number;
  /** The neighbouring stops' labels; null at the ends. */
  prevLabel: string | null;
  nextLabel: string | null;
  onPrev: () => void;
  onNext: () => void;
}

/** The card's width and inset, in CSS px (also used by the graph's step rule). */
export const CARD_WIDTH = 380;
export const CARD_INSET = 16;

interface WaypointDialogProps {
  /** The card's accessible name: the waypoint's label element (by id) or a plain label. */
  labelledBy?: string;
  ariaLabel?: string;
  stop: DialogStop | null;
  onClose: () => void;
  /**
   * While true, Escape leaves the card alone: another modal (the edit form,
   * the tour editor, a "Save your changes?" question) owns it.
   */
  escapeBlocked?: boolean;
  /** The card's element, for whoever needs its footprint (the graph's step rule). */
  cardRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

// Escape inside a text box belongs to that box (the in-place editors cancel
// their own edit on it).
function isTyping(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export default function WaypointDialog({ labelledBy, ariaLabel, stop, onClose, escapeBlocked, cardRef, children }: WaypointDialogProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const dialogRef = cardRef ?? ownRef;
  const closeRef = useRef<HTMLButtonElement>(null);

  // Focus starts on Close; on close it goes back to the map.
  useEffect(() => {
    closeRef.current?.focus();
    return () => {
      const map = document.querySelector<HTMLElement>('.react-flow__pane') ?? document.querySelector<HTMLElement>('.react-flow');
      map?.focus?.();
    };
  }, []);

  // Escape closes the card and nothing else. Capture phase on window, like
  // the Intro, the skills panel and the tour-description dialog, so none of
  // them sees it; but it yields to any other dialog on top (one of those, or
  // an alertdialog), to a text box, and to the modals the app names.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (escapeBlocked || isTyping()) return;
      const mine = dialogRef.current;
      const others = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).filter(
        el => el !== mine && !mine?.contains(el),
      );
      if (others.length > 0) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [escapeBlocked, onClose, dialogRef]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      data-testid="waypoint-dialog"
      // Docked bottom-right inside the map area (which is `isolate`), above the
      // canvas, its corner controls (z-10) and React Flow's own layers, under
      // the map's confirmation overlays (z-20) and the fixed z-40/z-50 modals.
      className="absolute z-[15] flex flex-col overflow-hidden text-left bg-white rounded-xl shadow-2xl border border-gray-200 max-w-[calc(100vw-32px)]"
      style={{ right: CARD_INSET, bottom: CARD_INSET, width: CARD_WIDTH, maxHeight: '85%' }}
    >
      {/* A stop's card has a header row (1 of 3, ←, →, ×). Any other card has
          none: the × sits on the body's first line, beside the type chip or
          "About this link" (Dec 11, card-close-inline: "The X doesn't need to
          take up its own row"). */}
      {stop ? (
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 shrink-0 min-h-[2.5rem]">
          <>
            <span data-testid="dialog-stop-count" className="text-sm font-medium tabular-nums text-gray-700">
              {/* "Stop" is read, not shown: the badge on the map already says it. */}
              <span className="sr-only">Stop </span>
              {stop.stepNumber} of {stop.stepCount}
            </span>
            <button
              onClick={stop.onPrev}
              disabled={stop.prevLabel === null}
              title={stop.prevLabel ?? undefined}
              aria-label="Prev"
              data-testid="dialog-prev"
              className={STEP_ARROW_CLASS}
            >
              <ArrowLeft size={20} strokeWidth={2.75} aria-hidden />
            </button>
            <button
              onClick={stop.onNext}
              disabled={stop.nextLabel === null}
              title={stop.nextLabel ?? undefined}
              aria-label="Next"
              data-testid="dialog-next"
              className={STEP_ARROW_CLASS}
            >
              <ArrowRight size={20} strokeWidth={2.75} aria-hidden />
            </button>
          </>
        <button
          ref={closeRef}
          onClick={onClose}
          aria-label="Close"
          title="Close"
          className="ml-auto w-8 h-8 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900 text-xl leading-none"
        >
          ×
        </button>
      </div>
      ) : (
        <button
          ref={closeRef}
          onClick={onClose}
          aria-label="Close"
          title="Close"
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900 text-xl leading-none"
        >
          ×
        </button>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
    </div>
  );
}
