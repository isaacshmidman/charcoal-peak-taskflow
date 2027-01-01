// @ts-check
/**
 * @file Asking for Search everything with words already in it, from a page
 * whose own search came up empty. The one that answers is CommandPalette.
 */
const ASK = "zephyrly:search-everything";

/** @param {string} words */
export const searchEverything = (words) => window.dispatchEvent(new CustomEvent(ASK, { detail: words }));

/** For Search everything itself. @param {(words: string) => void} heard */
export function onSearchEverything(heard) {
  const listen = (/** @type {Event} */ event) => heard(/** @type {CustomEvent} */ (event).detail);
  window.addEventListener(ASK, listen);
  return () => window.removeEventListener(ASK, listen);
}
