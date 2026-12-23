// @ts-nocheck
/**
 * @file Left pane of /Notes — the note list, Apple Notes style. Pure
 * presentation: sorting, filtering and selection all live in the page.
 *
 * Notes carry no tags, priority or pin, so there is nothing to group by
 * and no sort to choose: most-recently-edited first is the whole
 * ordering. Search and New note live in the page header with every other
 * nav's, so this pane is only the list.
 */
import { useCallback, useRef } from "react";
import { CalendarClock, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { useSwipeToDelete } from "@/hooks/useSwipeToDelete";
import { cn } from "@/lib/utils";
import { activeSchedule, schedulePreview } from "@/lib/schedule";
import { NoteRowsPlaceholder } from "@/components/ui/placeholders";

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
 * How far along a note's cloud floats, 0 to 9 percent. The note's own, not
 * its place in the list: when one is deleted the others only move up.
 * @param {string} id
 */
function driftOf(id) {
  let sum = 0;
  for (const letter of String(id)) sum = (sum * 31 + letter.charCodeAt(0)) % 997;
  return (sum % 4) * 3;
}

/**
 * One row. Its own component because the swipe gesture is a hook and
 * hooks can't live in a loop — and because the swipe is the SAME hook
 * the task cards use, so the feel and the red reveal match exactly.
 */
function NoteRow({ note, active, onSelect, onDelete }) {
  // One function for the row's life, so a drag isn't dropped when the list
  // is drawn again under it.
  const latest = useRef(() => {});
  latest.current = () => onDelete(note);
  const remove = useCallback(() => latest.current(), []);
  const { ref, swipeX, swiping, willDelete, didSwipeRef } = useSwipeToDelete({ onDelete: remove });
  const drift = driftOf(note.id);

  return (
    <li className="group relative" style={{ marginLeft: `${drift}%`, marginRight: `${9 - drift}%` }}>
      {/* Red reveal behind the row, same treatment as a task card. */}
      {swiping && Math.abs(swipeX) > 20 && (
        <div
          className={cn(
            "absolute inset-0 rounded-[1.6rem] flex items-center px-5 pointer-events-none z-0 transition-colors duration-100",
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
          // A note has no date, so it is a cloud. The open one is ringed,
          // but only beside the note itself: on a phone the list shows
          // alone, no note is open, and a marked row would say one was.
          "cloud relative z-10 w-full select-none rounded-[1.6rem] px-5 pb-3 pt-3 text-left transition-shadow",
          swiping ? "cursor-grabbing" : "cursor-pointer",
          active
            ? "sm:shadow-[0_0_0_2.5px_var(--chosen)]"
            : "shadow-[0_5px_14px_rgb(3_27_33/0.07)] hover:shadow-[0_0_0_1.5px_var(--chosen)]"
        )}
        style={
          swiping
            ? { transform: `translateX(${swipeX}px)`, transition: "none" }
            : { transform: "translateX(0)", transition: "transform 0.2s ease" }
        }
      >
        <p
          className={cn(
            "truncate text-[17px] tracking-[-0.01em] sm:text-[16px]",
            active ? "font-medium sm:font-semibold" : "font-medium",
            note.title?.trim() ? "text-ink-900 dark:text-ink-100" : "text-ink-400 dark:text-ink-500"
          )}
        >
          {note.title?.trim() || "New note"}
        </p>
        <p
          className={cn(
            "flex items-center gap-1 truncate text-[13px] text-ink-500 dark:text-ink-400"
          )}
        >
          {activeSchedule(note) && <CalendarClock aria-label="Schedule" className="h-3 w-3 shrink-0" />}
          <span className="truncate">{previewOf(note)}</span>
        </p>
        <p
          className={cn(
            "mt-0.5 text-[11px] text-ink-400 dark:text-ink-500"
          )}
        >
          {note.updated_date ? formatDistanceToNow(new Date(note.updated_date), { addSuffix: true }) : ""}
        </p>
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
          className="absolute right-2.5 top-2.5 z-20 hidden h-8 w-8 items-center justify-center rounded-full bg-surface-card text-ink-500 opacity-0 transition-opacity hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:text-ink-300 dark:hover:text-red-400 [@media(hover:hover)]:flex"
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
}) {
  return (
    <aside className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-[var(--gutter)] pb-24 pt-3">
        {isLoading ? (
          <NoteRowsPlaceholder />
        ) : notes.length === 0 ? (
          <p className="cloud relative mt-7 w-fit rounded-[1.6rem] px-5 py-3 text-[15px] font-medium">
            {search ? "Nothing matches." : "A quiet page. Write anything."}
          </p>
        ) : (
          <ul className="space-y-5 pt-3 sm:space-y-[1.15rem]">
            {notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                active={note.id === activeId}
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
