// @ts-nocheck
/**
 * @file One timed event on the Day/Week hour grid: positioned from its
 * layout slot, and — unless it's from a read-only calendar — with a strip
 * along its bottom edge that can be dragged to change when it ends
 * (useResizeDuration). Both views render events through this, so they
 * can't drift apart.
 *
 * A strip is too small for a finger. Holding a block and letting go chooses
 * it, and a chosen block has a round handle at each end.
 *
 * One that runs past midnight is two of these: it goes on (`goesOn`) at
 * the foot of its own day, and the rest of it (`began`) opens the next.
 * The rest opens the task but isn't a second thing to drag or stretch.
 */
import { useContext } from "react";
import { useHold } from "./useHold";
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import { ChosenBlock } from "./ChipActions";
import { slotLabel, timeRangeLabel } from "./useEmptySlotClick";
import { useResizeDuration } from "./useResizeDuration";
import { sayTime } from "@/lib/clock";
import { isReadOnlyTask } from "@/lib/task-filters";
import { cn } from "@/lib/utils";

/** A round handle on a chosen block, with 44 pixels round it to catch. */
function EndHandle({ className, ...props }) {
  return (
    <div
      {...props}
      role="separator"
      aria-orientation="horizontal"
      tabIndex={0}
      data-no-create=""
      className={cn("group/end absolute z-10 flex h-11 w-11 touch-none items-center justify-center outline-none", className)}
    >
      <span className="h-4 w-4 rounded-full border-2 border-ink-900 bg-white group-focus-visible/end:ring-2 group-focus-visible/end:ring-sun-400 dark:border-ink-50 dark:bg-night-card" />
    </div>
  );
}

export default function TimedEventBlock({
  layout, // { task, startMin, endMin, col, cols, colSpan } from layoutTimedTasks
  hourHeight,
  minHeight,
  priorities,
  onTaskClick,
  onToggleDone,
  onResize, // (task, endMinutes) => void
  onResizeStart = undefined, // (task, startMinutes, endMinutes) => void
  widenTo = undefined, // which way a narrow one grows when pointed at; by default, into the day
  compact = false, // a week's column: the tick box takes none of the name's room
}) {
  const { task, startMin, endMin, col, cols, colSpan, goesOn, began } = layout;
  const canResize = Boolean(onResize) && !began && !isReadOnlyTask(task);
  const choice = useContext(ChosenBlock);
  const choosable = Boolean(onResizeStart) && !began && !isReadOnlyTask(task);
  const chosen = choosable && choice.id === task.id;
  const hold = useHold(choosable ? () => choice.choose(task.id) : null);
  const end = useResizeDuration({
    startMin,
    endMin,
    hourHeight,
    // Pulling at the foot of the day changes nothing for one that already
    // goes on past it.
    onResize: (minutes) => { if (!goesOn || minutes < 24 * 60 - 1) onResize?.(task, minutes); },
  });
  const start = useResizeDuration({
    startMin,
    endMin,
    hourHeight,
    edge: "start",
    onResize: (minutes) => onResizeStart?.(task, minutes, endMin),
  });
  const shownStart = start.previewEnd ?? startMin;
  const shownEnd = end.previewEnd ?? endMin;
  const resizing = end.resizing || start.resizing;

  // Width = colSpan / cols (not 1 / cols) so events expand into empty
  // adjacent columns. See layoutTimedTasks.
  const widthPct = ((colSpan || 1) / cols) * 100;
  const leftPct = (col / cols) * 100;
  // One squeezed by others comes to the front and opens to its whole name
  // while the pointer or the keyboard is on it. The edge it grows from and
  // its top stay put.
  const narrow = widthPct < 100;
  const fromRight = narrow && (widenTo || (leftPct >= 50 ? "left" : "right")) === "left";
  const height = Math.max(minHeight, ((shownEnd - shownStart) / 60) * hourHeight);

  // How many lines of 11px words the block's height has room for.
  const lines = Math.max(1, Math.floor((height - 6) / 15));

  return (
    <div
      {...hold}
      data-testid={`calendar-event-${task.id}${began ? "-rest" : ""}`}
      data-goes-on={goesOn ? "" : undefined}
      data-chosen-block={chosen ? "" : undefined}
      className={cn(
        "group/event absolute flex flex-col px-0.5 [-webkit-touch-callout:none]",
        narrow && "group/narrow hover:z-20 hover:!h-auto hover:!w-max hover:max-w-[18rem] focus-within:z-20 focus-within:!h-auto focus-within:!w-max focus-within:max-w-[18rem]",
        (resizing || chosen) && "!z-30",
      )}
      style={{
        top: (shownStart / 60) * hourHeight,
        height,
        minHeight: height,
        ...(fromRight ? { right: `${100 - leftPct - widthPct}%` } : { left: `${leftPct}%` }),
        width: `${widthPct}%`,
        // Opening never makes it smaller than it was.
        minWidth: `${widthPct}%`,
      }}
    >
      {/* On a solid ground: the hours behind it are a picture of the sky. */}
      <div className={cn(
        "flex flex-1 flex-col rounded-md bg-surface-card shadow-sm [&>div]:flex-1",
        goesOn && !resizing && "rounded-b-none",
        began && "rounded-t-none",
        chosen && "ring-2 ring-ink-900 dark:ring-ink-50",
      )}>
        <MiniMiniTaskCard
          task={task}
          priorities={priorities}
          onClick={onTaskClick}
          onToggleDone={began ? undefined : onToggleDone}
          fillHeight
          lines={lines}
          compact={compact}
          goesOn={goesOn && !resizing}
          began={began}
        />
      </div>

      {canResize && !chosen && (
        <div
          {...end.handleProps}
          role="separator"
          aria-orientation="horizontal"
          aria-label={`Change when ${task.title || "this task"} ends`}
          aria-valuemin={startMin + 15}
          aria-valuemax={goesOn ? 24 * 60 : 24 * 60 - 1}
          aria-valuenow={shownEnd}
          aria-valuetext={goesOn && !resizing ? `Ends ${sayTime(task.task_end_time)} the next day` : `Ends ${slotLabel(shownEnd)}`}
          tabIndex={0}
          title="Drag (or use ↑/↓) to change the end time"
          data-testid={`calendar-resize-${task.id}`}
          data-no-create=""
          // A strip across the bottom edge, 8 pixels of it: easy to grab, its
          // grip shown when hovered or focused. touch-none so a finger drags it instead of
          // scrolling.
          className="group/handle absolute inset-x-0.5 bottom-0 flex h-[8px] cursor-ns-resize touch-none items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ink-500 dark:focus-visible:ring-ink-300"
        >
          <span
            className={cn(
              "mb-0.5 h-1 w-8 rounded-full bg-ink-600 transition-opacity dark:bg-ink-200",
              resizing ? "opacity-100" : "opacity-0 group-hover/event:opacity-100 group-focus-visible/handle:opacity-100"
            )}
          />
        </div>
      )}

      {chosen && onResizeStart && (
        <EndHandle
          {...start.handleProps}
          aria-label={`Change when ${task.title || "this task"} starts`}
          aria-valuemin={0}
          aria-valuemax={endMin - 15}
          aria-valuenow={shownStart}
          aria-valuetext={`Starts ${slotLabel(shownStart)}`}
          data-testid={`calendar-start-handle-${task.id}`}
          className="-top-[22px] right-5"
        />
      )}
      {chosen && canResize && !goesOn && (
        <EndHandle
          {...end.handleProps}
          aria-label={`Change when ${task.title || "this task"} ends`}
          aria-valuemin={startMin + 15}
          aria-valuemax={24 * 60 - 1}
          aria-valuenow={shownEnd}
          aria-valuetext={`Ends ${slotLabel(shownEnd)}`}
          data-testid={`calendar-end-handle-${task.id}`}
          className="-bottom-[22px] left-0"
        />
      )}

      {resizing && (
        <div
          data-testid="calendar-resize-time"
          className="pointer-events-none absolute left-0.5 top-full z-40 mt-1 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow"
        >
          {timeRangeLabel(shownStart, shownEnd)}
        </div>
      )}
    </div>
  );
}
