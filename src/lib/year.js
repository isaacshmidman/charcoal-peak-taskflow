// @ts-check
/** @file What a year looks like from above: how much was finished each month, and which days have something on them. */
import { toDateStr } from "./dates.js";
import { isExternalEvent } from "./task-filters.js";

/**
 * @param {Array<Record<string, any>>} tasks  top-level, events included
 * @param {number} year
 * @returns {{ months: number[], planned: number[], finishedOn: Set<string>, dueOn: Set<string> }}
 *   `months`: tasks finished in each. `planned`: open tasks due in each
 *   (events aren't tasks). `finishedOn`: days something was
 *   finished. `dueOn`: days something open is due or an event is on.
 */
export function yearShape(tasks, year) {
  const months = Array.from({ length: 12 }, () => 0);
  const planned = Array.from({ length: 12 }, () => 0);
  /** @type {Set<string>} */
  const finishedOn = new Set();
  /** @type {Set<string>} */
  const dueOn = new Set();
  for (const task of tasks) {
    if (task.status === "done") {
      const when = task.completed_at ? new Date(task.completed_at) : null;
      if (!when || Number.isNaN(when.getTime()) || when.getFullYear() !== year) continue;
      months[when.getMonth()] += 1;
      finishedOn.add(toDateStr(when));
    } else if (task.due_date?.startsWith(`${year}-`)) {
      dueOn.add(task.due_date);
      if (!isExternalEvent(task)) planned[Number(task.due_date.slice(5, 7)) - 1] += 1;
    }
  }
  return { months, planned, finishedOn, dueOn };
}
