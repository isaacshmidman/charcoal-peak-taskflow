// @ts-check
/**
 * @file The shape of a day's mountain: one line of ground from the meadow
 * where the tent is, up past a ledge for every task, over the top and down
 * the far side. A task worth more is a taller pitch; a tall enough one has
 * a wall in it to be climbed with the hands.
 *
 * Heights count upwards. Distances are in the scene's own units, about one
 * pixel each when it is drawn at its usual size.
 */
import { rng } from "@/lib/sky";

const STEP = 8;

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

const ease = (/** @type {number} */ t) => t * t * (3 - 2 * t);
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));

/**
 * @param {{ metres: number }[]} stops
 * @param {number} seed
 */
export function buildTrail(stops, seed) {
  const r = rng(seed * 7 + 1);
  /** The corners the ground runs between. @type {Array<[number, number]>} */
  const knots = [[-1700, -210], [-1150, -120], [-620, -46], [-260, -8], [0, 0]];
  /** @type {{ x: number, h: number, s: number, wall: number }[]} */
  const ledges = [{ x: 0, h: 0, s: 0, wall: 0 }];
  let [x, h] = [0, 0];
  stops.forEach((stop) => {
    const across = 450 + r() * 110;
    const up = clamp(stop.metres * 2.3, 130, 430);
    const steep = up / across > 0.55;
    const lean = 0.45 + r() * 0.12;
    knots.push([x + 74, h + 3]);
    if (steep) {
      knots.push([x + across * lean, h + up * 0.3], [x + across * lean + 34, h + up * 0.86]);
    } else {
      knots.push([x + across * 0.42, h + up * (0.36 + r() * 0.1)], [x + across * 0.66, h + up * (0.68 + r() * 0.1)]);
    }
    x += across;
    h += up;
    knots.push([x - 78, h - 3], [x, h]);
    ledges.push({ x, h, s: 0, wall: steep ? 1 : 0 });
  });
  const summit = { x, h };
  // Over the top and down.
  const fall = Math.max(260, h * 0.6);
  knots.push([x + 70, h - 4], [x + 210, h - 90], [x + 460, h - 90 - fall * 0.35], [x + 900, h - 90 - fall * 0.7], [x + 1800, h - 160 - fall], [x + 3200, h - 260 - fall * 1.2]);

  const from = knots[0][0];
  const count = Math.floor((knots[knots.length - 1][0] - from) / STEP);
  const xs = new Float32Array(count + 1);
  const hs = new Float32Array(count + 1);
  const ss = new Float32Array(count + 1);
  let k = 0;
  for (let i = 0; i <= count; i += 1) {
    const px = from + i * STEP;
    while (k < knots.length - 2 && px > knots[k + 1][0]) k += 1;
    const [a, b] = [knots[k], knots[k + 1]];
    const t = clamp((px - a[0]) / (b[0] - a[0]), 0, 1);
    // Level where someone stands, rough where they climb.
    const level = Math.min(1, Math.abs(b[1] - a[1]) / 40);
    const rough = (wander(px / 46, seed) * 7 + wander(px / 17, seed + 3) * 2.4) * level * Math.sin(Math.PI * t);
    xs[i] = px;
    hs[i] = a[1] + (b[1] - a[1]) * (level < 1 ? ease(t) : t * 0.75 + ease(t) * 0.25) + rough;
    ss[i] = i ? ss[i - 1] + Math.hypot(STEP, hs[i] - hs[i - 1]) : 0;
  }
  const nearest = (/** @type {number} */ at) => clamp(Math.round((at - from) / STEP), 0, count);
  ledges.forEach((ledge) => { ledge.s = ss[nearest(ledge.x)]; ledge.h = hs[nearest(ledge.x)]; });

  /** The height of the ground at `at`. @param {number} at */
  const heightAt = (at) => {
    const f = clamp((at - from) / STEP, 0, count - 0.001);
    const i = Math.floor(f);
    return hs[i] + (hs[i + 1] - hs[i]) * (f - i);
  };
  /** The point `s` along the ground. @param {number} s @returns {[number, number]} */
  const along = (s) => {
    let [lo, hi] = [0, count];
    const want = clamp(s, 0, ss[count]);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ss[mid] <= want) lo = mid; else hi = mid;
    }
    const f = ss[hi] === ss[lo] ? 0 : (want - ss[lo]) / (ss[hi] - ss[lo]);
    return [xs[lo] + (xs[hi] - xs[lo]) * f, hs[lo] + (hs[hi] - hs[lo]) * f];
  };
  return { ledges, summit, height: h, from, to: from + count * STEP, seed, heightAt, along };
}
/** @typedef {ReturnType<typeof buildTrail>} Trail */
