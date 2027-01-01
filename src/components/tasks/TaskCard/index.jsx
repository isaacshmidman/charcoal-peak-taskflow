// @ts-nocheck
/**
 * @file Main TaskCard component — frame, swipe handlers, completion
 * button, date popover, recurrence badge, edit/delete. Two children
 * sub-components: TagsRow (desktop tag chips) and SubtaskList
 * (expandable subtask checklist with its own state).
 *
 * A press anywhere that isn't a control opens the task. On a touch screen a
 * swipe right finishes and left deletes; with a mouse there is a Delete
 * button. `onChoose` lets the row be picked along with others: Shift-press,
 * a hold on a phone, or Shift+X with the keyboard (lib/row-keys.js). A
 * right-press opens a small menu (RowMenu.jsx).
 *
 * The date is at the row's far edge; the buttons that come up under the
 * pointer sit before everything else there, in room that is always theirs.
 * Where the page or the heading already says the day (`dayKnown`), a row
 * leaves it out: its time, or only a calendar sign under the pointer.
 *
 * Choosing, the tick box is a choosing box and neighbours that are chosen
 * are one shape (rows.css). A row that leaves fades, then its room closes
 * (rowLeave.js), so the list must not use "popLayout".
 */
import React, { forwardRef, useEffect, useRef, useState } from "react";
import { useSwipeToDelete } from "@/hooks/useSwipeToDelete";
import { motion } from "framer-motion";
import { Checkbox } from "@/components/ui/checkbox";
import { AlignLeft, Calendar, Check, Repeat, Trash2 } from "lucide-react";
import RowDatePopover from "@/components/tasks/RowDatePopover";
import { useHold } from "@/hooks/useHold";
import { usePref } from "@/lib/device-prefs";
import { CHOOSE_EVENT } from "@/lib/row-keys";
import { cn } from "@/lib/utils";
import ClimbIt from "@/components/tasks/ClimbIt";
import Flag, { FlaggedTitle } from "@/components/tasks/Flag";
import FoundIn from "@/components/search/FoundIn";
import { dayLabel, dayTimeLabel, lateLabel } from "@/lib/dates";
import { sayTime } from "@/lib/clock";
import NavTip from "@/components/nav/NavTip";
import { usePassed } from "@/hooks/usePassed";
import { flaggedPriority } from "@/lib/everyday-priority";
import { keepMark } from "@/lib/row-keys";
import TagsRow from "./TagsRow.jsx";
import RowTitle from "./RowTitle.jsx";
import RowMenu from "./RowMenu.jsx";
import RowFiles from "./RowFiles.jsx";
import { useRowMenu } from "./useRowMenu";
import { descriptionLines } from "./descriptionLines";
import SubtaskList from "./SubtaskList.jsx";
import TrailLine, { swayAt } from "./TrailLine.jsx";
import { rowLeaves, rowStays } from "./rowLeave";
import { useClipped } from "./useClipped";
import "./rows.css";

const parseDateLocal = (str) => new Date(str + "T00:00:00");

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function buildRecurrenceShortLabel(task) {
  if (task.task_type !== "recurring" || !task.recurrence || task.recurrence === "none") return null;
  if (task.recurrence === "custom_days" && task.recurrence_days?.length) {
    return task.recurrence_days.map((d) => DAY_LABELS[d]).join(", ");
  }
  const labels = {
    daily: "Daily",
    weekdays: "Weekdays",
    weekly: "Weekly",
    biweekly: "Biweekly",
    monthly: "Monthly",
    quarterly: "Quarterly",
    yearly: "Yearly",
  };
  return labels[task.recurrence] || "Repeat";
}

// forwardRef is required, not decorative: the task lists render these
// inside <AnimatePresence mode="popLayout">, and popLayout measures an
// exiting child through a ref so it can hold the child's box while it
// animates out. Without a forwarded ref React warns and framer measures
// nothing, so a removed card collapses instantly and the rest of the list
// jumps up rather than sliding.
/** @type {import("react").ForwardRefExoticComponent<any>} */
const TaskCard = forwardRef(function TaskCard({
  task, priorities, subtasks = [],
  onToggleDone, onEdit, onDelete, onAddSubtask,
  onUpdate, onEditSubtask, onReorderSubtasks,
  // On a page of finished tasks, being finished is not worth striking out.
  settled = false,
  // There the date is the day it was finished: { label, title }.
  finished,
  // Its place on the path, in a list that is one (TrailLine.jsx).
  trail,
  onAddPart, onChoose, choosing = false, chosen = false,
  // The page or the heading over the row says its day already.
  dayKnown = false,
  // On one tag's page, that tag.
  hideTag,
}, ref) {
  const close = usePref("rows") === "close";
  const [optimisticDone, setOptimisticDone] = useState(false);
  const [optimisticUndone, setOptimisticUndone] = useState(false);
  // Reset optimistic state whenever the server/cache status changes
  useEffect(() => {
    setOptimisticDone(false);
    setOptimisticUndone(false);
  }, [task.id, task.status, task.due_date, task.completed_at]);

  const isDone = (task.status === "done" || optimisticDone) && !optimisticUndone;
  // The everyday priority has no flag.
  const priority = flaggedPriority(priorities, task.priority_id);
  const preview = descriptionLines(task.description);
  // The flag follows the title's last word, unless the title is cut short.
  const titleRef = useRef(null);
  const clipped = useClipped(titleRef, !!priority, task.title);

  // A second press within a ticked row's beat takes the tick back.
  const handleToggle = () => {
    if (task.status !== "done") setOptimisticDone((was) => !was);
    else setOptimisticUndone((was) => !was);
    onToggleDone(task);
  };

  // Swipe-to-delete lives in useSwipeToDelete so the note rows use the
  // very same gesture — direction lock, thresholds and all — rather than
  // a second copy of it.
  const {
    ref: cardRef,
    swipeX,
    swiping,
    willDelete,
    didSwipeRef: didSwipe,
  } = useSwipeToDelete({ onDelete: () => onDelete(task), onRight: () => { if (!isDone) handleToggle(); }, mouse: false, enabled: !choosing });

  const hold = useHold(onChoose && !choosing ? () => { if (!didSwipe.current) onChoose(task); } : null);

  // Shift+X on the focused row (lib/row-keys.js).
  const chooseRef = useRef(null);
  chooseRef.current = onChoose ? () => onChoose(task) : null;
  useEffect(() => {
    const el = cardRef.current;
    const heard = () => chooseRef.current?.();
    el?.addEventListener(CHOOSE_EVENT, heard);
    return () => el?.removeEventListener(CHOOSE_EVENT, heard);
  }, [cardRef]);

  const rowMenu = useRowMenu({ held: !!onChoose });
  // The marked row, drawn again somewhere else, is still the marked one.
  useEffect(() => { keepMark(cardRef.current); }, [cardRef]);

  // Choosing, any press on the row picks it; so does a Shift-press at any time.
  const pickInstead = (e) => {
    // Pop-ups are not inside the row, though their presses pass through here.
    if (!e.currentTarget.contains(e.target)) return;
    // The press that ends a hold has already had its say.
    const held = hold.swallow();
    if (!held && !(onChoose && (choosing || e.shiftKey))) return;
    e.preventDefault();
    e.stopPropagation();
    if (!held) onChoose(task, { range: e.shiftKey });
  };

  const openFromRow = (e) => {
    if (!e.currentTarget.contains(e.target) || didSwipe.current) return;
    if (e.target.closest("button, a, input, textarea, select, label")) return;
    onEdit(task);
  };

  const recurrenceLabel = buildRecurrenceShortLabel(task);

  // Overdue: has a due_date, not done, and date is in the past (before today)
  const isOverdue = !isDone && task.due_date && parseDateLocal(task.due_date) < new Date(new Date().setHours(0,0,0,0));

  // Date display: show time if task has task_time
  // The day as a person would say it (Today, Tomorrow, Wed, Nov 23), then the time.
  const dateDisplay = dayTimeLabel(task.due_date, task.task_time) || null;
  const passed = usePassed(task.due_date, task.task_time) && !isDone;
  const day = dayLabel(task.due_date);
  const unsaid = dayKnown && (day === "Today" || day === "Tomorrow");
  const dateText = unsaid ? (task.task_time ? sayTime(task.task_time) : "") : dateDisplay;

  return (
    <motion.div
      // layout="position", NOT bare `layout`: position-only FLIP keeps
      // the nice slide-into-place when the list reflows, but never
      // scale-animates the card's own SIZE changes. Bare `layout`
      // implements size animation with scaleY transforms, which
      // visibly squashes/stretches the card's text whenever its height
      // changes at a render boundary (e.g. the subtask section
      // unmounting). Size changes now come from CSS transitions inside
      // SubtaskList, so they're smooth without framer's involvement.
      layout="position"
      ref={ref}
      // No mount animation: rows render where they belong instead of
      // sliding up as a list loads. `exit` still plays on delete.
      initial={false}
      animate={rowStays}
      exit={rowLeaves()}
      className="relative"
      data-row-wrap
      data-testid={`task-card-${task.id}`}
      data-task-title={task.title || ""}
    >
      {/* What letting go will do, seen behind the row as it is pulled. */}
      {swiping && Math.abs(swipeX) > 20 && (swipeX < 0 || !isDone) && (
        <div
          data-testid={swipeX > 0 ? "swipe-done" : "swipe-delete"}
          className={cn(
            "absolute inset-0 flex items-center px-5 pointer-events-none z-0 transition-colors duration-100",
            swipeX > 0
              ? cn("justify-start", willDelete ? "bg-sun-400 text-ink-900" : "bg-sun-100 text-sun-700 dark:bg-night-high dark:text-sun-300")
              : cn("justify-end", willDelete ? "bg-red-500 text-white" : "bg-red-100 text-red-400 dark:bg-night-danger")
          )}
        >
          {swipeX > 0 ? <Check className="w-5 h-5" strokeWidth={3} /> : <Trash2 className="w-5 h-5" />}
        </div>
      )}
      <div
        ref={cardRef}
        className={cn(
          // A row in a .ds-list: the list draws the frame and the dividers.
          "group bg-surface-card transition-colors hover:bg-ink-50 dark:hover:bg-night-raised flex overflow-hidden relative z-10 select-none cursor-pointer",
          // The browser's own focus is ringed; the row marked with j and k is filled.
          "[&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-2 [&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-inset [&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-ring",
          "data-[marked]:rounded-xl data-[marked]:!bg-selected",
          // Lit while its calendar is open.
          "[&:has([data-row-date][data-state=open])]:!bg-selected",
          chosen && "!bg-selected",
          isDone && !settled && "opacity-60"
        )}
        style={swiping ? { transform: `translateX(${swipeX}px)`, transition: "none" } : { transform: "translateX(0)", transition: "transform 0.2s ease" }}
        data-row-id={task.id}
        data-chosen={chosen || undefined}
        onClickCapture={pickInstead}
        onClick={openFromRow}
        onMouseDown={(e) => { if (e.shiftKey && onChoose) e.preventDefault(); }}
        {...hold.handlers}
        onContextMenu={(e) => {
          hold.handlers.onContextMenu(e);
          if (!e.isDefaultPrevented() && !choosing) rowMenu.onContextMenu(e);
        }}
      >
        {trail !== undefined && <TrailLine index={trail} />}
        <div className="flex-1 min-w-0">
          <div className={cn(
            // The date ends where the page does; for a finger it keeps the box's own inset.
            "flex items-center gap-3 pl-1 [.land_&]:pl-0 [@media(pointer:coarse)]:pr-1.5",
            close ? "py-0.5" : "py-2 sm:py-1.5",
            // Room beside the box for a finger. Not on the path, which is drawn to the box.
            trail === undefined && "[@media(pointer:coarse)]:!pl-2.5"
          )}>
            {/* Completion button — the origin of the DS ink-fill Checkbox,
                now rendered through it. onClick's stopPropagation +
                preventDefault run BEFORE the toggle (swipe-row hygiene,
                composed by the primitive, never suppresses the check). */}
            <Checkbox
              size="task"
              checked={choosing ? chosen : isDone && !optimisticUndone}
              onPointerDown={(e) => { e.stopPropagation(); }}
              onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}
              onCheckedChange={handleToggle}
              data-testid={`task-toggle-${task.id}`}
              data-row-check
              aria-label={choosing ? `Choose ${task.title}` : isDone ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
              className={cn(
                // The titles keep to one line down the page; only the boxes wander.
                trail !== undefined && "max-lg:ml-[var(--sway)] max-lg:mr-[calc(16px-var(--sway))]",
                trail !== undefined && !choosing && !(isDone && !optimisticUndone) && "max-lg:bg-surface-card",
                // A square box of ink, so it can't be read as done.
                choosing && "rounded-[5px]",
                choosing && (chosen ? "border-chosen bg-chosen text-chosen-foreground dark:border-chosen" : "bg-surface-card")
              )}
              style={trail === undefined ? undefined : { "--sway": `${swayAt(trail)}px` }}
            />

            {/* Title: a button, so the keyboard can open the task too. */}
            {/* It keeps half the row, however much stands at the end of it. */}
            <div className={cn("flex flex-1 min-w-0 items-center gap-2 sm:min-w-[50%]", close ? "py-0.5" : "py-1")}>
              <h3 ref={titleRef} className={cn(
                "min-w-0 text-[16px] sm:text-[15px] font-medium text-ink-900 dark:text-ink-100 [.land_&]:text-[17px]",
                isDone && !settled && "line-through opacity-50"
              )}>
                <RowTitle
                  title={task.title || ""}
                  verb={choosing ? "Choose" : "Edit"}
                  pressed={choosing ? chosen : undefined}
                  onOpen={() => { if (!didSwipe.current) onEdit(task); }}
                  // Two lines on a phone, one from there up; the whole of it on hover.
                  className="line-clamp-2 sm:line-clamp-1"
                  after={clipped ? null : <Flag priority={priority} className="ml-1.5" silent />}
                  plain={clipped || !priority ? null : <FlaggedTitle title={task.title || ""} priority={priority} silent />}
                />
              </h3>
              {/* Said beside the title's button, whose name is the title alone. */}
              {!clipped && priority?.name && <span className="sr-only">{priority.name} priority</span>}
              {clipped && <Flag priority={priority} className={isDone && !settled ? "opacity-50" : undefined} />}
            </div>

            {/* Right side meta */}
            <div className="ml-1 flex min-w-0 items-center justify-end gap-2">
              {/* These two first, so they come up in their own room and nothing
                  moves. On a phone climbing is in the task itself. */}
              {/* Each says what it is beside itself: the row clips what would hang below. */}
              <NavTip label="Climb it, with a timer" side="left" className={cn("max-sm:hidden [&:not(:has(a))]:hidden", choosing && "invisible")}>
                <ClimbIt task={task} tip={false} className="h-7 w-7 rounded-md text-ink-500 opacity-0 transition-opacity hover:bg-selected hover:text-ink-900 focus-visible:opacity-100 group-hover:opacity-100 dark:text-ink-300 dark:hover:text-ink-50" />
              </NavTip>
              {/* A finger swipes; a pointer or the keyboard has this. */}
              {onDelete && (
                <NavTip label="Delete" side="left" className={cn("[@media(hover:none)]:hidden", choosing && "invisible")}>
                <button
                  type="button"
                  data-row-delete
                  aria-label={`Delete ${task.title}`}
                  onClick={(e) => { e.stopPropagation(); onDelete(task); }}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 opacity-0 transition-opacity hover:bg-selected hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:text-ink-300 dark:hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                </NavTip>
              )}

              {/* Tags — desktop only */}
              <TagsRow tags={task.tags} hide={hideTag} />

              {/* Recurrence badge/dot */}
              {recurrenceLabel && (
                <RecurrenceBadge label={recurrenceLabel} />
              )}

              {/* Description indicator. A description is otherwise
                  invisible until the task is opened; pointing at this shows
                  its first lines. */}
              {preview && (
                <span
                  className="inline-flex shrink-0 items-center px-1 py-1.5 text-ink-400 dark:text-ink-500"
                  title={preview}
                  aria-label="Has a description"
                  data-testid={`task-has-description-${task.id}`}
                >
                  <AlignLeft className="w-3 h-3" />
                </span>
              )}

              {/* Its files: the count the server keeps (backend/attachments.js). */}
              {task.attachment_count > 0 && <RowFiles task={task} />}

              {/* Due date — inline popover */}
              {finished ? (
                <span className="shrink-0 py-0.5 pl-1.5 pr-1 text-xs tabular-nums text-ink-500 dark:text-ink-400" title={finished.title}>{finished.label}</span>
              ) : <RowDatePopover value={task.due_date || ""} onChange={(next) => onUpdate?.(task, { due_date: next })}>
                {task.due_date ? (
                  <button
                    type="button"
                    data-row-date
                    aria-label={unsaid ? `Change the date (${day}${dateText ? `, ${passed ? "was " : ""}${dateText}` : ""})` : undefined}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      "flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md py-0.5 pl-1.5 pr-1 text-xs tabular-nums transition-colors hover:bg-selected",
                      isOverdue ? "font-medium text-red-600 dark:text-red-400 [.land.dark_&]:text-sun-300"
                        : passed ? "font-medium text-sun-700 dark:text-sun-300" : "text-ink-500 dark:text-ink-400",
                      // Nothing to say but the day, which is said: the sign comes under the pointer.
                      !dateText && "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-data-[marked]:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-60"
                    )}
                  >
                    {passed && !unsaid && <span className="sr-only">was </span>}
                    {isOverdue ? lateLabel(task.due_date) : dateText || <Calendar className="w-3 h-3" aria-hidden="true" />}
                  </button>
                ) : (
                  <button type="button" data-row-date aria-label="Set a date"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 rounded-md py-0.5 pl-1.5 pr-1 text-xs text-ink-300 transition-colors hover:bg-selected hover:text-ink-500 dark:text-ink-600 dark:hover:text-ink-300"
                  >
                    <Calendar className="w-3 h-3" />
                  </button>
                )}
              </RowDatePopover>}
            </div>
          </div>

          {/* Why a search found it, when the title doesn't say. */}
          <FoundIn task={task} parts={subtasks} className="pb-1.5 pl-11 pr-3" />

          {/* Subtasks (toggle + list + add) */}
          <SubtaskList
            task={task}
            subtasks={subtasks}
            didSwipeRef={didSwipe}
            onToggleDone={onToggleDone}
            onEdit={onEdit}
            onEditSubtask={onEditSubtask}
            onDelete={onDelete}
            onReorderSubtasks={onReorderSubtasks}
            onAddSubtask={onAddSubtask}
            onAddPart={onAddPart}
            trail={trail !== undefined}
          />
        </div>
      </div>
      {rowMenu.used && (
        <RowMenu
          menu={rowMenu.menu}
          task={task}
          done={isDone}
          onOpen={onEdit}
          onToggle={handleToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onChoose={onChoose}
        />
      )}
    </motion.div>
  );
});

export default TaskCard;

// A repeating task says how often in plain small text, behind a repeat
// mark. On the narrowest phones only the mark shows.
function RecurrenceBadge({ label }) {
  return (
    <span className="inline-flex min-w-0 max-w-[240px] items-center gap-1 text-xs text-ink-500 dark:text-ink-400" title={label}>
      <Repeat className="w-3 h-3 shrink-0" />
      <span className="hidden xs:inline truncate">{label}</span>
    </span>
  );
}
