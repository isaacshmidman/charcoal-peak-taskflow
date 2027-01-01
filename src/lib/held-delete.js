// @ts-check
/**
 * @file Deleting for good, held back until the message offering Undo has
 * gone. Meanwhile the record is only hidden, so Undo has nothing to rebuild.
 *
 * It is carried out when the message goes, when the page is left or closed,
 * and at the latest when Undo would have run out anyway. What was still
 * waiting when the app was closed is noted on the device and carried out on
 * the next visit.
 */
import { useSyncExternalStore } from "react";
import { forgetUndos } from "@/lib/undo-history";

/** As long as `z` remembers an Undo (lib/undo-history.js). */
const LATEST_MS = 2 * 60 * 1000;
const STORED = "heldDeletes";

/** @type {Map<string, { carryOut: () => void }>} */
const waiting = new Map();
/** Hidden: waiting, or being carried out. @type {ReadonlySet<string>} */
let hidden = new Set();
const listeners = new Set();

/** @param {string} key @param {boolean} on */
function hide(key, on) {
  const next = new Set(hidden);
  if (on) next.add(key);
  else next.delete(key);
  hidden = next;
  listeners.forEach((heard) => /** @type {() => void} */ (heard)());
}

/** @returns {string[]} */
function stored() {
  try {
    const list = JSON.parse(localStorage.getItem(STORED) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** @param {string} key @param {boolean} on */
function note(key, on) {
  const rest = stored().filter((each) => each !== key);
  try { localStorage.setItem(STORED, JSON.stringify(on ? [...rest, key] : rest)); } catch { /* storage is off */ }
}

/**
 * Hide `key` now and run `commit` later. Hand `undo` and `gone` to the message.
 *
 * @param {string} key
 * @param {() => unknown} commit  the real delete
 */
export function holdDelete(key, commit) {
  const undo = () => {
    if (!waiting.delete(key)) return;
    clearTimeout(timer);
    note(key, false);
    hide(key, false);
  };
  const carryOut = () => {
    if (!waiting.delete(key)) return;
    clearTimeout(timer);
    forgetUndos(undo);
    Promise.resolve(commit()).then(() => note(key, false)).finally(() => hide(key, false));
  };
  const timer = setTimeout(carryOut, LATEST_MS);
  waiting.set(key, { carryOut });
  note(key, true);
  hide(key, true);
  return { undo, gone: carryOut };
}

/** Carry out everything still waiting. @returns {boolean} whether there was any */
export function flushHeld() {
  const all = [...waiting.values()];
  all.forEach((each) => each.carryOut());
  return all.length > 0;
}

/**
 * What a closed app left waiting: run `commit` for each.
 * @param {(key: string) => unknown} commit
 */
export function finishLeftovers(commit) {
  stored().filter((key) => !waiting.has(key)).forEach((key) => {
    note(key, false);
    commit(key);
  });
}

if (typeof window !== "undefined") window.addEventListener("pagehide", () => { flushHeld(); });

/** @param {() => void} heard */
function subscribe(heard) {
  listeners.add(heard);
  return () => { listeners.delete(heard); };
}

/** The keys to leave off a list. */
export const useHeldDeletes = () => useSyncExternalStore(subscribe, () => hidden);
