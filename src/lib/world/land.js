// @ts-check
/**
 * @file The land the app stands on, as numbers: how high the ground is at
 * any point of it. The big mountain in the middle has seven spurs, one for
 * each day of the week ahead, so going round it is going through the week;
 * every tag on it is a mountain of its own, as big as what was finished on
 * it. components/world/engine draws it.
 *
 * Distances are in "steps": the land is a round of about 104 of them, with
 * the summit at (0, 0). x is east, z is south, y is up.
 */
import { rng } from "@/lib/sky";

/** @typedef {[number, number]} Spot  x, z */
/** @typedef {{ x: number, z: number, r: number, high: number, seed?: number }} Peak */

/** How far the land goes before it falls away into the clouds. */
export const EDGE = 104;
/** The big mountain: how high, and how far its foot reaches. */
export const SUMMIT = 52;
export const FOOT = 47;
/** One day of the week is this much of the way round. */
export const DAY_TURN = (Math.PI * 2) / 7;
/** Where the clouds lie. */
export const CLOUDS = -7;

/** A direction round the mountain, 0 at the front (south) and going round to the right (east), as a spot. @param {number} turn @param {number} r @returns {Spot} */
export const around = (turn, r) => [Math.sin(turn) * r, Math.cos(turn) * r];
/** The other way: which direction a spot is in. @param {number} x @param {number} z */
export const turnOf = (x, z) => Math.atan2(x, z);
/** The shortest way from one direction to another, -π to π. @param {number} from @param {number} to */
export const turnBetween = (from, to) => ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

/** The day whose face of the mountain is seen from a direction: 0 today, 6 a week from yesterday. @param {number} turn */
export const dayFacing = (turn) => ((Math.round(turn / DAY_TURN) % 7) + 7) % 7;

/** Smooth noise from 0 to 1, the same every time. @param {number} seed */
export function noise(seed) {
  const r = rng(seed);
  const grid = Float32Array.from({ length: 4096 }, () => r());
  return (/** @type {number} */ x, /** @type {number} */ y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let u = x - xi;
    let v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const row = (yi & 63) << 6;
    const under = ((yi + 1) & 63) << 6;
    const [l, k] = [xi & 63, (xi + 1) & 63];
    const a = grid[row | l];
    const c = grid[under | l];
    const top = a + (grid[row | k] - a) * u;
    return top + (c + (grid[under | k] - c) * u - top) * v;
  };
}

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The land with these mountains on it.
 * @param {{ peaks: Peak[], flat?: { x: number, z: number, r: number }[], lake?: { x: number, z: number, r: number } | null, crack?: { x: number, z: number } | null }} what
 *   `flat`: where something stands, so the ground there is level. `crack`: the crevasse
 */
export function landWith({ peaks, flat = [], lake = null, crack = null }) {
  const rough = noise(41);
  const fine = noise(97);

  /** The ground with nothing levelled. @param {number} x @param {number} z */
  const raw = (x, z) => {
    const far = Math.hypot(x, z);
    let h = 1.6 + (rough(x * 0.045 + 9, z * 0.045 + 9) - 0.4) * 5 + (fine(x * 0.16, z * 0.16) - 0.5) * 1.1;

    // The big one: a spur for each day, gullies between, rougher as it gets steeper.
    const turn = Math.atan2(x, z);
    const spur = Math.cos(turn * 7);
    const foot = FOOT + spur * 6 + (rough(x * 0.05 + 30, z * 0.05 + 3) - 0.5) * 7;
    if (far < foot) {
      const p = 1 - far / foot;
      const body = 0.34 * p + 0.66 * p ** 1.75;
      const ribs = spur * 5.2 * p ** 0.8 * (1 - p) * 1.7;
      const crags = ((rough(x * 0.13 + 7, z * 0.13 + 5) - 0.5) * 9 + (fine(x * 0.31, z * 0.31) - 0.5) * 3.6) * Math.min(1, p * 2.2) * (1 - p ** 3);
      h = h * (1 - p) + body * SUMMIT + ribs + crags;
    }

    for (const peak of peaks) {
      const d = Math.hypot(x - peak.x, z - peak.z);
      const seed = peak.seed || 1;
      const reach = peak.r * (1 + (rough(x * 0.09 + seed, z * 0.09 + seed * 2) - 0.5) * 0.5);
      if (d >= reach) continue;
      const p = 1 - d / reach;
      const bumps = (rough(x * 0.2 + seed * 3, z * 0.2) - 0.5) * peak.high * 0.34 + (fine(x * 0.42, z * 0.42 + seed) - 0.5) * peak.high * 0.14;
      // Two mountains that meet are one massif, not one on the other's back.
      const top = 1.2 + (0.4 * p + 0.6 * p ** 1.7) * peak.high + bumps * Math.min(1, p * 2.5) * (1 - p ** 2);
      const k = 1.6;
      const over = Math.max(0, k - Math.abs(h - top)) / k;
      h = Math.max(h, top) + over * over * k * 0.25;
    }
    return h;
  };

  const pads = flat.map((pad) => ({ ...pad, h: Math.max(0.6, raw(pad.x, pad.z)) }));

  /** How high the ground is. @param {number} x @param {number} z */
  const height = (x, z) => {
    let h = raw(x, z);
    for (const pad of pads) {
      const d = Math.hypot(x - pad.x, z - pad.z);
      if (d < pad.r * 1.9) h += (pad.h - h) * (1 - smooth(pad.r * 0.75, pad.r * 1.9, d));
    }
    if (lake) {
      const d = Math.hypot((x - lake.x) * 0.8, z - lake.z);
      if (d < lake.r * 1.7) h += (-1.6 - h) * (1 - smooth(lake.r * 0.7, lake.r * 1.7, d));
    }
    if (crack) {
      const down = (x - crack.x) * 0.8 + (z - crack.z) * 0.6;
      const across = (x - crack.x) * -0.6 + (z - crack.z) * 0.8 + Math.sin(down * 0.7) * 0.7;
      if (Math.abs(down) < 11) h -= 6.5 * (1 - smooth(0.4, 1.9, Math.abs(across))) * (1 - smooth(6, 11, Math.abs(down)));
    }
    const far = Math.hypot(x, z) + (rough(x * 0.06 + 50, z * 0.06 + 50) - 0.5) * 16;
    if (far > EDGE - 14) h -= smooth(EDGE - 14, EDGE + 12, far) * 26;
    return h;
  };
  return { height };
}

/**
 * The way up one day's face, from the foot to just under the summit, as
 * spots. It winds about the spur as a path does.
 * @param {number} day  0 today … 6
 * @param {number} [parts]
 * @returns {Spot[]}
 */
export function wayUp(day, parts = 90) {
  return Array.from({ length: parts + 1 }, (_, i) => {
    const t = i / parts;
    const r = 46 - 43.4 * t;
    const swing = Math.sin(t * Math.PI * 7) * Math.min(0.3, 2.1 / r) * (1 - t * 0.55);
    return around(day * DAY_TURN + swing, r);
  });
}

/**
 * The way up a mountain of its own (a tag's): round it once and a bit,
 * from the side that faces out to its top.
 * @param {{ x: number, z: number, r?: number }} peak
 * @param {number} [parts]
 * @returns {Spot[]}
 */
export function wayRound({ x, z, r = 12 }, parts = 110) {
  const out = Math.atan2(x, z);
  return Array.from({ length: parts + 1 }, (_, i) => {
    const t = i / parts;
    const [dx, dz] = around(out - 0.7 + t * Math.PI * 2.5, r * 0.8 * (1 - t) ** 0.9 + 0.5);
    return [x + dx, z + dz];
  });
}

/** How far up a day's way its `i`th task of `n` stands, 0 to 1. @param {number} i @param {number} n */
export const stepAt = (i, n) => (n < 2 ? 0.42 : 0.1 + (i / (n - 1)) * (0.2 + 0.56 * Math.min(1, n / 7)));

/** The spot `t` of the way along a line of spots. @param {Spot[]} line @param {number} t @returns {Spot} */
export function along(line, t) {
  const at = Math.max(0, Math.min(1, t)) * (line.length - 1);
  const i = Math.min(line.length - 2, Math.floor(at));
  const f = at - i;
  return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f];
}

/**
 * Whether the ground is in the way between two points of the air.
 * @param {(x: number, z: number) => number} height
 * @param {{ x: number, y: number, z: number }} from @param {{ x: number, y: number, z: number }} to
 */
export function isHidden(height, from, to, steps = 26) {
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (height(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) > from.y + (to.y - from.y) * t + 0.35) return true;
  }
  return false;
}
