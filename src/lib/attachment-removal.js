// @ts-check
/**
 * @file Removing a saved file, with time to take it back: it leaves the list
 * at once and is only really removed when the message about it has gone.
 * Kept outside the form, so closing the form changes nothing. A tab closed
 * in between keeps the file.
 */
import { useSyncExternalStore } from "react";
import { showDeleteToast } from "@/components/tasks/DeleteToast";

/**
 * For a message that was replaced by another, which says nothing when that
 * happens: the file goes after this long.
 */
export const LAST_CHANCE_MS = 30_000;

/** @type {ReadonlySet<string>} */
let hidden = new Set();
/** @type {Set<() => void>} */
const listeners = new Set();

/** @param {string} id @param {boolean} gone */
function mark(id, gone) {
  const next = new Set(hidden);
  if (gone) next.add(id);
  else next.delete(id);
  hidden = next;
  listeners.forEach((heard) => heard());
}

/** The ids of files on their way out, live. */
export function useHiddenFiles() {
  return useSyncExternalStore(
    (heard) => { listeners.add(heard); return () => listeners.delete(heard); },
    () => hidden,
  );
}

/**
 * @param {{ id: string, name: string, commit: () => Promise<any>, onUndo?: () => void }} file
 */
export function removeFileLater({ id, name, commit, onUndo }) {
  mark(id, true);
  let done = false;
  const remove = async () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    try {
      await commit();
    } finally {
      mark(id, false);
    }
  };
  const timer = setTimeout(remove, LAST_CHANCE_MS);
  showDeleteToast({
    label: `Removed “${name}”`,
    duration: 7000,
    onGone: remove,
    onUndo: () => {
      // Too late to bring back: let the message say it couldn't be undone.
      if (done) throw new Error("The file has been removed.");
      done = true;
      clearTimeout(timer);
      mark(id, false);
      onUndo?.();
    },
  });
}
