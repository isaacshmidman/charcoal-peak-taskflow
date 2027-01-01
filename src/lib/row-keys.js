// @ts-check
/**
 * @file Going down a list of tasks with the keyboard: j and k move to the next
 * and the one before, Enter opens it (its title is a button), x ticks it and
 * Shift+X picks it. The row moved to is marked, a quiet fill (data-marked);
 * once one is, the up and down arrows move the mark too, and until then they
 * scroll. With a row marked, Home and End go to the first and the last, and
 * "." opens its menu. d opens its date and Delete deletes it. Called by the one keyboard
 * listener (hooks/useGlobalShortcuts.js); a page without rows is left alone.
 */
import { isMacLike } from "@/lib/shortcuts";

/** Sent to a row's element to pick it along with others. */
export const CHOOSE_EVENT = "row:choose";

/** The marked row's id, kept so a row drawn again elsewhere keeps its mark. */
let marked = "";

/** Where focus may go while the row it came from stays marked. */
const OVER_THE_LIST = '[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]';

function unmark() {
  marked = "";
  document.querySelectorAll("[data-marked]").forEach((row) => row.removeAttribute("data-marked"));
}

/** A press or focus somewhere else in the page ends the mark. @param {Event} e */
function elsewhere(e) {
  const on = /** @type {Element} */ (e.target);
  const row = document.querySelector("[data-marked]");
  if (marked && !row?.contains(on) && !on.closest?.(OVER_THE_LIST)) unmark();
}

/** Tab is the browser's own way round, with the browser's own ring. @param {KeyboardEvent} e */
const tabbed = (e) => { if (e.key === "Tab" && marked) unmark(); };

/** @param {HTMLElement} row */
function mark(row) {
  unmark();
  marked = row.dataset.rowId || "";
  row.setAttribute("data-marked", "");
  // The same listeners each time, so they are only added once.
  document.addEventListener("focusin", elsewhere);
  document.addEventListener("pointerdown", elsewhere);
  document.addEventListener("keydown", tabbed);
}

/** @param {HTMLElement | undefined} row @returns {boolean} whether it could be gone to */
function goTo(row) {
  const title = /** @type {HTMLElement | null} */ (row?.querySelector("[data-row-title]"));
  if (!row || !title) return false;
  mark(row);
  title.focus({ preventScroll: true });
  row.scrollIntoView?.({ block: "nearest" });
  return true;
}

/**
 * A row just drawn: if it is the marked one, moved to another part of the
 * page by a change of date, it takes the mark and the focus again.
 * @param {HTMLElement | null} row
 */
export function keepMark(row) {
  if (!row || !marked || row.dataset.rowId !== marked) return;
  mark(row);
  // After whatever closed has given focus back, to a thing no longer there.
  setTimeout(() => { if (document.activeElement === document.body && row.isConnected) goTo(row); }, 60);
}

/**
 * @param {string} key
 * @returns {boolean} whether the key was for a row
 */
export function rowKey(key) {
  const lower = key.toLowerCase();
  const arrow = key === "ArrowUp" || key === "ArrowDown";
  // A Mac's Delete key is what others call Backspace.
  const drop = key === "Delete" || (key === "Backspace" && isMacLike());
  const end = key === "Home" || key === "End";
  if (!["j", "k", "x", "d", "."].includes(lower) && !arrow && !end && !drop) return false;
  // A menu or a list of choices has these keys for itself.
  if (document.activeElement?.closest("[role='menu'], [role='listbox']")) return false;
  const rows = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-row-id]")])
    .filter((row) => !row.closest("[inert], [aria-hidden='true']"));
  const at = rows.findIndex((row) => row.contains(document.activeElement));
  const to = (/** @type {number} */ step) => goTo(rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + step))]);
  if (lower === "j" || lower === "k") return to(lower === "j" ? 1 : -1);
  if (at < 0) return false;
  const row = rows[at];
  // These have their own work until a row is marked: the page scrolls.
  if (arrow || end || lower === ".") {
    if (!row.hasAttribute("data-marked")) return false;
    if (arrow) return to(key === "ArrowDown" ? 1 : -1);
    if (end) return goTo(rows[key === "Home" ? 0 : rows.length - 1]);
    // While choosing there is no menu, as with a right-press.
    if (row.querySelector("[data-row-title][aria-pressed]")) return false;
    // As the Menu key asks, so the row opens its own beside itself.
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    return true;
  }
  if (lower === "x") {
    if (key === "X") row.dispatchEvent(new CustomEvent(CHOOSE_EVENT));
    else /** @type {HTMLElement | null} */ (row.querySelector("[data-row-check]"))?.click();
    return true;
  }
  // While rows are being chosen, a press on one only picks it.
  if (row.querySelector("[data-row-title][aria-pressed]")) return false;
  const button = /** @type {HTMLElement | null} */ (row.querySelector(drop ? "[data-row-delete]" : "[data-row-date]"));
  if (!button) return false;
  if (!drop) {
    // The mark stays, so the row is still the one being changed.
    mark(row);
    button.click();
    return true;
  }
  const next = rows[at + 1] || rows[at - 1];
  button.click();
  // The mark goes on to the next one, unless the delete stopped to ask.
  setTimeout(() => { if (next?.isConnected && !document.querySelector("[role='dialog'][data-state='open']")) goTo(next); }, 0);
  return true;
}
