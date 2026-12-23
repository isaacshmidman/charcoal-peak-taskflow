// @ts-check
/**
 * @file Asking the dog what to do next. It brings back one thing, with one
 * reason, so nobody has to choose from a list: something about to begin
 * first, then what matters most today, what has waited, the rest of today,
 * and then a way to get ahead.
 */
import { format } from "date-fns";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { clock, fullClock } from "@/lib/day-picture";
import { isOverdue, openTasks } from "@/lib/task-views";
import { compareTasks } from "@/lib/task-sort";
import { minutesOf, topPriority } from "./metres";

/** @typedef {import("./metres").Task} Task */
/** @typedef {{ task: Task, why: string }} Find */

const EVENT = "askTheDog";
/** Send the dog off. (components/company/Fetch.jsx brings it back.) */
export const askDog = () => window.dispatchEvent(new Event(EVENT));
/** @param {() => void} listener */
export function onAskDog(listener) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

const DAY = 24 * 60 * 60 * 1000;
/** "Monday", or "Nov 30" when that is not a Monday anyone would think of. @param {Date} day @param {number} away  in days */
const named = (day, away) => (Math.abs(away) < 7 ? format(day, "EEEE") : format(day, "MMM d"));

/**
 * Everything the dog could bring, the best first.
 * @param {{ tasks: Task[], priorities: import("./metres").Priority[], hiddenCalendars?: Set<string>, todayStart: Date, minutes: number }} input
 *   `tasks` without calendar events. `minutes`: the time it is
 * @returns {Find[]}
 */
export function findsFor({ tasks, priorities, hiddenCalendars, todayStart, minutes }) {
  const top = topPriority(priorities);
  const topName = priorities.find((p) => p.id === top)?.name || "";
  /** @type {Record<string, number>} */
  const priorityOrderMap = {};
  priorities.forEach((p) => { priorityOrderMap[p.id] = p.order ?? 99; });
  const today = toDateStr(todayStart);

  const finds = openTasks(tasks, hiddenCalendars)
    .filter((task) => !hiddenCalendars?.has(calendarKeyForTask(/** @type {any} */ (task))))
    .map((task) => {
      const most = Boolean(top) && task.priority_id === top;
      const matters = most && topName ? `, and it's marked ${topName}` : "";
      const due = task.due_date ? fromDateStr(task.due_date) : null;
      const away = due ? Math.round((due.getTime() - todayStart.getTime()) / DAY) : null;
      const at = task.due_date === today ? minutesOf(task.task_time) : null;
      if (at != null && at >= minutes - 30 && at <= minutes + 60) {
        const wait = at - minutes;
        return { task, rank: 0, why: wait > 1 ? `It's at ${clock(at)}, ${wait} minutes from now.` : wait >= -1 ? "It's time for it now." : `It began at ${clock(at)}.` };
      }
      if (isOverdue(task, todayStart)) return { task, rank: most ? 1 : 3, why: `It has been with you since ${named(/** @type {Date} */ (due), /** @type {number} */ (away))}${matters}.` };
      if (at != null && at > minutes) return { task, rank: 6, why: `It isn't until ${fullClock(at)}, but it could be done early.` };
      if (away === 0) return { task, rank: most ? 2 : 4, why: `It's for today${matters}.` };
      if (away == null) return { task, rank: most ? 5 : 7, why: most && topName ? `It has no date, but it's marked ${topName}.` : "It has no date, so today is as good as any." };
      return { task, rank: away <= 7 ? 5.5 : 8, why: `It's due ${away === 1 ? "tomorrow" : named(/** @type {Date} */ (due), away)}. You'd be ahead.` };
    });
  return finds
    .sort((a, b) => a.rank - b.rank
      || (a.rank === 0 ? (minutesOf(a.task.task_time) ?? 0) - (minutesOf(b.task.task_time) ?? 0) : 0)
      || compareTasks(a.task, b.task, "priority_asc", { priorityOrderMap })
      || String(a.task.due_date || "9").localeCompare(String(b.task.due_date || "9"))
      || String(a.task.id).localeCompare(String(b.task.id)))
    .map(({ task, why }) => ({ task, why }));
}
