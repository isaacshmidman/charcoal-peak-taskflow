// @ts-check
/**
 * @file What was "put down for later" during the climb that is on, so that
 * its end can say where those thoughts went. Kept on this device, for one
 * climb at a time. It holds the person's words, so logging out forgets it
 * (lib/forget-device.js).
 */

const KEY = "climbPutDown";

/** @typedef {{ key: number, title: string, id?: string }} Thought */
/** @typedef {{ at: number, items: Thought[] }} Kept  `at`: when that climb began */

/** @returns {Kept | null} */
export function readPutDown() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || "null");
    return kept && Number.isFinite(kept.at) && Array.isArray(kept.items) ? kept : null;
  } catch {
    return null;
  }
}

/** @param {Kept | null} next */
function write(next) {
  try {
    if (next?.items.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch { /* the end of the climb says nothing of them; they are in the list all the same */ }
}

/**
 * @param {number} at
 * @param {string} title
 * @returns {number}  to name it by, below
 */
export function notePutDown(at, title) {
  const kept = readPutDown();
  const items = kept?.at === at ? kept.items : [];
  const key = items.reduce((most, item) => Math.max(most, item.key), 0) + 1;
  write({ at, items: [...items, { key, title }] });
  return key;
}

/** It has been saved, and this is what it is called. @param {number} at @param {number} key @param {string} id */
export function namePutDown(at, key, id) {
  const kept = readPutDown();
  if (kept?.at === at) write({ at, items: kept.items.map((item) => (item.key === key ? { ...item, id } : item)) });
}

/** Taken back. @param {number} at @param {number} key */
export function dropPutDown(at, key) {
  const kept = readPutDown();
  if (kept?.at === at) write({ at, items: kept.items.filter((item) => item.key !== key) });
}

export const forgetPutDown = () => write(null);

/**
 * The tasks those thoughts became, that are still open. One saved offline is
 * given another id when it is sent, and is then known by its words.
 * @param {Thought[]} items
 * @param {{ id: string, title?: string, status?: string, due_date?: string }[]} tasks
 * @returns {string[]}  their ids
 */
export function stillPutDown(items, tasks) {
  /** @type {Set<string>} */
  const found = new Set();
  for (const item of items) {
    const task = tasks.find((t) => t.id === item.id)
      ?? tasks.find((t) => !found.has(t.id) && t.title === item.title && !t.due_date && t.status !== "done");
    if (task && task.status !== "done") found.add(task.id);
  }
  return [...found];
}
