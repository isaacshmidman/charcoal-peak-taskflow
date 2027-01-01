// @ts-check
/**
 * @file The everyday priority: the middle of the list by its order, which a
 * new task starts with. A row shows no flag for it, since a mark that is on
 * almost every row says nothing.
 */

/**
 * @param {{ id: string, order?: number }[]} priorities
 * @returns {string} "" when there are none
 */
export function everydayPriorityId(priorities) {
  const sorted = [...priorities].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  return (sorted[Math.floor(sorted.length / 2)] || sorted[0])?.id || "";
}

/**
 * The priority a row should flag, or undefined.
 * @template {{ id: string, order?: number }} P
 * @param {P[]} priorities
 * @param {string | null | undefined} id  the task's
 */
export function flaggedPriority(priorities, id) {
  if (!id || id === everydayPriorityId(priorities)) return undefined;
  return priorities.find((p) => p.id === id);
}
