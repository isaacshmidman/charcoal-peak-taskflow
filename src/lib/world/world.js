// @ts-check
/**
 * @file What stands where on the mountain the app is (lib/world/land.js):
 * base camp, the pages as places round the foot, a mountain for each tag,
 * and the week ahead as the seven faces of the big one.
 *
 * Everything has a spot it goes to by itself, and any of it can be moved by
 * hand. What was moved, and which tags are on the mountain, is kept with the
 * account (backend/world-layout.js).
 */
import { trailsOf } from "@/lib/climb/map";
import { minutesOf } from "@/lib/climb/metres";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { around, EDGE, stepAt, along, wayRound, wayUp } from "./land";

/** @typedef {import("./land").Spot} Spot */
/** @typedef {{ tags: string[] | null, spots: Record<string, Spot> }} Arrangement  `tags`: null until someone chooses, which is the ones used most */
/**
 * @typedef {{ id: string, kind: string, name: string, sub: string, to: string, x: number, z: number,
 *   r?: number, high?: number, open?: number, done?: number, late?: number, way?: any }} Place
 */
/** @typedef {{ key: string, id: string, title: string, done: boolean, late: boolean, time: string, task: any, x: number, z: number, t: number }} Lantern */
/** @typedef {{ day: string, index: number, name: string, short: string, line: Spot[], lanterns: Lantern[], more: number, count: number }} Face */

/** How many tags go on by themselves, and how many there is room for. */
export const BY_THEMSELVES = 8;
export const MOST_TAGS = 16;
/** How many of a day's tasks get a lantern on its way up. */
export const MOST_LANTERNS = 12;

const DEG = Math.PI / 180;
const at = (/** @type {number} */ deg, /** @type {number} */ r) => around(deg * DEG, r);

/** Where each page is, as directions round the mountain and steps from the summit. @type {Record<string, Spot>} */
export const PLACES = {
  climb: [0, 0],
  today: at(3, 52), home: at(-9, 70), camp: at(9, 82), tasks: at(25, 66), calendar: at(45, 74), settings: at(-25, 84),
  notes: at(-41, 68), completed: at(-66, 64), expeditions: at(83, 66), range: at(-104, 66), training: at(-14, 92), deleted: at(131, 66),
};
/** Where tags go, in the order the spots are taken. @type {Spot[]} */
const SPOTS = [
  at(63, 76), at(-86, 80), at(106, 78), at(-126, 76), at(155, 77), at(-151, 76), at(178, 82), at(-55, 90),
  at(30, 93), at(82, 92), at(-106, 94), at(128, 93), at(-139, 96), at(-72, 96), at(168, 101), at(103, 99),
];

/** How much of a mountain so much finished makes: quick at first, then slower, never past 1. @param {number} done */
const grown = (done) => 1 - Math.exp(-done / 45);

/** Only what can be used of a kept arrangement. @param {any} raw @returns {Arrangement} */
export function tidyArrangement(raw) {
  /** @type {Record<string, Spot>} */
  const spots = {};
  for (const [id, spot] of Object.entries(raw?.spots || {})) {
    if (Array.isArray(spot) && spot.length === 2 && spot.every((v) => Number.isFinite(v))) spots[id] = inBounds(/** @type {Spot} */ (spot));
  }
  const tags = Array.isArray(raw?.tags) ? [...new Set(raw.tags.filter((/** @type {unknown} */ t) => typeof t === "string"))].slice(0, MOST_TAGS) : null;
  return { tags: /** @type {string[] | null} */ (tags), spots };
}

/** The nearest spot something can stand on: on the land, and not up the big mountain. @param {Spot} spot @returns {Spot} */
export function inBounds([x, z]) {
  const far = Math.hypot(x, z) || 0.001;
  const to = Math.max(50, Math.min(EDGE - 6, far));
  if (to === far) return [x, z];
  return [(x / far) * to, (z / far) * to];
}

/**
 * Which tags are mountains, in the order they take their spots, and which are not.
 * @template {{ name: string, open: number, done: number, since?: string }} T
 * @param {T[]} all  every tag in use, oldest first
 * @param {string[] | null} chosen
 * @param {Set<string>} [first]  the ones that go on before any other: expeditions under way
 * @param {string} [must]  one that is being looked at, so is on it whatever was chosen
 */
export function tagsOn(all, chosen, first = new Set(), must = "") {
  const on = chosen
    ? /** @type {T[]} */ (chosen.map((name) => all.find((tag) => tag.name === name)).filter(Boolean))
    : [...all].sort((a, b) => Number(first.has(b.name)) - Number(first.has(a.name)) || b.open * 3 + b.done - (a.open * 3 + a.done) || a.name.localeCompare(b.name)).slice(0, BY_THEMSELVES);
  const names = new Set(on.map((tag) => tag.name));
  if (must && !names.has(must) && all.some((tag) => tag.name === must)) {
    if (names.size >= MOST_TAGS) names.delete(on[on.length - 1].name);
    names.add(must);
  }
  return { on: all.filter((tag) => names.has(tag.name)), off: all.filter((tag) => !names.has(tag.name)) };
}

/** Put a tag on the mountain, or take it off. @param {string[]} now  the names on it @param {string} name @param {boolean} on @returns {string[]} */
export function withTag(now, name, on) {
  if (!on) return now.filter((tag) => tag !== name);
  return now.includes(name) || now.length >= MOST_TAGS ? now : [...now, name];
}

/**
 * Everything that stands on the land.
 * @param {{ pages: { id: string, name: string, sub: string, to: string }[],
 *   tags: { name: string, open: number, done: number, late: number }[],
 *   ways?: any[], arrangement: Arrangement,
 *   tagPath: (name: string) => string, wayPath: (name: string) => string }} input
 */
export function worldFor({ pages, tags, ways = [], arrangement, tagPath, wayPath }) {
  const moved = arrangement.spots;
  /** @type {Place[]} */
  const places = [];
  for (const page of pages) {
    const own = PLACES[page.id];
    if (!own) continue;
    // The summit stays where it is: it is the middle of everything.
    const [x, z] = page.id === "climb" ? own : moved[page.id] || own;
    places.push({ ...page, kind: page.id, x, z });
  }

  // A moved tag leaves its spot free; one with no spot of its own takes the next that is clear.
  const taken = places.filter((p) => p.id !== "climb").map((p) => /** @type {Spot} */ ([p.x, p.z]));
  tags.forEach((tag) => { const spot = moved[`tag:${tag.name}`]; if (spot) taken.push(spot); });
  const free = SPOTS.filter((spot) => taken.every(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) > 9));
  for (const tag of tags) {
    const id = `tag:${tag.name}`;
    const spot = moved[id] || free.shift();
    if (!spot) continue;
    const way = ways.find((w) => w.name === tag.name);
    const size = grown(tag.done);
    places.push({
      id, kind: way ? "way" : "tag", name: tag.name, x: spot[0], z: spot[1], way,
      sub: way ? (way.stored.reached ? "climbed" : `${way.at} of ${way.total} ${way.total === 1 ? "step" : "steps"}`) : tag.open ? `${tag.open.toLocaleString("en-US")} to do` : "all done",
      to: way ? wayPath(tag.name) : tagPath(tag.name),
      r: 11 + size * 6 + (way ? 2 : 0), high: 9 + size * 13 + (way ? 3 + way.index * 0.6 : 0),
      open: tag.open, done: tag.done, late: tag.late,
    });
  }
  return { places, trails: trailsBetween(places) };
}

/** The trails join everything to base camp, each place to its nearest neighbour. @param {Place[]} places */
function trailsBetween(places) {
  // Worked out by the paper map's own rule (lib/climb/map.js), which counts in pixels.
  const K = 9;
  const ground = places.filter((p) => p.id !== "climb");
  const home = ground.findIndex((p) => p.id === "home");
  if (home > 0) ground.unshift(...ground.splice(home, 1));
  return trailsOf(/** @type {any} */ (ground.map((p) => ({ id: p.id, kind: p.kind, x: p.x * K, y: p.z * K }))))
    .map(({ from, to, points }) => ({ from, to, points: points.map(([x, y]) => aside([x / K, y / K])) }));
}

/** Nothing goes over the big mountain's foot: a trail that would goes round it. @param {Spot} spot @returns {Spot} */
function aside([x, z]) {
  const far = Math.hypot(x, z) || 0.001;
  return far >= 50 ? [x, z] : [(x / far) * 50, (z / far) * 50];
}

/**
 * The seven faces of the mountain: today at the front, then the week to the
 * right of it, each with its tasks as lanterns on the way up.
 * @param {{ stops: { id: string, task: any, done: boolean, late: boolean }[], waiting?: number }} route  today's
 * @param {any[]} open  open tasks
 * @param {Date} todayStart
 * @returns {Face[]}
 */
export function weekFaces(route, open, todayStart) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayStart);
    date.setDate(date.getDate() + index);
    const day = toDateStr(date);
    const tasks = index === 0
      ? route.stops
      : open.filter((t) => t.due_date === day)
        .sort((a, b) => ((minutesOf(a.task_time) ?? 9999) - (minutesOf(b.task_time) ?? 9999)) || String(a.title).localeCompare(String(b.title)))
        .map((task) => ({ id: task.id, task, done: false, late: false }));
    // What is still to do never gives up its place to what is done.
    const done = tasks.filter((stop) => stop.done);
    const left = tasks.filter((stop) => !stop.done);
    const kept = [...done.slice(-Math.max(1, MOST_LANTERNS - left.length)), ...left].slice(0, MOST_LANTERNS);
    const line = wayUp(index);
    return {
      day, index, line,
      name: index === 0 ? "Today" : index === 1 ? "Tomorrow" : fromDateStr(day).toLocaleDateString("en-US", { weekday: "long" }),
      short: index === 0 ? "Today" : fromDateStr(day).toLocaleDateString("en-US", { weekday: "short" }),
      count: left.length + (index === 0 ? route.waiting || 0 : 0),
      more: tasks.length - kept.length + (index === 0 ? route.waiting || 0 : 0),
      lanterns: kept.map((stop, i) => {
        const t = stepAt(i, kept.length);
        const [x, z] = along(line, t);
        return { key: `task:${stop.id}`, id: stop.id, title: stop.task.title || "Untitled", done: stop.done, late: stop.late, time: stop.task.task_time || "", task: stop.task, x, z, t };
      }),
    };
  });
}

/** How many of an expedition's steps have a lantern at once: the ones about where it has got to. */
const MOST_STEPS = 16;

/**
 * An expedition's way up its own mountain, as one more face after the
 * week's: a lantern for each step, and a tent at each camp.
 * @param {Place} place  its mountain
 * @param {number} index  its place among the faces, 7 or more
 * @param {string} today
 */
export function wayFace(place, index, today) {
  const { way } = place;
  const line = wayRound(place);
  const stepOf = (/** @type {number} */ n) => (n / Math.max(1, way.total)) * 0.94;
  const from = Math.max(0, Math.min(way.total - MOST_STEPS, way.at - 5));
  const lanterns = way.steps.slice(from, from + MOST_STEPS).map((/** @type {any} */ task, /** @type {number} */ i) => {
    const t = stepOf(from + i + 1);
    const [x, z] = along(line, t);
    const done = task.status === "done";
    return { key: `step:${task.id}`, id: task.id, title: task.title || "Untitled", done, late: !done && Boolean(task.due_date) && task.due_date < today, time: "", task, x, z, t };
  });
  return {
    day: `way:${way.name}`, index, name: way.name, short: way.name, line, lanterns, way, place: place.id, at: { x: place.x, z: place.z, high: place.high },
    count: way.left, more: Math.max(0, way.left - lanterns.filter((/** @type {Lantern} */ l) => !l.done).length),
    /** How far up it they are. */
    upTo: way.atTop ? 1 : stepOf(way.at),
    tents: way.camps.map((/** @type {number} */ after, /** @type {number} */ i) => ({ t: stepOf(after), lit: i < way.camp })),
  };
}

/**
 * The way up that one task is climbed by: its expedition's own mountain, or
 * the face of the day it is for, or today's, since that is when it is climbed.
 * @template {{ index: number, day: string, way?: any }} F
 * @param {{ id: string, due_date?: string | null } | null | undefined} task
 * @param {F[]} faces  the week's, then the expeditions'
 * @returns {F}
 */
export function faceFor(task, faces) {
  return (task && (faces.find((f) => f.way?.steps.some((/** @type {any} */ step) => step.id === task.id)) || faces.find((f) => !f.way && f.day === task.due_date))) || faces[0];
}
