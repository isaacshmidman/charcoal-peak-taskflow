// @ts-check
/**
 * @file Where the board by date opens. Today has to be in sight, and what is
 * at the top edge has to be the top of a hill: scrolled to anywhere else, a
 * hill's name is cut in half under the page's head.
 */

/** As much of Today as counts as seeing it: its name and a task. */
const SEEN = 150;

/**
 * @param {{
 *   tops: number[],     // each hill's top, farthest first, in page pixels as first drawn
 *   today: number,      // Today's place in `tops`
 *   head: number,       // where the page's head ends
 *   view: number,       // the window's height, less what stands at its foot
 *   ridge: number,      // how far a hill's ridge rises over its top
 *   most: number,       // as far as the page scrolls
 * }} page
 * @returns {number} how far to scroll; 0 to stay
 */
export function openingScroll({ tops, today, head, view, ridge, most }) {
  const seen = (/** @type {number} */ scroll) => tops[today] - scroll <= view - SEEN;
  if (today < 0 || seen(0)) return 0;
  // Each hill brought up under the head, ridge and all.
  const edges = tops.slice(0, today + 1).map((top) => Math.max(0, Math.round(top - ridge - head)));
  // The first that brings Today into sight shows the most of what is ahead.
  // A short page may not reach it: then the last hill it does reach.
  const within = edges.filter((edge) => edge <= most);
  return within.find(seen) ?? within[within.length - 1] ?? 0;
}
