import { useContext, useEffect, useRef, useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { Check, CalendarDays, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { colorBg, colorEdge, isDarkColor } from "@/lib/colors";
import { isReadOnlyTask } from "@/lib/task-filters";
import { refuseMove } from "./refuseMove";
import { ChipActions, ChipPress } from "./ChipActions";

/** @typedef {import("@/types/tasks").TaskRecord & { source_kind?: string | null, source_color_hex?: string | null }} TaskRecord */
/** @typedef {import("@/types/tasks").PriorityOption} PriorityOption */

/**
 * The chip a task or event is on the calendar: a soft tint of its colour,
 * the colour itself down the left edge, and the title. Click opens it;
 * drag moves it to another day or time.
 *
 * The tick box is not part of the chip at rest. A month of chips each with
 * its own box reads as a form to fill in, so the box shows only where it
 * can be used: under the pointer, on the chip the keyboard is on, and on a
 * task that is already done. It sits over the right end of the chip, so
 * nothing moves when it appears. A screen with no pointer to hover with
 * (a phone) has no "under the pointer", so there the box is always shown.
 *
 * With a mouse a press shows a small card beside the chip (ChipPress) and a
 * second one opens the form; a finger or the keyboard opens the form at once.
 *
 * In a block on the hours the name takes as many lines as fit (`lines`). In a
 * week's narrow columns (`compact`) the tick box takes none of their room: it
 * stands in the corner under the pointer, and a screen with no pointer has it
 * in the form.
 *
 * @param {{
 *   task: TaskRecord,
 *   priorities: PriorityOption[],
 *   onClick: (task: TaskRecord) => void,
 *   onToggleDone?: (task: TaskRecord) => void,
 *   fillHeight?: boolean,
 *   goesOn?: boolean,
 *   began?: boolean,
 *   lines?: number,
 *   compact?: boolean,
 * }} props   goesOn: it carries on into the next day; began: this is the
 *   rest of one that began the night before, which is dragged from there.
 */
export default function MiniMiniTaskCard({ task, priorities, onClick, onToggleDone, fillHeight = false, goesOn = false, began = false, lines = 1, compact = false }) {
  const priority = priorities.find((p) => p.id === task.priority_id);
  const colorKey = priority?.color || "slate";
  const isRecurring =
    task.task_type === "recurring" && task.recurrence && task.recurrence !== "none";

  // Source-aware: tasks imported from a calendar provider use the calendar's
  // own hex color and (for non-task items) hide the checkbox.
  const sourceHex = task.source_color_hex || null;
  const isExternalEvent = task.source_kind === "event";
  const showCheckbox = !!onToggleDone && !isExternalEvent;

  const [optimisticDone, setOptimisticDone] = useState(false);
  useEffect(() => { setOptimisticDone(false); }, [task.id, task.status]);
  const isDone = task.status === "done" || optimisticDone;

  // Read-only calendar items can be opened (view-only) but not dragged:
  // a drop would move Zephyrly's copy while the real event stays put.
  const readOnly = isReadOnlyTask(task);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `task-${task.id}${began ? "-rest" : ""}`,
    data: { taskId: task.id, task },
    disabled: readOnly || began,
  });

  // Trying to drag one that can't be moved says why, instead of nothing. A
  // finger that slides straight off is scrolling, so it has to hold first,
  // as it does to drag.
  const press = useRef(null);
  const refused = useRef(false);
  const refusal = readOnly ? {
    onPointerDown: (e) => {
      refused.current = false;
      press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, touch: e.pointerType === "touch" };
    },
    onPointerMove: (e) => {
      const from = press.current;
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) <= 8) return;
      press.current = null;
      if (from.touch && e.timeStamp - from.at < 150) return;
      refused.current = true;
      refuseMove(task);
    },
    onPointerUp: () => { press.current = null; },
  } : null;

  const pressed = useContext(ChipPress);
  const withMouse = useRef(false);
  const found = !!pressed?.found && pressed.found === task.id;

  // The keyboard: Enter opens it, Alt and an arrow move it.
  const nudge = useContext(ChipActions);
  const handleKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick(task);
      return;
    }
    const by = e.altKey && {
      ArrowLeft: { days: -1 },
      ArrowRight: { days: 1 },
      // Up and down are times of day, so only for a block in the hours.
      ArrowUp: fillHeight ? { minutes: -15 } : {},
      ArrowDown: fillHeight ? { minutes: 15 } : {},
    }[e.key];
    if (!by || !nudge) return;
    // Alt and left would otherwise be the browser's Back.
    e.preventDefault();
    e.stopPropagation();
    if (!began) nudge(task, by);
  };

  const dark = sourceHex ? false : isDarkColor(colorKey);
  // A connected calendar's own colour, thinned into the surface it sits on
  // (paper, night paper, or the hill of its week) so it reads like the
  // priority tints beside it. `--tint` is more of it in the dark (index.css).
  const hexBg = sourceHex ? `color-mix(in srgb, ${sourceHex} var(--tint), var(--chip))` : null;
  const hexBorder = sourceHex ? `color-mix(in srgb, ${sourceHex} calc(var(--tint) * 1.75), var(--chip))` : null;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      {...refusal}
      data-chip={began ? undefined : task.id}
      data-found={found ? "" : undefined}
      onKeyDown={handleKeyDown}
      onPointerDownCapture={(e) => { withMouse.current = e.pointerType === "mouse"; }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!pressed || !withMouse.current) return;
        pressed.shut();
        onClick(task);
      }}
      onContextMenu={pressed ? (e) => pressed.menu(task, e) : undefined}
      onClick={(e) => {
        if (isDragging) return;
        e.stopPropagation();
        // The end of a drag that was refused isn't a press.
        if (refused.current) { refused.current = false; return; }
        // The second press of two is the double press's, which opens the form.
        if (pressed && withMouse.current && e.detail > 0) {
          if (e.detail === 1) pressed.peek(task, e.currentTarget);
          return;
        }
        onClick(task);
      }}
      className={cn(
        "group relative rounded-md border border-l-[3px] px-1.5 py-0.5 flex gap-1 cursor-pointer",
        fillHeight ? "items-start h-full" : "items-center",
        // Open where the day's edge cuts it: it doesn't end or begin there.
        goesOn && "rounded-b-none border-b-0",
        began && "rounded-t-none border-t-0",
        "text-[11px] leading-[1.35] select-none touch-none",
        // Hex-source tasks override Tailwind palette via inline style below.
        !sourceHex && (colorBg[colorKey] || colorBg.slate),
        !sourceHex && (colorEdge[colorKey] || colorEdge.slate),
        // Room for the tick box wherever it is always shown, so the title
        // ends before it instead of running underneath.
        showCheckbox && !compact && (isDone ? "pr-5" : "[@media(hover:none)]:pr-5"),
        showCheckbox && !isDone && "group-hover/narrow:pr-5 group-focus-within/narrow:pr-5",
        found && "ring-2 ring-sun-500 dark:ring-sun-400",
        isDragging && "opacity-40",
        isDone && "opacity-60"
      )}
      style={
        sourceHex
          ? { backgroundColor: hexBg, borderColor: hexBorder, borderLeftColor: sourceHex }
          : undefined
      }
      title={goesOn ? `${task.title} (goes on into the next day)` : began ? `${task.title} (since the night before)` : task.title}
    >
      {isExternalEvent && !showCheckbox && (
        <CalendarDays
          className="w-2.5 h-2.5 shrink-0 text-ink-500 dark:text-ink-400"
          aria-hidden
        />
      )}
      <span
        style={fillHeight ? /** @type {import("react").CSSProperties} */ ({ "--lines": lines }) : undefined}
        className={cn(
          "min-w-0 flex-1",
          fillHeight
            ? "overflow-hidden [-webkit-box-orient:vertical] [-webkit-line-clamp:var(--lines)] [display:-webkit-box] [overflow-wrap:anywhere] group-hover/narrow:[-webkit-line-clamp:unset] group-focus-within/narrow:[-webkit-line-clamp:unset]"
            : "truncate",
          // In a squeezed block that has opened up, the whole name.
          "group-hover/narrow:whitespace-normal group-hover/narrow:break-words group-focus-within/narrow:whitespace-normal group-focus-within/narrow:break-words",
          dark ? "text-white dark:text-ink-100" : "text-ink-900 dark:text-ink-100",
          isDone && "line-through"
        )}
      >
        {task.title}
      </span>
      {isRecurring && !compact && (
        <Repeat className="w-2.5 h-2.5 shrink-0 text-ink-500 dark:text-ink-400" aria-hidden />
      )}
      {showCheckbox && (
        <button
          type="button"
          data-testid={`calendar-tick-${task.id}`}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (task.status !== "done") setOptimisticDone(true);
            onToggleDone(task);
          }}
          className={cn(
            "absolute right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border outline-none transition-opacity",
            "focus-visible:ring-2 focus-visible:ring-ink-500 dark:focus-visible:ring-ink-300",
            !fillHeight ? "top-1/2 -translate-y-1/2" : compact && lines > 1 ? "bottom-0.5" : "top-0.5",
            compact && "[@media(hover:none)]:hidden",
            isDone
              ? "bg-sun-400 border-sun-500 text-ink-900 dark:border-sun-400"
              : cn(
                  "border-ink-400 bg-white hover:border-ink-700 dark:border-ink-500 dark:bg-night-sunken dark:hover:border-ink-300",
                  // Out of sight until the pointer or the keyboard is on the chip.
                  "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
                )
          )}
          aria-label={isDone ? "Mark incomplete" : "Mark done"}
        >
          {isDone && <Check className="w-2.5 h-2.5" strokeWidth={3.5} />}
        </button>
      )}
    </div>
  );
}
