// @ts-check
/**
 * @file A ticked row stays, with its box filled, while the ticking goes on:
 * the list closes up a second after the last tick, so the next press lands on
 * what was under the pointer. The tick is saved at once; only the lists go on
 * showing the task as it was, so nothing is lost by leaving the page.
 */
import { useMemo, useSyncExternalStore } from "react";

/** How long after the last tick the ticked rows stay. */
export const BEAT_MS = 1000;

/** @typedef {{ was: Record<string, any>, undo: () => void }} Held */

/** @type {Map<string, Held>} */
let held = new Map();
/** @type {ReturnType<typeof setTimeout> | null} */
let closing = null;
/** @type {Set<() => void>} */
const listeners = new Set();
const tell = () => listeners.forEach((heard) => heard());

/** They all go at once, so the list moves once. */
function releaseAll() {
  closing = null;
  held = new Map();
  tell();
}

/**
 * @param {Record<string, any>} task  as it was before the tick
 * @param {() => void} undo  takes the tick back, for a second press while it is here
 */
export function holdRow(task, undo) {
  held = new Map(held).set(task.id, { was: task, undo });
  if (closing) clearTimeout(closing);
  closing = setTimeout(releaseAll, BEAT_MS);
  tell();
}

/** @param {string} id */
export function releaseRow(id) {
  if (!held.has(id)) return;
  held = new Map(held);
  held.delete(id);
  if (!held.size && closing) {
    clearTimeout(closing);
    closing = null;
  }
  tell();
}

/** @param {string} id */
export const heldRow = (id) => held.get(id);

/** @param {() => void} heard */
const subscribe = (heard) => { listeners.add(heard); return () => { listeners.delete(heard); }; };
const snapshot = () => held;

/**
 * The tasks as a list should draw them: a just-ticked one as it was.
 * @template {{ id: string }} T
 * @param {T[]} tasks
 * @returns {T[]}
 */
export function useHeld(tasks) {
  const rows = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => (rows.size ? tasks.map((task) => /** @type {T} */ (rows.get(task.id)?.was ?? task)) : tasks), [tasks, rows]);
}
