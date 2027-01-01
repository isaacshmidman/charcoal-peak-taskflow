// @ts-check
/**
 * @file The blank notes this tab has made and nothing has been typed into.
 * Only these are ever thrown away unasked: a note that is blank for any
 * other reason (made on another device, or typed in and emptied) stays.
 */
const KEY = "zephyrly_blank_notes";

/** @returns {string[]} */
export function blankIds() {
  try {
    const ids = JSON.parse(sessionStorage.getItem(KEY) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** @param {string[]} ids */
function keep(ids) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Without it the blank note simply stays.
  }
}

/** A blank note was just made here. @param {string} id */
export const madeBlank = (id) => keep([...blankIds().filter((one) => one !== id), id]);

/** It has been typed in, or dealt with. @param {string} id */
export function notBlank(id) {
  const ids = blankIds();
  if (ids.includes(id)) keep(ids.filter((one) => one !== id));
}
