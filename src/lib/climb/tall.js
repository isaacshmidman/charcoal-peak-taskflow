// @ts-check
/**
 * @file The shape of an expedition's mountain: a picture as wide as the
 * page and as tall as its steps need, to scroll up through. This works out
 * where everything is (the way, the camps, the outline, the trees); the
 * picture itself is drawn by components/climb/expedition/Mountain.jsx.
 */
import { rng } from "@/lib/sky";
import { chance, wander } from "@/lib/climb/terrain";

/** @typedef {[number, number]} Point */
/** @typedef {{ x: number, y: number, side: -1 | 1, t: number }} Spot  `side`: which side of the way its sign is on. `t`: how far along the way, 0 to 1 */

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const f = (/** @type {number} */ n) => n.toFixed(1);

/** A smooth line through points, as many little straight ones. @param {Point[]} points @returns {Point[]} */
export function through(points) {
  /** @type {Point[]} */
  const line = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let s = 0; s < 12; s += 1) {
      const t = s / 12;
      const at = (/** @type {0 | 1} */ k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      line.push([at(0), at(1)]);
    }
  }
  line.push(points[points.length - 1]);
  return line;
}

export const pathOf = (/** @type {Point[]} */ points) => points.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");

/**
 * @param {{ steps: number, camps: number[], width: number, seed: number, left?: number, sky?: number }} about
 *   `left`: how much of the left side is under something else. `sky`: how much room there is over the top
 */
export function tallMountain({ steps, camps, width, seed, left = 0, sky = 340 }) {
  // Too narrow for signs on both sides of the way: it goes up the left.
  const phone = width < 700;
  const slim = width - left < 760;
  const n = Math.max(1, steps);
  const row = phone ? 92 : 98;
  const rest = phone ? 104 : 118;
  const top = sky;
  const room = width - left;
  const middle = slim ? left + 76 : left + room * 0.5;

  // Up from the foot: every step a row, every camp a place to stop.
  const foot = top + n * row + camps.length * rest + 40;
  const height = foot + (phone ? 226 : 150);
  let y = foot;
  /** How far the way swings out: less the nearer the top. @param {number} at */
  const swing = (at) => clamp((at - top) * 0.22, 0, slim ? 34 : Math.min(150, room * 0.15));
  /** @type {Point[]} */
  const points = [[middle, foot]];
  /** @type {{ x: number, y: number, side: -1 | 1 }[]} */
  const stops = [];
  /** @type {{ x: number, y: number, side: -1 | 1, index: number, after: number }[]} */
  const tents = [];
  /** @type {number[]} */
  const stopAt = [];
  /** @type {number[]} */
  const tentAt = [];
  let side = /** @type {-1 | 1} */ (1);
  for (let i = 0; i < n; i += 1) {
    y -= row;
    const last = i === n - 1;
    const x = last ? middle : middle + side * swing(y) * (0.72 + chance(i, seed) * 0.28);
    stops.push({ x, y: last ? top : y, side: slim ? 1 : side });
    points.push([x, last ? top : y]);
    stopAt.push(points.length - 1);
    side = /** @type {-1 | 1} */ (-side);
    const camp = camps.indexOf(i + 1);
    if (camp >= 0) {
      y -= rest;
      const cx = middle + side * swing(y) * 0.5;
      tents.push({ x: cx, y, side: slim ? 1 : side, index: camp, after: i + 1 });
      points.push([cx, y]);
      tentAt.push(points.length - 1);
      side = /** @type {-1 | 1} */ (-side);
    }
  }
  const line = through(points);
  const far = [0];
  for (let i = 1; i < line.length; i += 1) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = far[far.length - 1];
  /** How far along the way the point that was given `i`th is. @param {number} i */
  const tOf = (i) => far[Math.min(far.length - 1, i * 12)] / length;
  /** The place `t` of the way up. @param {number} t @returns {Point} */
  const at = (t) => {
    const want = clamp(t, 0, 1) * length;
    let lo = 0;
    let hi = far.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (far[mid] <= want) lo = mid; else hi = mid; }
    const part = (want - far[lo]) / (far[hi] - far[lo] || 1);
    return [line[lo][0] + (line[hi][0] - line[lo][0]) * part, line[lo][1] + (line[hi][1] - line[lo][1]) * part];
  };

  /** The way as far as `t`, as points. @param {number} t */
  const upTo = (t) => {
    const end = far.findIndex((d) => d >= clamp(t, 0, 1) * length);
    return end < 0 ? line : [...line.slice(0, end), at(t)];
  };

  // The outline: a point at the top, wider and wider to the foot.
  /** @param {-1 | 1} way @returns {Point[]} */
  const edge = (way) => {
    /** @type {Point[]} */
    const out = [[middle, top - 6]];
    for (let down = 14; top + down < height; down += 26) {
      const wide = down * (phone ? 0.5 : 0.62) + (down / 420) ** 2 * 60;
      const rough = wander(down / 90, seed + (way > 0 ? 3 : 8)) * Math.min(46, down * 0.24) + wander(down / 34, seed + (way > 0 ? 5 : 11)) * Math.min(13, down * 0.1);
      out.push([middle + way * Math.max(8 + down * 0.1, wide + rough), top + down]);
      if (wide > width + 60) break;
    }
    out.push([out[out.length - 1][0], height]);
    return out;
  };
  const [west, east] = [edge(-1), edge(1)];
  const outline = `${pathOf([...west].reverse())}${east.map(([x, py]) => `L${f(x)} ${f(py)}`).join("")}Z`;

  // The side away from the light, down from the top in steps.
  /** @type {Point[]} */
  const crest = [[middle, top - 6]];
  for (let down = 40; top + down < height; down += 74) crest.push([middle + (phone ? 40 : 26) + down * 0.05 + wander(down / 150, seed + 21) * Math.min(120, down * 0.3), top + down]);
  crest.push([crest[crest.length - 1][0], height]);
  const shade = `${pathOf(crest)}${[...east].reverse().map(([x, py]) => `L${f(x)} ${f(py)}`).join("")}Z`;

  /** How much of the mountain, from the top, is under snow, rock and trees. */
  const tall = height - top;
  const snowTo = top + clamp(tall * 0.26, 90, 900);
  const treesFrom = top + tall * 0.6;
  const toothed = (/** @type {number} */ base, /** @type {number} */ s, /** @type {number} */ deep) => {
    /** @type {Point[]} */
    const teeth = [];
    for (let x = -20; x <= width + 40; x += 22) teeth.push([x, base + (teeth.length % 2 ? 1 : -0.4) * deep * (0.4 + chance(teeth.length, s)) + wander(x / 170, s) * deep * 1.6]);
    return teeth;
  };
  const snow = `M-20 0H${width + 40}${[...toothed(snowTo, seed + 31, 34)].reverse().map(([x, py]) => `L${f(x)} ${f(py)}`).join("")}Z`;

  /** Streaks of snow and lines of rock, so it is not one flat colour. @type {{ d: string, kind: "rock" | "snow" }[]} */
  const marks = [];
  const r = rng(seed * 7 + 3);
  for (let my = top + 110; my < height - 60; my += 46 + r() * 34) {
    const reach = Math.min(width, (my - top) * 0.6);
    const x = middle + (r() - 0.5) * 2 * reach;
    const long = 26 + r() * 64;
    marks.push({ kind: my < snowTo + 260 && my > snowTo ? "snow" : "rock", d: `M${f(x)} ${f(my)}l${f(long * 0.4)} ${f(-7 - r() * 7)}l${f(long * 0.6)} ${f(9 + r() * 8)}l${f(-long * 0.5)} ${f(-3)}Z` });
  }

  /** Faces of rock, one side to the light and one away from it. @type {{ lit: string, dim: string }[]} */
  const crags = [];
  for (let cy = snowTo + 60, i = 0; cy < treesFrom + 160; cy += 150 + r() * 120, i += 1) {
    const away = i % 2 ? 1 : -1;
    const x = middle + away * (room * 0.3 + r() * room * 0.2);
    const [across, deep2] = [60 + r() * 90, 90 + r() * 110];
    crags.push({
      lit: `M${f(x)} ${f(cy)}l${f(-across)} ${f(deep2)}l${f(across * 0.5)} ${f(-deep2 * 0.16)}l${f(across * 0.62)} ${f(deep2 * 0.2)}Z`,
      dim: `M${f(x)} ${f(cy)}l${f(across * 0.12)} ${f(deep2 * 1.04)}l${f(across * 0.5)} ${f(-deep2 * 0.2)}l${f(across * 0.4)} ${f(deep2 * 0.1)}Z`,
    });
  }
  /** Goats, where there is grass to look for. @type {{ x: number, y: number, flip: boolean }[]} */
  const goats = [];
  if (!slim) for (let gy = snowTo + 320, i = 0; gy < treesFrom; gy += 700, i += 1) goats.push({ x: middle + (i % 2 ? -1 : 1) * room * 0.36, y: gy, flip: i % 2 === 0 });

  /** Trees, thinning out as it gets higher. @type {{ x: number, y: number, h: number }[]} */
  const trees = [];
  const wood = phone ? 0.34 : 0.62;
  for (let ty = treesFrom; ty < height + 20; ty += 17) {
    const thick = (ty - treesFrom) / (height - treesFrom);
    const many = Math.round((1 + thick * 7) * wood * (width / (phone ? 390 : 900)));
    for (let i = 0; i < many; i += 1) {
      const x = r() * width;
      // Not on the way, nor where its signs are.
      const nearest = stops.concat(tents).reduce((best, s) => (Math.abs(s.y - ty) < Math.abs(best.y - ty) ? s : best), stops[0]);
      const away = slim ? x > middle - 62 && x < middle + 300 : Math.abs(x - nearest.x) < 300;
      if (away && ty < foot + 24) continue;
      trees.push({ x, y: ty + r() * 14, h: (24 + r() * 26) * (0.7 + thick * 0.7) });
    }
  }
  trees.sort((a, b) => a.y - b.y);

  return {
    width, height, slim, top, foot, middle, line, length, at, upTo, outline, shade, snow, snowTo, marks, crags, goats, trees, treesFrom,
    /** @type {Spot[]} */
    stops: stops.map((s, i) => ({ ...s, t: tOf(stopAt[i]) })),
    tents: tents.map((s, i) => ({ ...s, t: tOf(tentAt[i]) })),
    base: /** @type {Spot} */ ({ x: points[0][0], y: points[0][1], side: 1, t: 0 }),
  };
}
/** @typedef {ReturnType<typeof tallMountain>} Tall */

/** Where on the way somebody with `at` steps done stands: at the camp, once they have reached one. @param {Tall} tall @param {number} at */
export function standsAt(tall, at) {
  if (!at) return 0;
  const tent = tall.tents.find((s) => s.after === at);
  return (tent || tall.stops[Math.min(at, tall.stops.length) - 1]).t;
}
