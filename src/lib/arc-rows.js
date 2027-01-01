// @ts-check
/**
 * @file What the arc adds to a day's rows (lib/home-blocks.js, scheduleToday):
 * the tasks with a time that are already finished today, so the finished can
 * be told from what is to come.
 */
import { calendarKeyForTask } from "@/lib/calendar-order";
import { toDateStr } from "@/lib/dates";
import { parseTaskTime } from "@/lib/sort-helpers";

/**
 * @template {{ id: string, start: number | null }} T
 * @param {T[]} rows
 * @param {{ tasks: any[], todayStart: Date, hidden?: Set<string> } | null} [day]  what the climb knows (useClimb)
 * @returns {any[]}  in time order
 */
export function withFinished(rows, day) {
  if (!day) return rows;
  const today = toDateStr(day.todayStart);
  const there = new Set(rows.map((row) => row.id));
  const done = day.tasks
    .filter((task) => !task.parent_id && task.status === "done" && task.due_date === today && !there.has(String(task.id))
      && parseTaskTime(task.task_time) != null && !day.hidden?.has(calendarKeyForTask(task)))
    .map((task) => ({ id: String(task.id), isEvent: false, done: true, title: task.title || "Untitled", start: parseTaskTime(task.task_time), end: null, task }));
  if (!done.length) return rows;
  return [...rows, ...done].sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
}
