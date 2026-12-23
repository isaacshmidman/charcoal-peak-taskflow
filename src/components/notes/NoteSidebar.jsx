// @ts-nocheck
/**
 * @file The left page of the journal: what is in it. Each page has its
 * stamp, its name as it was written, and how it begins. Pure presentation:
 * sorting, filtering and selection all live in pages/Notes.jsx.
 *
 * Notes carry no tags, priority or pin, so there is nothing to group by
 * and no sort to choose: most-recently-edited first is the whole
 * ordering. Search and New note live in the page header with every other
 * nav's, so this pane is only the list.
 */
import { useCallback, useMemo, useRef } from "react";
import { CalendarClock, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { useSwipeToDelete } from "@/hooks/useSwipeToDelete";
import { cn } from "@/lib/utils";
import { activeSchedule, schedulePreview } from "@/lib/schedule";
import { NoteRowsPlaceholder } from "@/components/ui/placeholders";
import { toDateStr } from "@/lib/dates";
import Stamp from "./journal/Stamp";

/** First non-empty line of the body, for the preview row — or, for a schedule, its first slots. */
function previewOf(note) {
  const schedule = activeSchedule(note);
  if (schedule) return schedulePreview(schedule);
  const text = (note.content_text || "").trim();
  if (!text) return "No additional text";
  const firstLine = text.split("\n").find((line) => line.trim());
  return (firstLine || "").trim().slice(0, 120) || "No additional text";
}

/**
 * One row. Its own component because the swipe gesture is a hook and
 * hooks can't live in a loop — and because the swipe is the SAME hook
 * the task cards use, so the feel and the red reveal match exactly.
 */
function NoteRow({ note, active, metres, onSelect, onDelete }) {
  // One function for the row's life, so a drag isn't dropped when the list
  // is drawn again under it.
  const latest = useRef(() => {});
  latest.current = () => onDelete(note);
  const remove = useCallback(() => latest.current(), []);
  const { ref, swipeX, swiping, willDelete, didSwipeRef } = useSwipeToDelete({ onDelete: remove });
  const begun = useMemo(() => new Date(note.created_date || note.updated_date || Date.now()), [note.created_date, note.updated_date]);

  return (
    <li className="group relative border-b border-border-hairline">
      {/* Red reveal behind the row, same treatment as a task card. */}
      {swiping && Math.abs(swipeX) > 20 && (
        <div
          className={cn(
            "absolute inset-0 rounded-lg flex items-center px-5 pointer-events-none z-0 transition-colors duration-100",
            willDelete ? "bg-red-500" : "bg-red-100 dark:bg-night-danger",
            swipeX > 0 ? "justify-start" : "justify-end"
          )}
        >
          <Trash2 className={cn("w-4 h-4 transition-colors duration-100", willDelete ? "text-white" : "text-red-400")} />
        </div>
      )}
      <button
        ref={ref}
        type="button"
        // didSwipeRef distinguishes a swipe from a tap, so swiping a row
        // away never also opens it.
        onClick={() => { if (!didSwipeRef.current) onSelect(note.id); }}
        data-testid={`note-row-${note.id}`}
        data-active={active ? "true" : undefined}
        onKeyDown={(e) => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          e.preventDefault();
          remove();
        }}
        className={cn(
          // The open page has a tab at the spine, but only beside the page
          // itself: on a phone the list shows alone, and a marked row would
          // say one was open.
          "relative z-10 flex w-full select-none items-center gap-3.5 rounded-lg py-2.5 pl-2 pr-9 text-left transition-colors",
          swiping ? "cursor-grabbing bg-surface-page" : "cursor-pointer",
          active
            ? "sm:bg-[var(--selected)] sm:after:absolute sm:after:-right-[var(--page-pad)] sm:after:top-1/2 sm:after:h-7 sm:after:w-[calc(var(--page-pad)-0.35rem)] sm:after:-translate-y-1/2 sm:after:rounded-l-[5px] sm:after:bg-[var(--flag)]"
            : "hover:bg-[var(--selected)]"
        )}
        style={
          swiping
            ? { transform: `translateX(${swipeX}px)`, transition: "none" }
            : { transform: "translateX(0)", transition: "transform 0.2s ease" }
        }
      >
        <Stamp at={begun} metres={metres} className="h-[52px] w-[43px] shrink-0 -rotate-1 group-even:rotate-[1.5deg]" />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "by-hand block truncate text-[19px] leading-[1.45]",
              active && "sm:font-bold",
              note.title?.trim() ? "text-ink-900 dark:text-ink-100" : "text-ink-400"
            )}
          >
            {note.title?.trim() || "New note"}
          </span>
          <span className="flex items-center gap-1 truncate text-[13px] leading-snug text-ink-500 dark:text-ink-400">
            {activeSchedule(note) && <CalendarClock aria-label="Schedule" className="h-3 w-3 shrink-0" />}
            <span className="truncate">{previewOf(note)}</span>
          </span>
          <span className="mt-px block text-[11px] text-ink-400 dark:text-ink-500">
            {note.updated_date ? formatDistanceToNow(new Date(note.updated_date), { addSuffix: true }) : ""}
          </span>
        </span>
      </button>
      {/* For a mouse, which finds this sooner than the swipe. */}
      {!swiping && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Delete ${note.title?.trim() || "this note"}`}
          title="Delete"
          data-testid={`delete-note-${note.id}`}
          onClick={remove}
          className="absolute right-1 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-surface-card text-ink-500 opacity-0 transition-opacity hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:text-ink-300 dark:hover:text-red-400 [@media(hover:hover)]:flex"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

export default function NoteSidebar({
  notes = [],
  activeId,
  onSelect,
  onDelete,
  search,
  isLoading,
  metresOn,
}) {
  return (
    <aside className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-[var(--page-pad)] pb-24 pt-1 sm:pb-8">
        {isLoading ? (
          <NoteRowsPlaceholder />
        ) : notes.length === 0 ? (
          <p className="by-hand px-2 pt-6 text-xl text-ink-500 dark:text-ink-400">
            {search ? "Nothing matches." : "Nothing in it yet."}
          </p>
        ) : (
          <ul className="border-t border-border-hairline">
            {notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                active={note.id === activeId}
                metres={metresOn?.(toDateStr(new Date(note.created_date || 0)))}
                onSelect={onSelect}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
