// @ts-check
/**
 * @file Where the things of a day go when the day is drawn as a picture:
 * down the column beside Today, or along the arc the sun takes on Home.
 * Pure sums, so they can be tested without drawing anything.
 */
import { DAY_MINUTES } from "./sun.js";

/**
 * @typedef {{ id: string, title: string, start: number | null, end: number | null, isEvent?: boolean, color?: string, time?: string, endTime?: string, task?: any }} Row
 *   A row of `scheduleToday` (lib/home-blocks.js).
 */

/**
 * The stretch of the day worth drawing: from sunrise to after dark, and
 * further when something, or now, falls outside that. Never past either
 * midnight.
 * @param {Row[]} rows
 * @param {number} now  minutes
 * @param {import("./sun.js").SunTimes} sun
 * @param {{ before?: number, after?: number }} [margin]  minutes to show before sunrise and after sunset
 */
export function daySpan(rows, now, sun, { before = 5, after = 100 } = {}) {
  const [rise, set] = sun.always ? [420, 1200] : [sun.sunrise, sun.sunset];
  let from = Math.min(rise - before, now - 20);
  let to = Math.max(set + after, now + 40);
  for (const row of rows) {
    if (row.start == null) continue;
    from = Math.min(from, row.start - 20);
    to = Math.max(to, (row.end ?? row.start) + 30);
  }
  return { from: Math.max(0, Math.floor(from / 15) * 15), to: Math.min(DAY_MINUTES, Math.ceil(to / 15) * 15) };
}

/**
 * Give each thing its own room in a column: as near as it can be to its
 * true place, in order, at least its own height from the next, and all of
 * it between `top` and `bottom`.
 * @param {number[]} wanted   true places, in order
 * @param {number[]} heights
 * @param {number} top
 * @param {number} bottom
 */
export function spread(wanted, heights, top, bottom) {
  const places = [...wanted];
  let edge = top;
  for (let i = 0; i < places.length; i += 1) {
    places[i] = Math.max(places[i], edge);
    edge = places[i] + heights[i];
  }
  edge = bottom;
  for (let i = places.length - 1; i >= 0; i -= 1) {
    places[i] = Math.min(places[i], edge - heights[i]);
    edge = places[i];
  }
  return places;
}

/**
 * What to show when a day has more on it than there is room for: what is
 * still ahead comes first, and what is over goes, the earliest first.
 * @template {Row} T
 * @param {T[]} rows  in time order
 * @param {number} now
 * @param {number} room  how many fit
 */
export function fitRows(rows, now, room) {
  if (rows.length <= room) return { shown: rows, hidden: 0 };
  const over = rows.filter((row) => (row.end ?? row.start ?? 0) < now).length;
  const skip = Math.min(over, rows.length - room);
  return { shown: rows.slice(skip, skip + room), hidden: rows.length - room };
}

/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */

/** @param {Box} a @param {Box} b */
const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** How far from its point a name starts, and half the point itself. */
const UNDER = 10;
const POINT = 7;

/**
 * Where the names along the arc go: under their point where there is room,
 * over it where there isn't, and nowhere (just the point) where neither is
 * free. The earlier one has first claim, so a name never lies on another,
 * or on another thing's point.
 * @param {{ x: number, y: number, drop?: number }[]} points  in time order. `drop`: how far
 *   below the point an "under" name starts, when something is in the way
 * @param {{ width: number, label: { width: number, height: number }, lead?: number | null, over?: number }} room
 *   `width`: of the picture. `lead`: a name starts this far left of its point
 *   (null: it is centred). `over`: how far above the point an "over" name ends
 * @returns {(Box & { side: "under" | "over", align: "left" | "center" | "right" } | null)[]}
 */
export function placeLabels(points, { width, label, lead = null, over = UNDER }) {
  const taken = points.map(({ x, y }) => ({ left: x - POINT, right: x + POINT, top: y - POINT, bottom: y + POINT }));
  return points.map(({ x, y, drop = UNDER }, i) => {
    // Turned inwards near either edge, so none is cut off.
    const align = x > width - label.width * 0.7 ? "right" : x < label.width * 0.55 ? "left" : lead == null ? "center" : "left";
    let left = x - label.width / 2;
    if (align === "right") left = x + 14 - label.width;
    else if (align === "left") left = x - (lead != null && x >= label.width * 0.55 ? lead : 14);
    left = Math.max(0, Math.min(width - label.width, left));
    for (const side of /** @type {const} */ (["under", "over"])) {
      const top = side === "under" ? y + drop : y - over - label.height;
      const box = { left, right: left + label.width, top, bottom: top + label.height };
      if (taken.every((other, j) => j === i || !meets(box, other))) {
        taken.push(box);
        return { ...box, side, align };
      }
    }
    return null;
  });
}

/** "2:00": the time alone, for things already in the order of the day. @param {number} minutes */
export function clock(minutes) {
  const at = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${Math.floor(at / 60) % 12 || 12}:${String(at % 60).padStart(2, "0")}`;
}

/** "2:00 PM", where it stands on its own. @param {number} minutes */
export const fullClock = (minutes) => `${clock(minutes)} ${(minutes % DAY_MINUTES) < 720 ? "AM" : "PM"}`;

/** What to say on opening the app. @param {number} minutes */
export function greeting(minutes) {
  if (minutes < 300) return "Still up?";
  if (minutes < 720) return "Good morning";
  return minutes < 1050 ? "Good afternoon" : "Good evening";
}

/** @param {number} count */
const inWords = (count) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][count] ?? String(count);
/** @param {string} text */
const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}.`;

/**
 * The day in two short sentences: what the clock says next, and how much
 * there is. Once there is nothing left, that it is done, and how tomorrow
 * starts.
 * @param {{ rows: Row[], minutes: number, today: number, late: number, done?: number, tomorrow?: Row | null }} day
 *   `rows` in time order. `done`: tasks finished today. `tomorrow`: its first
 *   thing with a time
 */
export function dayLead({ rows, minutes, today, late, done = 0, tomorrow = null }) {
  const timed = rows.filter((row) => row.start != null);
  const during = timed.find((row) => Number(row.start) <= minutes && Number(row.end ?? row.start) > minutes);
  const next = timed.find((row) => Number(row.start) > minutes);
  const nothingLeft = !today && !late && !during && !next;
  const then = nothingLeft && tomorrow?.start != null ? `Tomorrow starts with ${tomorrow.title} at ${fullClock(tomorrow.start)}.` : "";
  if (nothingLeft && (done || timed.length)) return ["That\u2019s today done.", then].filter(Boolean).join(" ");
  let first = "";
  if (during) first = `${during.title} until ${fullClock(Number(during.end))}.`;
  else if (next) first = Number(next.start) - minutes > 45 ? `Nothing until ${next.title} at ${fullClock(Number(next.start))}.` : `${next.title} at ${fullClock(Number(next.start))}.`;
  else if (timed.length) first = "Nothing more on the clock.";
  const things = today ? `${inWords(today)} ${today === 1 ? "thing" : "things"} today` : "";
  const before = late ? `${inWords(late)} still with you from before` : "";
  const second = things || before ? sentence([things, before].filter(Boolean).join(", and ")) : "Nothing due today.";
  return [first, second, then].filter(Boolean).join(" ");
}

/**
 * What is on at a minute of the day, in a few words: for looking ahead.
 * @param {Row[]} rows
 * @param {number} minutes
 */
export function onAt(rows, minutes) {
  const timed = rows.filter((row) => row.start != null).sort((a, b) => Number(a.start) - Number(b.start));
  // The latest to have begun, when two are on at once.
  const on = timed.filter((row) => Number(row.start) <= minutes && minutes < Math.max(row.end ?? 0, Number(row.start) + 15)).pop();
  if (on) return on.title;
  const next = timed.find((row) => Number(row.start) > minutes);
  if (next) return `Free until ${fullClock(Number(next.start))}`;
  return timed.length ? "Nothing more on the clock" : "Nothing on the clock";
}
