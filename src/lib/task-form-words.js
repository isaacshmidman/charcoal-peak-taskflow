// @ts-check
/**
 * @file The small sentences the task form says about other tasks and places,
 * and the tag it means when a name is typed. Pure.
 */
import { differenceInCalendarDays } from "date-fns/differenceInCalendarDays";
import { format } from "date-fns/format";
import { fromDateStr, toDateStr } from "@/lib/dates";

/** "Fri, Dec 18", with the year when it isn't this one. @param {string} day @param {Date} [today] */
export function shortDay(day, today = new Date()) {
  const date = fromDateStr(day);
  return format(date, date.getFullYear() === today.getFullYear() ? "EEE, MMM d" : "EEE, MMM d, yyyy");
}

/**
 * What to say about a task just made that can't be seen from this page, or
 * "" when it can.
 * @param {{ due_date?: string, parent_id?: string }} task
 * @param {{ pathname: string, chosenDay?: string | null, today?: Date }} where  `chosenDay`: the day the form was opened on
 */
export function addedElsewhere(task, { pathname, chosenDay, today = new Date() }) {
  const day = task.due_date || "";
  const todayStr = toDateStr(today);
  if (task.parent_id || pathname === "/Active" || pathname === "/Groupings") return "";
  if ((pathname === "/Today" || pathname === "/Home") && day && day <= todayStr) return "";
  if (pathname.toLowerCase() === "/calendar" && day && (day === chosenDay || day.slice(0, 7) === todayStr.slice(0, 7))) return "";
  if (!day) return "Added with no date";
  return `Added to ${day === todayStr ? "Today" : shortDay(day, today)}`;
}

/** The open task whose title is exactly this one, if any. @param {string} title @param {any[]} tasks */
export function openTaskNamed(title, tasks) {
  const name = String(title || "").trim().toLowerCase();
  if (!name) return null;
  return tasks.find((t) => !t.parent_id && t.status !== "done" && t.source_kind !== "event" && String(t.title || "").trim().toLowerCase() === name) || null;
}

/** "due Friday" @param {string | undefined} day @param {Date} [today] */
export function dueWords(day, today = new Date()) {
  if (!day) return "with no date";
  const away = differenceInCalendarDays(fromDateStr(day), today);
  if (away === 0) return "due today";
  if (away === 1) return "due tomorrow";
  return `due ${away > 1 && away < 7 ? format(fromDateStr(day), "EEEE") : shortDay(day, today)}`;
}

/** The tag already there under this name, whatever its capitals. @param {string} name @param {string[]} known */
export const sameTag = (name, known) => known.find((tag) => tag.toLowerCase() === name.toLowerCase()) ?? name;
