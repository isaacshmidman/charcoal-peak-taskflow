// @ts-nocheck
/**
 * @file The left page of the journal: what is in it. Each page has its
 * stamp, its name (its first words, when it has no title) and how it begins,
 * under headings that fold away: pinned ones first, then by when they were
 * last written. The keys that go down a list of tasks go down this one too
 * (lib/row-keys.js). While searching, a row shows the words
 * around what was found, marked. A row's menu (its dots, or a right-press)
 * pins, chooses or deletes it; holding or Shift-pressing chooses, as with
 * tasks. The list ends by saying how many there are. Pure presentation:
 * ordering, filtering and selection all live in pages/Notes.jsx.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CalendarClock, Check, ListChecks, MoreHorizontal, Pin, PinOff, Trash2, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import PointMenu, { usePointMenu } from "@/components/PointMenu";
import { useHold } from "@/hooks/useHold";
import { useSwipeToDelete } from "@/hooks/useSwipeToDelete";
import { cn } from "@/lib/utils";
import { activeSchedule } from "@/lib/schedule";
import { NOTE_SHOWS, foundAround, previewOf, tagShown } from "@/lib/note-list";
import { noteName } from "@/lib/note-name";
import { CHOOSE_EVENT, keepMark } from "@/lib/row-keys";
import { isMacLike } from "@/lib/shortcuts";
import ListHeading from "@/components/tasks/ListHeading";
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
function NoteRow({ note, active, metres, search, shown, onSelect, onDelete, onPin, onChoose, onDeleteChosen, choosing, chosen }) {
  // One function for the row's life, so a drag isn't dropped when the list
  // is drawn again under it.
  const latest = useRef(() => {});
  latest.current = () => onDelete(note);
  const remove = useCallback(() => latest.current(), []);
  const { ref, swipeX, swiping, willDelete, didSwipeRef } = useSwipeToDelete({ onDelete: remove, enabled: !choosing });
  const hold = useHold(onChoose && !choosing ? () => { if (!didSwipeRef.current) onChoose(note); } : null);
  const menu = usePointMenu();
  const title = noteName(note, "");
  const name = title || "this note";
  // Shift X, on the row the keyboard has marked.
  const item = useRef(null);
  const choose = useRef(() => {});
  choose.current = () => onChoose?.(note);
  useEffect(() => {
    const row = item.current;
    const pick = () => choose.current();
    row?.addEventListener(CHOOSE_EVENT, pick);
    return () => row?.removeEventListener(CHOOSE_EVENT, pick);
  }, []);
  const place = useCallback((row) => { item.current = row; keepMark(row); }, []);
  const begun = useMemo(() => new Date(note.created_date || note.updated_date || Date.now()), [note.created_date, note.updated_date]);
  const preview = foundAround(note, search || "") || previewOf(note);

  return (
    <li
      ref={place}
      // A list that is put away takes no keys.
      data-row-id={shown ? note.id : undefined}
      // "." asks the row itself for its menu; a right-press is the button's.
      onContextMenu={(e) => { if (e.target === e.currentTarget) menu.onContextMenu(e); }}
      className="group relative border-b border-border-hairline [&[data-marked]>button:first-of-type]:bg-[var(--selected)]"
    >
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
        data-row-title
        onKeyDown={(e) => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          // A marked row is left to the list's keys, which go on to the next.
          const listKey = e.key === "Delete" || isMacLike();
          if (listKey && !choosing && e.currentTarget.closest("[data-marked]")) return;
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
              title ? "text-ink-900 dark:text-ink-100" : "text-ink-400"
            )}
          >
            {title ? <Marked text={title} search={search} /> : "New note"}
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
            data-row-delete
            onClick={remove}
            className={cn(corner, "bottom-1 hover:text-red-600 dark:hover:text-red-400")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
      <PointMenu menu={menu} label={title || "New note"}>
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
  sections,
  folded,
  onFold,
}) {
  // A phone puts the list away while a note is open, and the browser forgets
  // how far down it was: it is remembered here.
  const scroller = useRef(null);
  const at = useRef(0);
  useLayoutEffect(() => {
    if (shown && scroller.current) scroller.current.scrollTop = at.current;
  }, [shown]);

  const list = (some, label) => (
    <ul className="border-t border-border-hairline" aria-label={label || undefined}>
      {some.map((note) => (
        <NoteRow
          key={note.id}
          note={note}
          active={note.id === activeId}
          metres={metresOn?.(toDateStr(new Date(note.created_date || 0)))}
          search={search}
          shown={shown}
          onSelect={onSelect}
          onDelete={onDelete}
          onPin={onPin}
          onDeleteChosen={onDeleteChosen}
          {...picked?.rowProps(note)}
        />
      ))}
    </ul>
  );

  const tag = tagShown(show);
  const filter = tag
    ? { empty: "No notes have this tag." }
    : NOTE_SHOWS.find((one) => one.id === show && one.id !== "all");

  return (
    <aside className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={(e) => { if (shown) at.current = e.currentTarget.scrollTop; }}
        data-testid="note-list"
        // While choosing, the bar stands over the foot of the list.
        className={cn("journal-list min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-[var(--page-pad)] pt-1", picked?.active ? "pb-44" : "pb-24 sm:pb-8")}
      >
        {tag ? (
          // The tag is the list's heading: pressing it away shows every note.
          <h2 className="px-1 pb-1" data-testid="note-showing">
            <button
              type="button"
              onClick={onShowAll}
              aria-label={`Only notes tagged ${tag}. Show all notes`}
              title="Show all notes"
              className="flex min-h-9 max-w-full items-center gap-1.5 rounded-lg bg-ink-900/5 px-2.5 text-[15px] font-semibold text-ink-900 hover:bg-ink-900/10 dark:bg-white/10 dark:text-ink-100 dark:hover:bg-white/15 [@media(pointer:coarse)]:min-h-11"
            >
              <span className="truncate">{tag}</span>
              <X aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-500 dark:text-ink-400" />
            </button>
          </h2>
        ) : filter && (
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
        ) : (
          (sections || [{ key: "", label: "", notes }]).map(({ key, label, notes: under }) => {
            if (!label) return <div key="all">{list(under)}</div>;
            // A search looks inside the folded ones too.
            const closed = !search && !!folded?.has(key);
            return (
              <div key={key}>
                <ListHeading label={label} count={under.length} folded={closed} onFold={() => onFold?.(key)} />
                {!closed && list(under, label)}
              </div>
            );
          })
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
