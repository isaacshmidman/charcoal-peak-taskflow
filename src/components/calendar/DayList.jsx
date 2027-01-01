// @ts-check
/**
 * @file The chosen day under a phone's month: everything on it, large enough
 * for a finger. A press on a line opens it, on its box finishes it; the day's
 * name leads to the day's hours.
 */
import { useContext } from "react";
import { format } from "date-fns/format";
import { ArrowUpRight, CalendarDays, Check } from "lucide-react";
import { ChipPress } from "./ChipActions";
import { colorDot } from "@/lib/colors";
import { sayTime } from "@/lib/clock";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { isExternalEvent, isReadOnlyTask } from "@/lib/task-filters";
import { cn } from "@/lib/utils";

/**
 * @param {{
 *   dateStr: string,
 *   tasks: Array<Record<string, any>>,
 *   priorities: Array<Record<string, any>>,
 *   onTaskClick: (task: any) => void,
 *   onToggleDone?: (task: any) => void,
 *   onOpenDay?: (dateStr: string) => void,
 *   foot?: import("react").ReactNode,
 * }} props   foot: what ends the list (the line that adds a task)
 */
export default function DayList({ dateStr, tasks, priorities, onTaskClick, onToggleDone, onOpenDay, foot = null }) {
  const pressed = useContext(ChipPress);
  const name = dateStr === toDateStr(new Date()) ? "Today" : format(fromDateStr(dateStr), "EEE, MMM d");
  return (
    <section aria-label={format(fromDateStr(dateStr), "EEEE, MMMM d")} data-testid="month-day-list" className="land land-5 dark relative z-[1] flex flex-1 flex-col px-[var(--gutter)] pb-6 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[1.2rem] font-semibold tracking-[-0.02em] text-ink-50">{name}</h2>
        <button type="button" onClick={() => onOpenDay?.(dateStr)} aria-label={`Open ${format(fromDateStr(dateStr), "EEEE, MMMM d")}`} className="flex h-11 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-ink-200 outline-none focus-visible:ring-2 focus-visible:ring-sun-400">
          Hours<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {tasks.length === 0 ? <p className="text-[15px] text-ink-200">Nothing on this day</p> : (
        <ul>
          {tasks.map((task) => {
            const done = task.status === "done";
            const event = isExternalEvent(task);
            const color = priorities.find((p) => p.id === task.priority_id)?.color || "slate";
            const title = task.title || "Untitled";
            return (
              <li key={task.id} className={cn("flex items-center gap-1 rounded-lg", pressed?.found === task.id && "ring-2 ring-sun-400")} data-found={pressed?.found === task.id ? "" : undefined}>
                {event || isReadOnlyTask(task) || !onToggleDone ? (
                  <span className="flex h-11 w-9 shrink-0 items-center justify-center">
                    <CalendarDays className="h-4 w-4 text-ink-300" style={task.source_color_hex ? { color: task.source_color_hex } : undefined} aria-hidden="true" />
                  </span>
                ) : (
                  <button type="button" onClick={() => onToggleDone(task)} aria-label={`${done ? "Mark incomplete" : "Mark done"}: ${title}`} className="group flex h-11 w-9 shrink-0 items-center justify-center outline-none">
                    <span className={cn("flex h-[18px] w-[18px] items-center justify-center rounded-full border group-focus-visible:ring-2 group-focus-visible:ring-sun-400", done ? "border-sun-400 bg-sun-400 text-ink-900" : "border-ink-300")}>
                      {done && <Check className="h-3 w-3" strokeWidth={3.5} aria-hidden="true" />}
                    </span>
                  </button>
                )}
                <button type="button" onClick={() => onTaskClick(task)} onContextMenu={pressed ? (e) => pressed.menu(task, e) : undefined} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-sun-400">
                  {!event && <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", !task.source_color_hex && (/** @type {Record<string, string>} */ (colorDot)[color] || colorDot.slate))} style={task.source_color_hex ? { backgroundColor: task.source_color_hex } : undefined} />}
                  <span className={cn("min-w-0 flex-1 break-words text-[15px] text-ink-50", done && "line-through opacity-60")}>{title}</span>
                  {task.task_time && <span className="shrink-0 text-[13px] tabular-nums text-ink-300">{sayTime(task.task_time)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {foot}
    </section>
  );
}
