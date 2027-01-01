// @ts-check
/**
 * @file What can still be undone. Every message with Undo leaves its way
 * back here, so pressing Undo (or z) again takes back the one before:
 * the last ten, for two minutes. Kept apart from the message that shows
 * them (components/tasks/DeleteToast.jsx) so pages can drop a way back
 * that no longer makes sense. One that can be done again (`redo`) waits a
 * while after its Undo, for Mod+Shift+Z.
 */
const KEEP = 10;
const WINDOW_MS = 2 * 60 * 1000;

/**
 * @typedef {{ id: number, label: string, run: () => any, at: number,
 *   redo?: (() => any) | null, undone?: string }} Way
 *   `undone`: what is true once it has been taken back
 */

/** @type {Way[]} oldest first */
let ways = [];
/** @type {Way[]} taken back and able to be done again, the latest last */
let redos = [];
let lastId = 0;

const young = (/** @type {Way} */ way) => Date.now() - way.at <= WINDOW_MS;
const fresh = () => {
  ways = ways.filter(young);
  redos = redos.filter(young);
};

/**
 * @param {string} label
 * @param {() => any} run
 * @param {{ redo?: (() => any) | null, undone?: string, again?: boolean }} [more]
 *   `again`: this is one being done again, so the others waiting still may be
 */
export function rememberUndo(label, run, { redo = null, undone, again = false } = {}) {
  fresh();
  const way = { id: ++lastId, label, run, at: Date.now(), redo, undone };
  ways = [...ways, way].slice(-KEEP);
  // Something new was done: what was taken back before it stays taken back.
  if (!again) redos = [];
  return way;
}

/** One that was just run, kept in case it is wanted again. @param {Way} way */
export function keepForRedo(way) {
  if (way.redo) redos = [...redos, { ...way, at: Date.now() }].slice(-KEEP);
}

/** The latest one taken back, or null. @returns {Way | null} */
export function takeRedo() {
  fresh();
  const way = redos.pop();
  return way || null;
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
  redos = run ? redos.filter((way) => way.run !== run) : [];
}
