// @ts-check
/**
 * @file The way the sun goes across a picture of a day, and how it is
 * taken along it by hand.
 *
 * The way has three parts: an arc for the stretch of the day that is
 * drawn, and at either end the way down behind the land, which holds the
 * rest of the night to midnight. The arc keeps the clock's own pace. The
 * ends have hours to fit in a hand's width, so they start slowly and
 * gather speed. Pure sums, so they can be tested without drawing anything.
 */
import { DAY_MINUTES } from "./sun.js";

const LAST = DAY_MINUTES - 1;
const clamp = (/** @type {number} */ n, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** How slowly an end begins: 1 would be the same pace all the way down. */
const SLOW = 0.35;
/** How much of an end's hours have gone by, `u` of the way down it. @param {number} u */
const hoursAt = (u) => SLOW * u + (1 - SLOW) * u * u;
/** The other way round. @param {number} hours */
const downAt = (hours) => (Math.sqrt(SLOW * SLOW + 4 * (1 - SLOW) * hours) - SLOW) / (2 * (1 - SLOW));

/**
 * @param {{
 *   width: number, side: number, base: number, rise: number, floor: number, turn?: number,
 *   span: { from: number, to: number },
 * }} shape
 *   `side`: how far in from the edge the arc begins. `base`, `rise`: where
 *   its foot is and how high it gets. `floor`: where the sun's middle is
 *   when it is all the way down. `turn`: how far out it goes on the way.
 */
export function dayPath({ width, side, base, rise, floor, turn = 0, span }) {
  const [x0, x1] = [side, width - side];
  const before = span.from;
  const after = LAST - span.to;

  /**
   * How far along a minute is: 0 to 1 on the arc, under 0 down the near
   * end (-1 is the midnight before), over 1 down the far one (2 is midnight).
   * @param {number} minute
   */
  const along = (minute) => {
    if (minute < span.from) return -downAt(clamp((span.from - minute) / (before || 1)));
    if (minute > span.to) return 1 + downAt(clamp((minute - span.to) / (after || 1)));
    return (minute - span.from) / (span.to - span.from || 1);
  };
  /** The minute at a way along. @param {number} at */
  const minuteAt = (at) => {
    if (at < 0) return span.from - hoursAt(clamp(-at)) * before;
    if (at > 1) return span.to + hoursAt(clamp(at - 1)) * Math.max(0, after);
    return span.from + at * (span.to - span.from);
  };
  const arc = (/** @type {number} */ t) => base - Math.sin(Math.PI * (0.06 + t * 0.88)) * rise;
  // The way down leaves the arc in the direction the arc was going.
  const slope = (Math.PI * 0.88 * Math.cos(Math.PI * 0.06) * rise) / Math.max(1, x1 - x0);
  /** Where a way along is in the picture. @param {number} at @returns {[number, number]} */
  const point = (at) => {
    if (at >= 0 && at <= 1) return [x0 + at * (x1 - x0), arc(at)];
    const u = clamp(at < 0 ? -at : at - 1);
    const down = floor - arc(0);
    const first = Math.min(down, slope * turn * 2);
    const y = arc(0) + first * u + (down - first) * u * u;
    const out = turn * (1 - (1 - u) ** 2);
    return [at < 0 ? x0 - out : x1 + out, y];
  };
  /** The way as an SVG path. @param {number} from @param {number} to */
  const line = (from, to, steps = 48) =>
    `M${Array.from({ length: steps + 1 }, (_, i) => point(from + ((to - from) * i) / steps).map((v) => v.toFixed(1)).join(" ")).join("L")}`;

  return { along, minuteAt, point, line, ends: /** @type {[number, number]} */ ([x0, x1]) };
}

/** How near an end is near enough to be pulled down it, in pixels. */
const CATCH = 14;

/**
 * Take the sun by hand. On the arc it stays under the pointer. Past an end
 * it is pushed on down by whichever way the hand goes, out or down, and
 * brought back the same way. It never jumps: what the two have drifted
 * apart by at an end is made up over the next stretch of the arc.
 * @param {ReturnType<typeof dayPath>} path
 * @param {number} minute  where it is when it is taken
 * @param {{ x: number, y: number }} from  where the pointer is then
 * @param {{ reach?: number }} [options]  how far a hand goes from an end to midnight, in pixels
 * @returns {(to: { x: number, y: number }) => number}  the minute it is at now
 */
export function takeAlong(path, minute, from, { reach = 150 } = {}) {
  const [x0, x1] = path.ends;
  let at = path.along(minute);
  let last = from;
  let slip = from.x - path.point(at)[0];
  return (to) => {
    const [dx, dy] = [to.x - last.x, to.y - last.y];
    last = to;
    // Pulled down beside an end, it goes over it: the way down needn't be found first.
    const near = CATCH / (x1 - x0 || 1);
    const over = dy > Math.abs(dx) && (at < near || at > 1 - near);
    if (at >= 0 && at <= 1 && !over) {
      slip -= Math.sign(slip) * Math.min(Math.abs(slip), Math.abs(dx) * 0.3);
      const x = to.x - slip;
      const past = Math.max(x0 - x, x - x1, 0);
      at = (x - x0) / (x1 - x0 || 1);
      if (past > 0) at = at < 0 ? -clamp((past * 1.6) / reach) : 1 + clamp((past * 1.6) / reach);
    } else {
      const far = at > 0.5;
      const down = clamp(Math.max(0, far ? at - 1 : -at) + (dx * (far ? 1.6 : -1.6) + dy) / reach);
      at = far ? 1 + down : -down;
      if (down === 0) slip = to.x - (far ? x1 : x0);
    }
    return path.minuteAt(at);
  };
}

/** How many minutes the moon takes to cover the sun, half of them on either side of sunset. */
const COVER = 28;
/**
 * How much of the sun the moon has covered: 0 by day, 1 at night, and in
 * between for a while around sunrise and sunset.
 * @param {number} minutes
 * @param {import("./sun.js").SunTimes} sun
 */
export function moonOver(minutes, sun) {
  if (sun.always) return sun.always === "day" ? 0 : 1;
  const risen = clamp((minutes - sun.sunrise) / COVER + 0.5);
  const gone = clamp((minutes - sun.sunset) / COVER + 0.5);
  return Math.max(1 - risen, gone);
}

/**
 * For a day drawn as a column with a window onto part of it: how far the
 * window has to move for a minute outside it to come into view, in minutes.
 * @param {number} minute
 * @param {{ from: number, to: number }} span
 * @param {number} margin  minutes kept clear at the edge
 */
export function windowShift(minute, span, margin) {
  if (minute > span.to - margin) return Math.min(minute - (span.to - margin), Math.max(0, DAY_MINUTES - span.to));
  if (minute < span.from + margin) return Math.max(minute - (span.from + margin), -span.from);
  return 0;
}

/**
 * The minute at a place in such a column. Between the edges it keeps the
 * day's own pace; past them what is left of the night fits in `room`
 * pixels, gathering speed.
 * @param {number} place  pixels from the top edge
 * @param {{ height: number, span: { from: number, to: number }, above: number, below: number }} column
 *   `height`: from the first minute drawn to the last. `above`, `below`: how far a hand can go past each.
 */
export function columnMinute(place, { height, span, above, below }) {
  const pace = (span.to - span.from) / Math.max(1, height);
  const past = Math.max(-place, place - height, 0);
  if (!past) return span.from + place * pace;
  const [left, room] = place < 0 ? [span.from, above] : [LAST - span.to, below];
  const u = clamp(past / Math.max(1, room));
  const first = Math.min(left, pace * room);
  const gone = Math.max(0, first * u + (left - first) * u * u);
  return place < 0 ? span.from - gone : span.to + gone;
}
