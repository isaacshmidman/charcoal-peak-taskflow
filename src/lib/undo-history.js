// @ts-check
/**
 * @file What can still be undone. Every message with Undo leaves its way
 * back here, so pressing Undo (or z) again takes back the one before:
 * the last ten, for two minutes. Kept apart from the message that shows
 * them (components/tasks/DeleteToast.jsx) so pages can drop a way back
 * that no longer makes sense.
 */
const KEEP = 10;
const WINDOW_MS = 2 * 60 * 1000;

/** @typedef {{ id: number, label: string, run: () => any, at: number }} Way */

/** @type {Way[]} oldest first */
let ways = [];
let lastId = 0;

const fresh = () => { ways = ways.filter((way) => Date.now() - way.at <= WINDOW_MS); };

/** @param {string} label @param {() => any} run */
export function rememberUndo(label, run) {
  fresh();
  const way = { id: ++lastId, label, run, at: Date.now() };
  ways = [...ways, way].slice(-KEEP);
  return way;
}

/**
 * Take one out to run it: the one asked for, or else the latest.
 * @param {number} [id]
 * @returns {Way | null}
 */
export function takeUndo(id) {
  fresh();
  const way = id == null ? ways[ways.length - 1] : ways.find((each) => each.id === id);
  if (way) ways = ways.filter((each) => each !== way);
  return way || null;
}

export function canUndoMore() {
  fresh();
  return ways.length > 0;
}

/**
 * Forget the ways back made with `run` (what made it has left the screen),
 * or all of them (something was restored or deleted for good by hand, and
 * running an old one would bring back a second copy).
 * @param {() => any} [run]
 */
export function forgetUndos(run) {
  ways = run ? ways.filter((way) => way.run !== run) : [];
}
