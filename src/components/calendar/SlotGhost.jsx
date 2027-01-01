// @ts-nocheck
import { cn } from "@/lib/utils";
import { sayLength } from "@/lib/calendar-layout";
import { slotLabel, timeRangeLabel } from "./useEmptySlotClick";

/**
 * How long the empty stretch under the pointer is, between the thing before
 * it and the thing after (lib/calendar-layout gapAt).
 */
export function GapNote({ gap, hourHeight }) {
  if (!gap) return null;
  return (
    <span
      aria-hidden
      data-testid="calendar-gap"
      className="pointer-events-none absolute right-1 z-20 -translate-y-1/2 whitespace-nowrap rounded-full bg-surface-card px-1.5 py-px text-[10px] font-medium text-ink-700 dark:text-ink-200"
      style={{ top: (((gap.start + gap.end) / 2) / 60) * hourHeight }}
    >
      {sayLength(gap.end - gap.start)} free
    </span>
  );
}

/**
 * An outline on the hour grid, in one of three roles:
 *   - "draw":  the stretch of time being drawn by dragging down empty
 *     hours, with its times written in it;
 *   - "hover": where a click would create a task — an hour at the hovered
 *     quarter hour ("+ 9:15 AM"). Mouse only; see useEmptySlotClick.
 *   - "drop":  where the task being dragged will land if released, at its
 *     full duration. Computed by the same function the drop uses
 *     (useCalendarDnd), so what it shows is what gets saved. It has no
 *     text: the dragged card always covers its top edge, so the time rides
 *     on the card instead (DropTimeTag).
 * Never takes pointer events, so it can't block the grid or a task.
 */
export default function SlotGhost({ minutes, endMinutes, hourHeight, variant = "hover" }) {
  if (minutes == null) return null;
  // Never past the foot of the day: what runs over midnight shows on the next.
  const end = Math.min(24 * 60, endMinutes ?? minutes + 60);
  const drop = variant === "drop";
  const draw = variant === "draw";
  return (
    <div
      aria-hidden
      data-testid={draw ? "calendar-draw" : drop ? "calendar-drop-preview" : "calendar-slot-ghost"}
      className={cn(
        "pointer-events-none absolute inset-x-0.5 z-20 overflow-hidden rounded border border-dashed px-1.5 py-0.5 text-[10px] font-medium leading-tight",
        draw
          ? "border-solid border-ink-600 bg-surface-card text-[11px] font-semibold text-ink-900 dark:border-ink-300 dark:text-ink-50"
          : drop
          ? "border-ink-500 bg-ink-900/[0.06] text-ink-700 dark:border-ink-400 dark:bg-white/[0.07] dark:text-ink-200"
          : "z-0 border-ink-300 bg-ink-50/80 text-ink-500 dark:border-night-line-bold dark:bg-night-raised/80 dark:text-ink-400"
      )}
      style={{ top: (minutes / 60) * hourHeight, height: Math.max(12, ((end - minutes) / 60) * hourHeight) }}
    >
      {draw ? timeRangeLabel(minutes, end) : drop ? null : `+ ${slotLabel(minutes)}`}
    </div>
  );
}
