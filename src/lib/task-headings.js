// @ts-check
/** @file The quiet headings of a list sorted by date: which one a task is under. */
import { addDays } from "date-fns/addDays";
import { endOfWeek } from "date-fns/endOfWeek";
import { toDateStr } from "@/lib/dates";

/**
 * @param {{ due_date?: string | null }} task
 * @param {Date} today
 * @param {0 | 1 | 6} weekStartsOn
 */
export function headingFor(task, today, weekStartsOn) {
  const day = task.due_date;
  if (!day) return "No date";
  const now = toDateStr(today);
  if (day < now) return "Late";
  if (day === now) return "Today";
  if (day === toDateStr(addDays(today, 1))) return "Tomorrow";
  return day <= toDateStr(endOfWeek(today, { weekStartsOn })) ? "This week" : "Later";
}
