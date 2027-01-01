// @ts-check
/**
 * @file Which tags come first in the menus: the ones pinned, then the ones
 * opened most, then as they came. Kept on this device.
 */
const OPENS = "tagOpens";
const PINS = "tagPins";
/** Said on the window when a tag is pinned or let go, for what shows them in this order. */
export const PINS_CHANGED = "zephyrly:tag-pins";

/** @param {string} key @param {any} empty */
function read(key, empty) {
  try {
    const kept = JSON.parse(window.localStorage.getItem(key) || "null");
    return kept && typeof kept === "object" && Array.isArray(kept) === Array.isArray(empty) ? kept : empty;
  } catch {
    return empty;
  }
}

/** @param {string} key @param {unknown} value */
function write(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* the order is the usual one */ }
}

/** A tag's page was opened. @param {string} tag */
export function noteTagOpened(tag) {
  const opens = read(OPENS, {});
  write(OPENS, { ...opens, [tag]: (Number(opens[tag]) || 0) + 1 });
}

/** @returns {string[]} */
export const pinnedTags = () => read(PINS, []);

/** Pin a tag on top, or let it go. @param {string} tag @returns {string[]} the pins now */
export function togglePin(tag) {
  const pins = pinnedTags();
  const next = pins.includes(tag) ? pins.filter((each) => each !== tag) : [...pins, tag];
  write(PINS, next);
  window.dispatchEvent(new Event(PINS_CHANGED));
  return next;
}

/**
 * Pinned tags first, in the order they were pinned; the rest stay as they are.
 * @param {string[]} names
 * @param {string[]} [pins]
 */
export function pinnedFirst(names, pins = pinnedTags()) {
  return [...pins.filter((pin) => names.includes(pin)), ...names.filter((name) => !pins.includes(name))];
}

/**
 * @template {{ tag: string }} T
 * @param {T[]} tags
 * @returns {T[]}
 */
export function orderTags(tags) {
  const pins = pinnedTags();
  const opens = read(OPENS, {});
  const rank = (/** @type {T} */ { tag }) => (pins.includes(tag) ? pins.length - pins.indexOf(tag) : 0);
  return [...tags].sort((a, b) => rank(b) - rank(a) || (Number(opens[b.tag]) || 0) - (Number(opens[a.tag]) || 0));
}
