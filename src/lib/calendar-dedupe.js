// @ts-check
/**
 * @file One meeting that is on two connected calendars (a shared one and
 * your own, say) is drawn once. Only events are matched, and only by what
 * can be seen: the same name, day and times, from different calendars.
 */
import { calendarKeyForTask } from "./calendar-order.js";
import { isExternalEvent, isReadOnlyTask } from "./task-filters.js";

/**
 * The tasks with each doubled event kept once: the copy that can be changed
 * if there is one, carrying `also_in`, the names of all its calendars. The
 * field is for drawing only and is never saved.
 *
 * @param {Array<Record<string, any>>} tasks
 * @returns {Array<Record<string, any>>}
 */
export function mergeSameEvents(tasks) {
  /** @type {Map<string, Array<Record<string, any>>>} */
  const groups = new Map();
  for (const task of tasks) {
    if (!isExternalEvent(task) || !task.due_date) continue;
    const key = JSON.stringify([String(task.title || "").trim().toLowerCase(), task.due_date, task.task_time || "", task.task_end_time || ""]);
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  /** @type {Map<Record<string, any>, Record<string, any> | null>} */
  const swap = new Map();
  for (const group of groups.values()) {
    // Twice on the same calendar is two things someone made; leave them be.
    const calendars = new Map(group.map((task) => [calendarKeyForTask(/** @type {any} */ (task)), task.source_calendar_name || "Calendar"]));
    if (calendars.size < 2) continue;
    const kept = group.find((task) => !isReadOnlyTask(/** @type {any} */ (task))) || group[0];
    for (const task of group) swap.set(task, task === kept ? { ...task, also_in: [...calendars.values()] } : null);
  }
  if (!swap.size) return tasks;
  return tasks.flatMap((task) => {
    if (!swap.has(task)) return [task];
    const one = swap.get(task);
    return one ? [one] : [];
  });
}
