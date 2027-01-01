// @ts-check
/**
 * @file Going down a list of tasks with the keyboard: j and k move to the next
 * and the one before (the row in focus is ringed), Enter opens it (its title
 * is a button), x ticks it and Shift+X picks it. Called by the one keyboard
 * listener (hooks/useGlobalShortcuts.js); a page without rows is left alone.
 */

/** Sent to a row's element to pick it along with others. */
export const CHOOSE_EVENT = "row:choose";

/**
 * @param {string} key
 * @returns {boolean} whether the key was for a row
 */
export function rowKey(key) {
  const lower = key.toLowerCase();
  if (lower !== "j" && lower !== "k" && lower !== "x") return false;
  const rows = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-row-id]")])
    .filter((row) => !row.closest("[inert], [aria-hidden='true']"));
  const at = rows.findIndex((row) => row.contains(document.activeElement));
  if (lower === "x") {
    if (at < 0) return false;
    if (key === "X") rows[at].dispatchEvent(new CustomEvent(CHOOSE_EVENT));
    else /** @type {HTMLElement | null} */ (rows[at].querySelector("[data-row-check]"))?.click();
    return true;
  }
  const next = at < 0 ? rows[0] : rows[Math.max(0, Math.min(rows.length - 1, at + (lower === "j" ? 1 : -1)))];
  const title = /** @type {HTMLElement | null} */ (next?.querySelector("[data-row-title]"));
  title?.focus({ preventScroll: true });
  next?.scrollIntoView?.({ block: "nearest" });
  return !!title;
}
