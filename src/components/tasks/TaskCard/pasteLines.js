// @ts-check
/** @file A pasted list, as the parts it makes: one a line, without its bullets, numbers or boxes. */

const MARK = /^\s*(?:(?:[-*•–]|\d{1,3}[.)])(?:\s+|$))?(?:\[[ xX]?\](?:\s+|$))?/;

/** @param {string} text @returns {string[]} */
export function pastedLines(text) {
  return text.split(/\r\n|\r|\n/).map((line) => line.replace(MARK, "").trim()).filter(Boolean);
}
