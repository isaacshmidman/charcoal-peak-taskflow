// @ts-nocheck
/**
 * @file One timed event on the Day/Week hour grid: positioned from its
 * layout slot, and — unless it's from a read-only calendar — with a strip
 * along its bottom edge that can be dragged to change when it ends
 * (useResizeDuration). Both views render events through this, so they
 * can't drift apart.
 *
 * One that runs past midnight is two of these: it goes on (`goesOn`) at
 * the foot of its own day, and the rest of it (`began`) opens the next.
 * The rest opens the task but isn't a second thing to drag or stretch.
 */
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import { slotLabel, timeRangeLabel } from "./useEmptySlotClick";
import { useResizeDuration } from "./useResizeDuration";
import { spacedTime } from "@/components/tasks/TaskForm/TimeInput";
import { isReadOnlyTask } from "@/lib/task-filters";
import { cn } from "@/lib/utils";

export default function TimedEventBlock({
  layout, // { task, startMin, endMin, col, cols, colSpan } from layoutTimedTasks
  hourHeight,
  minHeight,
  priorities,
  onTaskClick,
  onToggleDone,
  onResize, // (task, endMinutes) => void
}) {
  const { task, startMin, endMin, col, cols, colSpan, goesOn, began } = layout;
  const canResize = Boolean(onResize) && !began && !isReadOnlyTask(task);
  const { previewEnd, resizing, handleProps } = useResizeDuration({
    startMin,
    endMin,
    hourHeight,
    // Pulling at the foot of the day changes nothing for one that already
    // goes on past it.
    onResize: (end) => { if (!goesOn || end < 24 * 60 - 1) onResize?.(task, end); },
  });
  const shownEnd = previewEnd ?? endMin;

  // Width = colSpan / cols (not 1 / cols) so events expand into empty
  // adjacent columns. See layoutTimedTasks.
  const widthPct = ((colSpan || 1) / cols) * 100;
  const leftPct = (col / cols) * 100;

  return (
    <div
      data-testid={`calendar-event-${task.id}${began ? "-rest" : ""}`}
      data-goes-on={goesOn ? "" : undefined}
      className={cn("group/event absolute px-0.5", resizing && "z-30")}
      style={{
        top: (startMin / 60) * hourHeight,
        height: Math.max(minHeight, ((shownEnd - startMin) / 60) * hourHeight),
        left: `${leftPct}%`,
        width: `${widthPct}%`,
      }}
    >
      {/* On a solid ground: the hours behind it are a picture of the sky. */}
      <div className={cn("h-full rounded-md bg-surface-card shadow-sm", goesOn && !resizing && "rounded-b-none", began && "rounded-t-none")}>
        <MiniMiniTaskCard
          task={task}
          priorities={priorities}
          onClick={onTaskClick}
          onToggleDone={began ? undefined : onToggleDone}
          fillHeight
          goesOn={goesOn && !resizing}
          began={began}
        />
      </div>

      {canResize && (
        <div
          {...handleProps}
          role="separator"
          aria-orientation="horizontal"
          aria-label={`Change when ${task.title || "this task"} ends`}
          aria-valuemin={startMin + 15}
          aria-valuemax={goesOn ? 24 * 60 : 24 * 60 - 1}
          aria-valuenow={shownEnd}
          aria-valuetext={goesOn && !resizing ? `Ends ${spacedTime(task.task_end_time)} the next day` : `Ends ${slotLabel(shownEnd)}`}
          tabIndex={0}
          title="Drag (or use ↑/↓) to change the end time"
          data-testid={`calendar-resize-${task.id}`}
          data-no-create=""
          // A strip across the bottom edge: easy to grab, invisible until
          // hovered or focused. touch-none so a finger drags it instead of
          // scrolling.
          className="group/handle absolute inset-x-1 bottom-0 flex h-2 cursor-ns-resize touch-none items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ink-500 dark:focus-visible:ring-ink-300"
        >
          <span
            className={cn(
              "mb-0.5 h-0.5 w-6 rounded-full bg-ink-500/70 transition-opacity dark:bg-ink-300/70",
              resizing ? "opacity-100" : "opacity-0 group-hover/event:opacity-100 group-focus-visible/handle:opacity-100"
            )}
          />
        </div>
      )}

      {resizing && (
        <div
          data-testid="calendar-resize-time"
          className="pointer-events-none absolute left-0.5 top-full z-40 mt-1 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow"
        >
          {timeRangeLabel(startMin, shownEnd)}
        </div>
      )}
    </div>
  );
}
