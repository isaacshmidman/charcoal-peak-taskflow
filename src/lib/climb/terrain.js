// @ts-check
/** @file Chance that comes out the same every time, for scattering things about. */

/** Smooth wandering between -1 and 1. @param {number} x @param {number} seed */
export function wander(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const at = (/** @type {number} */ n) => {
    let h = Math.imul(n ^ (seed * 374761393), 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const t = f * f * (3 - 2 * f);
  return at(i) + (at(i + 1) - at(i)) * t;
}

/** A number between 0 and 1 that belongs to `n`. @param {number} n @param {number} seed */
export const chance = (n, seed) => (wander(n, seed) + 1) / 2;
