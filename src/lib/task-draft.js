// @ts-check
/**
 * @file What the task form hands to its next opening, kept in memory only:
 * a new task closed before it was saved (for "Bring it back"), and which
 * copy should open with its title selected.
 */
/** @typedef {{ form: Record<string, any>, files: any[], read?: any }} Draft  `read`: what was understood from its title */

/** @type {{ key: string, draft: Draft } | null} */
let kept = null;
let count = 0;

/**
 * Keep the latest unsaved new task. Returns its name, to open the form with
 * `{ draftKey }`.
 * @param {Draft} draft
 */
export function keepDraft(draft) {
  count += 1;
  kept = { key: `draft-${count}`, draft };
  return kept.key;
}

/** @param {string | undefined} key @returns {Draft | null} */
export const readDraft = (key) => (key && kept?.key === key ? kept.draft : null);

let selectId = "";
/** @param {string} id */
export function selectTitleOnOpen(id) {
  selectId = id;
}
/** True once, for the task asked for. @param {string | undefined} id */
export function takeSelectTitle(id) {
  if (!id || id !== selectId) return false;
  selectId = "";
  return true;
}
