// @ts-check
/**
 * @file The time of year where the person is, and what it does to the
 * land: snow along the ridges and on the trees in winter, trees that turn
 * in autumn, new green in spring. The same half of the year is the other
 * season south of the equator, and near it there is only summer.
 *
 * Only the lines and the trees change. What words stand on keeps the
 * colour of its hour, so everything is as easy to read all year.
 */
import { mix, placeOfZone } from "./sun.js";

/** @typedef {"winter" | "spring" | "summer" | "autumn"} Season */

/**
 * @param {Date} date
 * @param {{ lat: number }} [place]
 * @returns {Season}
 */
export function seasonOf(date, place = placeOfZone()) {
  if (Math.abs(place.lat) < 15) return "summer";
  // December, January and February are the first quarter.
  const quarter = Math.floor(((date.getMonth() + 1) % 12) / 3);
  return /** @type {Season[]} */ (["winter", "spring", "summer", "autumn"])[(quarter + (place.lat < 0 ? 2 : 0)) % 4];
}

/** How much of what, from the farthest hill to the nearest: the line of each, and its trees. @type {Record<Season, { rim: [string, number[]], tree: [string, number[]] } | null>} */
const TINTS = {
  winter: { rim: ["#f3f9fb", [0.5, 0.58, 0.66, 0.66, 0.62, 0.5]], tree: ["#e6f1f4", [0.34, 0.32, 0.26, 0.22, 0.2, 0.16]] },
  spring: { rim: ["#a9cf7c", [0.12, 0.16, 0.22, 0.24, 0.24, 0.2]], tree: ["#7fb45f", [0.16, 0.22, 0.34, 0.36, 0.32, 0.26]] },
  summer: null,
  autumn: { rim: ["#e0a65a", [0.12, 0.16, 0.22, 0.26, 0.26, 0.2]], tree: ["#cf6a2a", [0.18, 0.28, 0.48, 0.5, 0.46, 0.38]] },
};

/**
 * The season's lines and trees as CSS variables: `--rim-N` over hill N, and
 * `--tree-N` for the trees that stand on it.
 * @param {{ hill: string[], edge: string[] }} palette
 * @param {Season | null} season  null: the land as it is
 * @param {boolean} dark  the dark theme
 * @returns {Record<string, string>}
 */
export function seasonVars({ hill, edge }, season, dark) {
  const tint = season && TINTS[season];
  /** @type {Record<string, string>} */
  const vars = {};
  const much = dark ? 0.5 : 1;
  hill.forEach((colour, i) => {
    vars[`--rim-${i}`] = tint ? mix(edge[i], tint.rim[0], tint.rim[1][i] * much) : edge[i];
    vars[`--tree-${i}`] = tint ? mix(colour, tint.tree[0], tint.tree[1][i] * (dark ? 0.6 : 1)) : colour;
  });
  return vars;
}
