// @ts-nocheck
/**
 * @file The left page of the journal: what is in it. Each page has its
 * stamp, its name as it was written, and how it begins; pinned ones come
 * first, under their own heading. While searching, a row shows the words
 * around what was found, marked. A row's menu (its dots, or a right-press)
 * pins, chooses or deletes it; holding or Shift-pressing chooses, as with
 * tasks. The list ends by saying how many there are. Pure presentation:
 * ordering, filtering and selection all live in pages/Notes.jsx.
 */
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { CalendarClock, Check, ListChecks, MoreHorizontal, Pin, PinOff, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import PointMenu, { usePointMenu } from "@/components/PointMenu";
import { useHold } from "@/hooks/useHold";
import { useSwipeToDelete } from "@/hooks/useSwipeToDelete";
import { cn } from "@/lib/utils";
import { activeSchedule } from "@/lib/schedule";
import { NOTE_SHOWS, foundAround, previewOf } from "@/lib/note-list";
import { NoteRowsPlaceholder } from "@/components/ui/placeholders";
import { toDateStr } from "@/lib/dates";
import Stamp from "./journal/Stamp";

/** The text with what was searched for marked in it. */
function Marked({ text, search }) {
  const q = search?.trim();
  if (!q) return text;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  // Split on a group, so every other part is a match.
  return parts.map((part, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-sun-400/35 text-inherit">{part}</mark> : part));
}

/**
 * One row. Its own component because the swipe gesture is a hook and
 * hooks can't live in a loop — and because the swipe is the SAME hook
 * the task cards use, so the feel and the red reveal match exactly.
 */
function NoteRow({ note, active, metres, search, onSelect, onDelete, onPin, onChoose, onDeleteChosen, choosing, chosen }) {
  // One function for the row's life, so a drag isn't dropped when the list
  // is drawn again under it.
  const latest = useRef(() => {});
  latest.current = () => onDelete(note);
  const remove = useCallback(() => latest.current(), []);
  const { ref, swipeX, swiping, willDelete, didSwipeRef } = useSwipeToDelete({ onDelete: remove, enabled: !choosing });
  const hold = useHold(onChoose && !choosing ? () => { if (!didSwipeRef.current) onChoose(note); } : null);
  const menu = usePointMenu();
  const name = note.title?.trim() || "this note";
  const begun = useMemo(() => new Date(note.created_date || note.updated_date || Date.now()), [note.created_date, note.updated_date]);
  const preview = foundAround(note, search || "") || previewOf(note);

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
        // away never also opens it; nor does the press that ends a hold.
        onClick={(e) => {
          if (hold.swallow() || didSwipeRef.current) return;
          if (onChoose && (choosing || e.shiftKey)) onChoose(note, { range: e.shiftKey });
          else onSelect(note.id);
        }}
        {...hold.handlers}
        onContextMenu={(e) => {
          hold.handlers.onContextMenu(e);
          if (!e.defaultPrevented) menu.onContextMenu(e);
        }}
        // A Shift-press picks rows, not the words between them.
        onMouseDown={(e) => { if (e.shiftKey && onChoose) e.preventDefault(); }}
        aria-pressed={choosing ? chosen : undefined}
        data-testid={`note-row-${note.id}`}
        data-active={active ? "true" : undefined}
        onKeyDown={(e) => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          e.preventDefault();
          if (chosen) onDeleteChosen?.();
          else remove();
        }}
        className={cn(
          // The open page has a tab at the spine, but only beside the page
          // itself: on a phone the list shows alone, and a marked row would
          // say one was open.
          "relative z-10 flex w-full select-none items-center gap-3.5 rounded-lg py-2.5 pl-2 pr-9 text-left transition-colors [-webkit-touch-callout:none]",
          swiping ? "cursor-grabbing bg-surface-page" : "cursor-pointer",
          chosen && "bg-[var(--selected)]",
          active && !choosing
            ? "sm:bg-[var(--selected)] sm:after:absolute sm:after:-right-[var(--page-pad)] sm:after:top-1/2 sm:after:h-7 sm:after:w-[calc(var(--page-pad)-0.35rem)] sm:after:-translate-y-1/2 sm:after:rounded-l-[5px] sm:after:bg-[var(--flag)]"
            : "hover:bg-[var(--selected)]"
        )}
        style={
          swiping
            ? { transform: `translateX(${swipeX}px)`, transition: "none" }
            : { transform: "translateX(0)", transition: "transform 0.2s ease" }
        }
      >
        <span className="relative shrink-0">
          <Stamp at={begun} metres={metres} className="h-[52px] w-[43px] -rotate-1 group-even:rotate-[1.5deg]" />
          {/* Over the stamp, so nothing moves when choosing starts. */}
          {choosing && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-0 m-auto flex h-6 w-6 items-center justify-center rounded-full border-2",
                chosen ? "border-ink-900 bg-ink-900 text-white dark:border-ink-100 dark:bg-ink-100 dark:text-ink-900" : "border-ink-500 bg-surface-card dark:border-ink-300"
              )}
            >
              {chosen && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "by-hand block truncate text-[19px] leading-[1.45]",
              active && "sm:font-bold",
              note.title?.trim() ? "text-ink-900 dark:text-ink-100" : "text-ink-400"
            )}
          >
            {note.title?.trim() ? <Marked text={note.title.trim()} search={search} /> : "New note"}
          </span>
          {(preview || activeSchedule(note)) && (
            <span className="flex items-center gap-1 truncate text-[13px] leading-snug text-ink-500 dark:text-ink-400">
              {activeSchedule(note) && <CalendarClock aria-label="Schedule" className="h-3 w-3 shrink-0" />}
              <span className="truncate"><Marked text={preview} search={search} /></span>
            </span>
          )}
          <span className="mt-px block truncate text-[11px] text-ink-400 dark:text-ink-500">
            {note.updated_date ? formatDistanceToNow(new Date(note.updated_date), { addSuffix: true }) : ""}
            {note.tags?.length > 0 && <span className="ml-1.5">· {note.tags.join(", ")}</span>}
          </span>
        </span>
      </button>
      {/* For a mouse, which finds these sooner than a swipe or a hold. */}
      {!swiping && !choosing && (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`More for ${name}`}
            aria-haspopup="menu"
            title="More"
            data-testid={`note-menu-${note.id}`}
            onClick={menu.onContextMenu}
            className={cn(corner, "top-1 hover:text-ink-900 dark:hover:text-ink-100")}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Delete ${name}`}
            title="Delete"
            data-testid={`delete-note-${note.id}`}
            onClick={remove}
            className={cn(corner, "bottom-1 hover:text-red-600 dark:hover:text-red-400")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
      <PointMenu menu={menu} label={note.title?.trim() || "New note"}>
        <DropdownMenuItem onSelect={() => onSelect(note.id)}>Open</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onPin(note)} className="gap-2">
          {note.pinned ? <PinOff className="h-4 w-4" aria-hidden="true" /> : <Pin className="h-4 w-4" aria-hidden="true" />}
          {note.pinned ? "Unpin" : "Pin"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onChoose(note)} className="gap-2">
          <ListChecks className="h-4 w-4" aria-hidden="true" />
          Choose
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => remove()} className="gap-2 text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete
        </DropdownMenuItem>
      </PointMenu>
    </li>
  );
}

/** A button in a row's corner, there while the row is pointed at. */
const corner =
  "absolute right-1 z-20 hidden h-8 w-8 items-center justify-center rounded-full bg-surface-card text-ink-500 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 dark:text-ink-300 [@media(hover:hover)]:flex";

const heading = "px-2 pb-1 pt-2 text-[11px] font-medium text-ink-500 dark:text-ink-400";

export default function NoteSidebar({
  notes = [],
  activeId,
  onSelect,
  onDelete,
  search,
  isLoading,
  metresOn,
  shown = true,
  onPin,
  picked,
  onDeleteChosen,
  onWrite,
  show = "all",
  onShowAll,
}) {
  // A phone puts the list away while a note is open, and the browser forgets
  // how far down it was: it is remembered here.
  const scroller = useRef(null);
  const at = useRef(0);
  useLayoutEffect(() => {
    if (shown && scroller.current) scroller.current.scrollTop = at.current;
  }, [shown]);

  const pinned = notes.filter((note) => note.pinned);
  const others = notes.filter((note) => !note.pinned);
  const list = (some, label) => (
    <ul className="border-t border-border-hairline" aria-label={label}>
      {some.map((note) => (
        <NoteRow
          key={note.id}
          note={note}
          active={note.id === activeId}
          metres={metresOn?.(toDateStr(new Date(note.created_date || 0)))}
          search={search}
          onSelect={onSelect}
          onDelete={onDelete}
          onPin={onPin}
          onDeleteChosen={onDeleteChosen}
          {...picked?.rowProps(note)}
        />
      ))}
    </ul>
  );

  const filter = NOTE_SHOWS.find((one) => one.id === show && one.id !== "all");

  return (
    <aside className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={(e) => { if (shown) at.current = e.currentTarget.scrollTop; }}
        data-testid="note-list"
        // While choosing, the bar stands over the foot of the list.
        className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-[var(--page-pad)] pt-1", picked?.active ? "pb-44" : "pb-24 sm:pb-8")}
      >
        {filter && (
          <p className="flex items-center justify-between gap-2 px-2 pb-1 text-[13px] text-ink-500 dark:text-ink-400" data-testid="note-showing">
            <span className="truncate">{filter.banner}</span>
            <button type="button" onClick={onShowAll} className="min-h-8 shrink-0 font-semibold underline underline-offset-4 [@media(pointer:coarse)]:min-h-11">
              Show all
            </button>
          </p>
        )}
        {isLoading ? (
          <NoteRowsPlaceholder />
        ) : notes.length === 0 ? (
          <div className="px-2 pt-6">
            <p className="by-hand text-xl text-ink-500 dark:text-ink-400">
              {search ? "Nothing matches." : filter ? filter.empty : "Nothing in it yet."}
            </p>
            {!search && !filter && onWrite && (
              <Button type="button" variant="outline" className="mt-3 h-11" data-testid="first-note" onClick={onWrite}>
                Write the first page
              </Button>
            )}
          </div>
        ) : pinned.length === 0 ? (
          list(others)
        ) : show === "pinned" ? (
          list(pinned, "Pinned")
        ) : (
          <>
            <h2 className={heading}>Pinned</h2>
            {list(pinned, "Pinned")}
            {others.length > 0 && (
              <>
                <h2 className={cn(heading, "pt-4")}>Others</h2>
                {list(others, "Others")}
              </>
            )}
          </>
        )}
        {!isLoading && notes.length > 0 && (
          <p className="pt-4 text-center text-[13px] text-ink-500 dark:text-ink-400" data-testid="note-total">
            {notes.length.toLocaleString()} note{notes.length === 1 ? "" : "s"}
          </p>
        )}
      </div>
    </aside>
  );
}
