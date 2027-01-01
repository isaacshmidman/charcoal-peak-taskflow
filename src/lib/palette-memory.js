// @ts-check
/**
 * @file What was chosen in Search everything for the letters that were typed,
 * so the same letters offer it first next time. Kept on this device.
 */
const KEY = "paletteChosen";
const MOST = 60;

/** @returns {any[][]} [letters, the chosen result], the latest first */
function read() {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(kept) ? kept.filter(Array.isArray) : [];
  } catch {
    return [];
  }
}

/** @param {string} typed */
const letters = (typed) => typed.trim().toLowerCase();

/** @param {string} typed @param {string} chosen the result's key */
export function rememberChosen(typed, chosen) {
  const words = letters(typed);
  if (!words) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify([[words, chosen], ...read().filter(([each]) => each !== words)].slice(0, MOST)));
  } catch { /* the usual order, then */ }
}

/** @param {string} typed @returns {string} the key chosen for these letters before, or "" */
export function chosenBefore(typed) {
  const words = letters(typed);
  return read().find(([each]) => each === words)?.[1] || "";
}
