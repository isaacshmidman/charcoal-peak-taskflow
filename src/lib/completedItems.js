/**
 * @typedef {import("@/types/tasks").TaskRecord} TaskRecord
 */

/**
 * @typedef {{
 *   kind: "task",
 *   id: string,
 *   title: string,
 *   tags: string[],
 *   dueDate: string,
 *   completedAt: string,
 *   priorityId: string,
 *   recurrence: string,
 *   task: TaskRecord & { id: string },
 * }} CompletedTaskItem
 */

/**
 * @typedef {CompletedTaskItem} CompletedItem
 */

/**
 * @param {TaskRecord & { id: string }} task
 * @returns {CompletedTaskItem}
 */
export function buildCompletedTaskItem(task) {
  return {
    kind: "task",
    id: `task:${task.id}`,
    title: task.title || "",
    tags: task.tags || [],
    dueDate: task.due_date || "",
    completedAt: task.completed_at || task.updated_date || "",
    priorityId: task.priority_id || "",
    recurrence: task.task_type === "recurring" ? task.recurrence || "" : "",
    task,
  };
}

import { calendarKeyForTask, compareByCalendarOrder } from "@/lib/calendar-order";
import { format } from "date-fns/format";
import { startOfWeek } from "date-fns/startOfWeek";
import { subWeeks } from "date-fns/subWeeks";
import { searchTasks } from "@/lib/search-tasks";

/**
 * @param {CompletedItem} item
 */
const getCompletedDate = (item) => new Date(item.completedAt || 0);

/**
 * @param {CompletedItem[]} items
 * @param {string[]} sorts
 * @param {Record<string, number>} priorityOrderMap
 * @param {Map<string, number>} [calendarIndexByKey] - optional, for "calendar_order" sort
 * @returns {CompletedItem[]}
 */
export function sortCompletedItems(items, sorts, priorityOrderMap, calendarIndexByKey) {
  return [...items].sort((a, b) => {
    for (const sortValue of sorts) {
      switch (sortValue) {
        case "date_asc": {
          // On finished tasks "date" is when each was finished, as the row says.
          const result = getCompletedDate(a).getTime() - getCompletedDate(b).getTime();
          if (result !== 0) return result;
          break;
        }
        case "date_desc": {
          const result = getCompletedDate(b).getTime() - getCompletedDate(a).getTime();
          if (result !== 0) return result;
          break;
        }
        case "priority_asc": {
          const result = (priorityOrderMap[a.priorityId] ?? 99) - (priorityOrderMap[b.priorityId] ?? 99);
          if (result !== 0) return result;
          break;
        }
        case "priority_desc": {
          const result = (priorityOrderMap[b.priorityId] ?? 99) - (priorityOrderMap[a.priorityId] ?? 99);
          if (result !== 0) return result;
          break;
        }
        case "tag_az": {
          const firstTagA = a.tags[0] || "";
          const firstTagB = b.tags[0] || "";
          if (!firstTagA && firstTagB) return 1;
          if (firstTagA && !firstTagB) return -1;
          const result = firstTagA.localeCompare(firstTagB);
          if (result !== 0) return result;
          break;
        }
        case "recurrence": {
          if (!a.recurrence && b.recurrence) return 1;
          if (a.recurrence && !b.recurrence) return -1;
          const result = a.recurrence.localeCompare(b.recurrence);
          if (result !== 0) return result;
          break;
        }
        case "calendar_order": {
          if (!calendarIndexByKey) break;
          const result = compareByCalendarOrder(a.task, b.task, calendarIndexByKey);
          if (result !== 0) return result;
          break;
        }
        // On the Completed page all tasks are done, so completed_first/uncompleted_first
        // have no meaningful order — treat as no-op to avoid layout surprises.
        case "completed_first":
        case "uncompleted_first":
        case "none":
          break;
        default:
          break;
      }
    }

    return getCompletedDate(b).getTime() - getCompletedDate(a).getTime();
  });
}

/**
 * @param {{
 *   tasks?: TaskRecord[],
 *   search?: string,
 *   sorts?: string[],
 *   priorityOrderMap?: Record<string, number>,
 *   hiddenCalendars?: Set<string>,
 *   calendarIndexByKey?: Map<string, number>,
 *   keep?: (task: TaskRecord) => boolean,
 * }} options  `keep` narrows to what the page shows (one tag's tasks).
 * @returns {CompletedItem[]}
 */
export function buildCompletedItems({
  tasks = [],
  search = "",
  sorts = ["date_desc"],
  priorityOrderMap = {},
  hiddenCalendars,
  calendarIndexByKey,
  keep,
} = {}) {
  // Searched with the parts still in the list, so a task is found by them too.
  const listed = (/** @type {TaskRecord} */ task) => task.status === "done" && !task.parent_id && !!task.id
    // Drop tasks belonging to user-hidden calendars (Settings → Calendar order).
    && (!hiddenCalendars || !hiddenCalendars.has(calendarKeyForTask(task)))
    && (!keep || keep(task));
  /** @type {CompletedTaskItem[]} */
  const completedTasks = searchTasks(tasks, search, search.trim() ? tasks.filter(listed) : undefined)
    .filter(listed)
    .map((task) => buildCompletedTaskItem(/** @type {TaskRecord & { id: string }} */ (task)));

  return sortCompletedItems(completedTasks, sorts, priorityOrderMap, calendarIndexByKey);
}

/**
 * The finished things by week, and within a week by day; before last week,
 * by month. Days run newest first unless the order asked for is oldest first;
 * within one, the items keep the order they came in.
 *
 * @param {CompletedItem[]} items
 * @param {{ today: Date, weekStartsOn: 0 | 1 | 6, oldestFirst?: boolean }} options
 * @returns {Record<"this" | "last" | "before", { key: string, title: string, items: CompletedItem[] }[]>}
 */
export function weeksOfCompleted(items, { today, weekStartsOn, oldestFirst = false }) {
  const thisWeek = startOfWeek(today, { weekStartsOn });
  const lastWeek = subWeeks(thisWeek, 1);
  /** @type {Record<"this" | "last" | "before", Map<string, { key: string, title: string, items: CompletedItem[] }>>} */
  const found = { this: new Map(), last: new Map(), before: new Map() };
  items.forEach((item) => {
    const when = getCompletedDate(item);
    const week = when >= thisWeek ? "this" : when >= lastWeek ? "last" : "before";
    const key = format(when, week === "before" ? "yyyy-MM" : "yyyy-MM-dd");
    const title = week !== "before" ? format(when, "EEEE") : format(when, when.getFullYear() === today.getFullYear() ? "MMMM" : "MMMM yyyy");
    if (!found[week].has(key)) found[week].set(key, { key, title, items: [] });
    found[week].get(key)?.items.push(item);
  });
  const inOrder = (/** @type {Map<string, { key: string, title: string, items: CompletedItem[] }>} */ groups) =>
    [...groups.values()].sort((a, b) => (oldestFirst ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key)));
  return { this: inOrder(found.this), last: inOrder(found.last), before: inOrder(found.before) };
}

/**
 * A week's hill as words to paste into a report: each day (or month), then
 * what was finished on it.
 *
 * @param {{ key: string, items: CompletedItem[] }[]} groups
 */
export function completedAsText(groups) {
  return groups
    .map(({ key, items }) => {
      const byMonth = key.length === 7;
      const date = new Date(`${key}${byMonth ? "-01" : ""}T00:00:00`);
      return [format(date, byMonth ? "MMMM yyyy" : "EEEE, MMM d"), ...items.map((item) => `- ${item.title}`)].join("\n");
    })
    .join("\n\n");
}
