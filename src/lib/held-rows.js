// @ts-check
/**
 * @file A ticked row stays for a beat, with its box filled, before it leaves.
 * The tick is saved at once; only the lists go on showing the task as it was
 * until the beat is over, so nothing is lost by leaving the page.
 */
import { useMemo, useSyncExternalStore } from "react";

/** How long a ticked row stays. */
export const BEAT_MS = 550;

/** @typedef {{ was: Record<string, any>, timer: ReturnType<typeof setTimeout>, undo: () => void }} Held */

/** @type {Map<string, Held>} */
let held = new Map();
/** @type {Set<() => void>} */
const listeners = new Set();
const tell = () => listeners.forEach((heard) => heard());

/**
 * @param {Record<string, any>} task  as it was before the tick
 * @param {() => void} undo  takes the tick back, for a second press within the beat
 */
export function holdRow(task, undo) {
  releaseRow(task.id);
  held = new Map(held).set(task.id, { was: task, undo, timer: setTimeout(() => releaseRow(task.id), BEAT_MS) });
  tell();
}

/** @param {string} id */
export function releaseRow(id) {
  const row = held.get(id);
  if (!row) return;
  clearTimeout(row.timer);
  held = new Map(held);
  held.delete(id);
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
