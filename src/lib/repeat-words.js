// @ts-check
/**
 * @file A repeating task's rule in words, and how many times a series with
 * an end will happen. The dates come from lib/recurrence.js, so the form
 * promises exactly what ticking does.
 */
import { format } from "date-fns/format";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { getNextRecurrenceDate, getNextRecurringDueDate } from "@/lib/recurrence";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** @param {number} n */
const nth = (n) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** @param {string[]} words */
const listed = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** @typedef {{ task_type?: string, recurrence?: string, recurrence_days?: number[], recurrence_end_date?: string, due_date?: string }} Series */

/** "Every other Tuesday", or "" when there is nothing to say yet. @param {Series} task */
export function ruleWords({ recurrence, recurrence_days: days = [], due_date }) {
  if (!due_date) return "";
  const date = fromDateStr(due_date);
  switch (recurrence) {
    case "daily": return "Every day";
    case "weekdays": return "Every weekday";
    case "weekly": return `Every ${DAYS[date.getDay()]}`;
    case "biweekly": return `Every other ${DAYS[date.getDay()]}`;
    case "monthly": return `Every month on the ${nth(date.getDate())}`;
    case "quarterly": return `Every 3 months on the ${nth(date.getDate())}`;
    case "yearly": return `Every year on ${format(date, "MMM d")}`;
    case "custom_days": return days.length ? `Every ${listed([...days].sort((a, b) => a - b).map((d) => DAYS[d]))}` : "";
    default: return "";
  }
}

/** How many times a series with an end happens, counting the task's own day. @param {Series} task */
export function timesUntilEnd(task) {
  if (!task.recurrence_end_date || !task.due_date || task.due_date > task.recurrence_end_date) return 0;
  let times = 1;
  let due = task.due_date;
  while (times < 1000) {
    const next = getNextRecurringDueDate({ ...task, due_date: due });
    if (!next) break;
    due = toDateStr(next);
    times += 1;
  }
  return times;
}

/** The line under Repeat: the rule, the next date, and how many times. @param {Series} task */
export function repeatLine(task) {
  const rule = task.task_type === "recurring" ? ruleWords(task) : "";
  if (!rule) return "";
  const next = task.recurrence_end_date ? getNextRecurringDueDate(task) : getNextRecurrenceDate(task);
  const then = next ? ` Next: ${format(next, "EEE, MMM d")}.` : "";
  const times = timesUntilEnd(task);
  return `${rule}.${then}${times ? ` ${times} ${times === 1 ? "time" : "times"} in all.` : ""}`;
}
