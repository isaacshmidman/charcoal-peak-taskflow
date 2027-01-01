// @ts-check
/** @file What a page's search finds: a task by its own words, or by the words of its parts. */
import { taskMatchesSearch } from "@/lib/task-filters";

/**
 * The tasks that match: title, tags or description, their own or a part's.
 * Give it the whole list, parts included, so they can be looked in. A blank
 * search matches everything.
 *
 * @template {{ id?: string, parent_id?: string | null }} T
 * @param {T[]} tasks
 * @param {string | null | undefined} words
 * @returns {T[]}
 */
export function searchTasks(tasks, words) {
  if (!String(words || "").trim()) return tasks;
  const byPart = new Set(tasks.filter((t) => t.parent_id && taskMatchesSearch(/** @type {any} */ (t), words)).map((t) => t.parent_id));
  return tasks.filter((t) => byPart.has(t.id) || taskMatchesSearch(/** @type {any} */ (t), words));
}
