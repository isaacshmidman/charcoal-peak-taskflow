// @ts-check
/**
 * @file Printing with the map open prints the map, filling the page. Only a
 * script can know how big the sheet was drawn, so it is measured here as
 * printing starts; the rest is in index.css ("the map on paper"). The sheet
 * keeps its size and is zoomed, so nothing on it is drawn or laid out again.
 */

/** What fits inside 8mm margins on both A4 and Letter, in CSS px. */
const PAGE = { long: 990, short: 725 };
const SET = ["--map-zoom", "--map-frame-w", "--map-frame-h", "--map-sheet-w", "--map-sheet-h"];

/** @type {HTMLStyleElement | null} */
let turn = null;
/** Where the sheet was scrolled to, put back afterwards. */
let scrolled = 0;

export function fitMapToPage() {
  const frame = /** @type {HTMLElement | null} */ (document.querySelector(".map-frame"));
  const sheet = /** @type {HTMLElement | null} */ (frame?.querySelector(".map-world"));
  if (!frame || !sheet) return;
  const { offsetWidth: width, offsetHeight: height } = sheet;
  const across = width >= height;
  const zoom = Math.min((across ? PAGE.long : PAGE.short) / width, (across ? PAGE.short : PAGE.long) / height);
  const values = [String(zoom), `${frame.offsetWidth}px`, `${frame.offsetHeight}px`, `${width}px`, `${height}px`];
  SET.forEach((name, i) => document.documentElement.style.setProperty(name, values[i]));
  scrolled = sheet.parentElement?.scrollTop || 0;
  turn?.remove();
  turn = document.createElement("style");
  turn.textContent = `@page { size: ${across ? "landscape" : "portrait"}; margin: 8mm; }`;
  document.head.appendChild(turn);
}

export function afterMapPrint() {
  if (!turn) return;
  turn.remove();
  turn = null;
  SET.forEach((name) => document.documentElement.style.removeProperty(name));
  const scroller = document.querySelector(".map-scroll");
  if (scroller) scroller.scrollTop = scrolled;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeprint", fitMapToPage);
  window.addEventListener("afterprint", afterMapPrint);
}
