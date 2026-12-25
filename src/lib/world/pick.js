// @ts-check
/**
 * @file What there is to climb: every open task, by when it is for, with
 * what is nearest first. Any of them can be picked, whatever day it is on.
 */
import { minutesOf } from "@/lib/climb/metres";
import { toDateStr } from "@/lib/dates";
import { openTasks } from "@/lib/task-views";

/** @typedef {import("@/types/tasks").TaskRecord & { id: string }} Task */

/**
 * @param {{ tasks: Task[], hidden?: Set<string>, todayStart: Date, search?: string }} input
 * @returns {{ name: string, tasks: Task[] }[]}  only the groups with something in them
 */
export function toClimb({ tasks, hidden, todayStart, search = "" }) {
  const today = toDateStr(todayStart);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const open = /** @type {Task[]} */ (openTasks(tasks, hidden)).filter((task) => {
    const text = [task.title, ...(task.tags || [])].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const by = (/** @type {Task} */ a, /** @type {Task} */ b) => String(a.due_date || "").localeCompare(String(b.due_date || ""))
    || (minutesOf(a.task_time) ?? 9999) - (minutesOf(b.task_time) ?? 9999)
    || String(a.title).localeCompare(String(b.title));
  const day = (/** @type {Task} */ t) => t.due_date || "";
  return [
    { name: "Today", tasks: open.filter((t) => day(t) === today).sort(by) },
    { name: "Late", tasks: open.filter((t) => day(t) && day(t) < today).sort((a, b) => by(b, a)) },
    { name: "Ahead", tasks: open.filter((t) => day(t) > today).sort(by) },
    { name: "No date", tasks: open.filter((t) => !day(t)).sort(by) },
  ].filter((group) => group.tasks.length);
}
