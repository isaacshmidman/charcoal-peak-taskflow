import { forwardRef, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import ClimbIt from "@/components/tasks/ClimbIt";
import Flag, { FlaggedTitle } from "@/components/tasks/Flag";
import { CalendarDays, Repeat } from "lucide-react";
import { dayLabel, dayTimeLabel, lateLabel } from "@/lib/dates";
import RowDatePopover from "@/components/tasks/RowDatePopover";
import { spacedTime } from "@/components/tasks/TaskForm/TimeInput";

/** @typedef {import("@/types/tasks").TaskRecord} TaskRecord */
/** @typedef {import("@/types/tasks").PriorityOption} PriorityOption */

/**
 * @typedef {{
 *   task: TaskRecord,
 *   priorities: PriorityOption[],
 *   onToggleDone: (task: TaskRecord) => void,
 *   onEdit: (task: TaskRecord) => void,
 *   onUpdate: (task: TaskRecord, changes: Partial<TaskRecord>) => void,
 *   meta?: "date" | "time",
 *   late?: boolean,
 *   standing?: boolean,
 *   noDate?: string,
 * }} CompactTaskCardProps
 *
 * `standing` is the same row out in the landscape, standing on a hill
 * (Home, Today's board): larger, its title over two lines when it needs
 * them, and when it is due underneath. No paper behind it and no lines
 * between; the hill is what it is on. `noDate` is what its date button
 * says when it has none.
 *
 * `meta` is what the right-hand end of the row says. "date" (the default)
 * is the due date. "time" is for a column that is already one day — the
 * date would be the same on every row, so the row shows its time of day
 * instead, or just a small calendar mark when it has none. Either way it
 * is the button that moves the task to another day. `late` writes the
 * date in red, for a list of tasks whose day has passed.
 */

// forwardRef so <AnimatePresence mode="popLayout"> in Groupings can measure
// an exiting row and hold its box while it animates out — see TaskCard.
// The props typedef moved out of a @param and onto the const: attached to a
// forwardRef call, @param types nothing and props silently degrade to {}.
/** @type {import("react").ForwardRefExoticComponent<CompactTaskCardProps & import("react").RefAttributes<HTMLDivElement>>} */
const CompactTaskCard = forwardRef(function CompactTaskCard(
  { task, priorities, onToggleDone, onEdit, onUpdate, meta = "date", late = false, standing = false, noDate = "No date" },
  ref
) {
  const [optimisticDone, setOptimisticDone] = useState(false);

  // Reset optimistic state when the task itself changes (e.g. recurring toggle moves the date)
  useEffect(() => { setOptimisticDone(false); }, [task.id, task.status, task.due_date]);

  const isDone = task.status === "done" || optimisticDone;
  const priority = priorities.find(p => p.id === task.priority_id);
  const isRecurring = task.task_type === "recurring" && task.recurrence && task.recurrence !== "none";

  const dateText = dayLabel(task.due_date);
  const metaText = meta === "time" ? (task.task_time ? spacedTime(task.task_time) : "") : dateText;

  const toggle = () => { if (task.status !== "done") setOptimisticDone((done) => !done); onToggleDone(task); };
  const dateButton = `Change the date of ${task.title}${dateText ? ` (${dateText})` : ""}`;

  if (standing) {
    const when = late ? lateLabel(task.due_date) : meta === "time" ? metaText : dayTimeLabel(task.due_date, task.task_time);
    return (
      <motion.div
        layout="position"
        ref={ref}
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.12 }}
        data-testid={`compact-task-${task.id}`}
        className={cn("group/row flex min-w-0 items-start gap-3 py-2", isDone && "opacity-60")}
      >
        <Checkbox
          size="task"
          className="mt-px"
          checked={isDone}
          aria-label={isDone ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
          onClick={(e) => e.stopPropagation()}
          onCheckedChange={toggle}
        />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onEdit(task)}
            title={task.title}
            aria-label={task.title}
            className={cn(
              "block max-w-full rounded text-left text-[17px] font-medium leading-[1.3] text-ink-900 underline-offset-4 outline-none hover:underline focus-visible:underline dark:text-ink-50 sm:text-base",
              isDone && "line-through decoration-1"
            )}
          >
            <span className="line-clamp-2 [overflow-wrap:anywhere]">
              <FlaggedTitle title={task.title} priority={priority} silent />
            </span>
          </button>
          {priority?.name && <span className="sr-only">{priority.name} priority</span>}
          <div className="flex min-h-5 items-center gap-1.5 text-[13px] leading-tight">
            <RowDatePopover value={task.due_date || ""} onChange={(next) => onUpdate?.(task, { due_date: next })} align="start">
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                aria-label={dateButton}
                title="Change the date"
                className={cn(
                  "-mx-1 whitespace-nowrap rounded px-1 py-0.5 tabular-nums underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/40",
                  late ? "font-medium text-red-600 dark:text-sun-300" : "text-ink-500 dark:text-ink-300"
                )}
              >
                {when || (task.due_date ? "Any time" : noDate)}
              </button>
            </RowDatePopover>
            {isRecurring && (
              <span title="Repeats" className="shrink-0 text-ink-500 dark:text-ink-400"><Repeat className="h-3 w-3" /></span>
            )}
            <ClimbIt task={task} words className="gap-1 rounded px-1 py-0.5 text-ink-500 underline-offset-2 opacity-0 hover:underline focus-visible:opacity-100 group-hover/row:opacity-100 dark:text-ink-300 [@media(hover:none)]:hidden" />
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      ref={ref}
      // No mount animation: rows render where they belong instead of
      // sliding up as a list loads. `exit` still plays on delete.
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.1 }}
      data-testid={`compact-task-${task.id}`}
      className={cn(
        "group/row flex items-center gap-2.5 bg-surface-card px-3 py-2 transition-colors hover:bg-ink-50 dark:hover:bg-night-raised",
        isDone && "opacity-50"
      )}>
      {/* Checkbox — the DS ink-fill primitive at its dense-row size */}
      <Checkbox
        size="sm"
        checked={isDone}
        aria-label={isDone ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
        onClick={(e) => e.stopPropagation()}
        onCheckedChange={toggle}
      />

      {/* Title — a real button, so the keyboard can open the task too. */}
      <button
        type="button"
        onClick={() => onEdit(task)}
        title={task.title}
        className={cn(
          "min-w-0 truncate rounded text-left text-[13px] font-medium text-ink-900 outline-none focus-visible:underline dark:text-ink-100",
          isDone && "text-ink-400 line-through dark:text-ink-500"
        )}
      >
        {task.title}
      </button>
      <Flag priority={priority} />

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <ClimbIt task={task} className="h-6 w-6 rounded text-ink-500 hover:bg-selected hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100 [@media(hover:hover)]:hidden [@media(hover:hover)]:group-focus-within/row:inline-flex [@media(hover:hover)]:group-hover/row:inline-flex [@media(hover:none)]:hidden" />
        {isRecurring && (
          <span title="Repeats" className="shrink-0 text-ink-400 dark:text-ink-500">
            <Repeat className="h-3 w-3" />
          </span>
        )}

        <RowDatePopover
          value={task.due_date || ""}
          onChange={(next) => onUpdate?.(task, { due_date: next })}
          align="end"
        >
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            aria-label={dateButton}
            title="Change the date"
            className={cn(
              "inline-flex h-6 min-w-6 items-center justify-center rounded px-1 text-[11px] tabular-nums leading-none transition-colors hover:bg-selected",
              late
                ? "text-red-600 dark:text-red-400"
                : "text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-900/20 dark:focus-visible:ring-sun-400/40"
            )}
          >
            {metaText || <CalendarDays className="h-3.5 w-3.5 text-ink-300 group-hover/row:text-ink-500 dark:text-ink-600 dark:group-hover/row:text-ink-400" />}
          </button>
        </RowDatePopover>
      </div>
    </motion.div>
  );
});

export default CompactTaskCard;
