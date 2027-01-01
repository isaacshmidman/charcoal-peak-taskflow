// @ts-check
/**
 * @file The map: the whole app as one sheet of country. It is the land the
 * 3D mountain stands on (lib/world/world.js) seen from straight above: the
 * same places on the same sides of today's mountain, moved where someone
 * moved them, the same trails between them, and a mountain for every tag
 * that grows with what has been finished on it. This is where each thing
 * goes on the paper; components/map draws it.
 *
 * Everything keeps its place: a new tag gets the next free spot and moves
 * nothing, so the map can be learned.
 */
import { rng } from "@/lib/sky";

/** @typedef {[number, number]} Point */
/**
 * @typedef {{ id: string, kind: string, x: number, y: number, name: string, sub: string, to: string, r?: number,
 *   high?: number, open?: number, done?: number, late?: number, way?: import("./expedition").Way, below?: boolean }} Place
 *   `r` and `high`: how wide and how high its mountain is, for the ones that are one
 */

/** Tags the map has room for; the rest are written in its margin. */
export const ROOM = 16;

/** How much of a mountain so much finished makes: quick at first, then slower, never past 1. @param {number} done */
export const grown = (done) => 1 - Math.exp(-done / 45);

/**
 * How every tag is doing.
 * @param {{ name: string, created_date?: string }[]} saved
 * @param {any[]} tasks
 * @param {string} today
 */
export function tagsOnMap(saved, tasks, today) {
  /** @type {Map<string, { name: string, since: string, open: number, done: number, late: number }>} */
  const all = new Map();
  const at = (/** @type {string} */ name, /** @type {string} */ since) => {
    const there = all.get(name);
    if (there) { if (since && since < there.since) there.since = since; return there; }
    const made = { name, since: since || "9999", open: 0, done: 0, late: 0 };
    all.set(name, made);
    return made;
  };
  for (const tag of saved) at(tag.name, tag.created_date || "");
  for (const task of tasks) {
    if (task.parent_id) continue;
    for (const name of task.tags || []) {
      const tag = at(name, task.created_date || "");
      if (task.status === "done") tag.done += 1;
      else {
        tag.open += 1;
        if (task.due_date && task.due_date < today) tag.late += 1;
      }
    }
  }
  const used = [...all.values()].filter((tag) => tag.open + tag.done > 0);
  // The ones most used get a mountain; and a mountain stays where it is, by how old the tag is.
  const kept = new Set([...used].sort((a, b) => b.open * 3 + b.done - (a.open * 3 + a.done) || a.name.localeCompare(b.name)).slice(0, ROOM));
  const byAge = (/** @type {{ since: string, name: string }} */ a, /** @type {{ since: string, name: string }} */ b) => a.since.localeCompare(b.since) || a.name.localeCompare(b.name);
  return { shown: used.filter((tag) => kept.has(tag)).sort(byAge), rest: used.filter((tag) => !kept.has(tag)).sort((a, b) => a.name.localeCompare(b.name)) };
}

/** How far the land goes from the summit, in the land's own steps, with nothing but clouds past it. */
const REACH = 98;
/** What a place takes up on the paper, about its foot: its drawing above, its name below. */
const ABOVE = 40;
const BELOW = 50;
/** The lake lies this far to the left of the notes' hut, as it does on the mountain. */
const LAKE = { x: -64, y: 4, rx: 38, ry: 17 };

/** @typedef {{ left: number, right: number, top: number, bottom: number }} Box */

/**
 * The room a place needs. By its name and not by its numbers, so that
 * finishing something never makes its neighbours move.
 * @param {{ kind: string, name: string }} place @param {number} x @param {number} y @param {number} across  the sheet's width
 * @returns {Box}
 */
function boxOf(place, x, y, across) {
  const half = Math.max(across < 560 ? 44 : 52, Math.min(82, place.name.length * 4.6 + 6));
  return { left: x - (place.kind === "notes" ? Math.max(half, LAKE.rx - LAKE.x) : half), right: x + half, top: y - ABOVE, bottom: y + BELOW };
}
const over = (/** @type {Box} */ a, /** @type {Box} */ b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Ways to step aside, the nearest first. */
const waysAside = (/** @type {number} */ flat) => {
  /** @type {Point[]} */
  const ways = [[0, 0]];
  for (let far = 8; far <= 520; far += 8) {
    const n = Math.max(8, Math.round(far / 4));
    for (let i = 0; i < n; i += 1) ways.push([Math.cos((i / n) * Math.PI * 2) * far * flat, Math.sin((i / n) * Math.PI * 2) * far]);
  }
  return ways;
};
const ROUND = waysAside(1);
/** On a narrow sheet there is more room up and down than across. */
const TALL = waysAside(0.4);

/**
 * The land on a sheet of paper: every place where it stands on the
 * mountain, or as near as leaves its name readable, and the trails.
 * @param {{ width: number, height: number, land: { places: import("../world/world").Place[], trails: { from: string, to: string, points: Point[] }[] } }} given
 *   `land`: what worldFor made (lib/world/world.js)
 */
export function mapFor({ width, height, land }) {
  const wide = width >= 980 && height >= 560 && width / height > 1.15;
  const W = width;
  // A narrow sheet is taller than the window: the same land, drawn out longer.
  const H = wide ? height : Math.max(height, Math.round(700 + 330000 / Math.max(360, W)));
  const edge = wide ? { x: 92, top: 74, bottom: 84 } : { x: 62, top: 150, bottom: 76 };
  const middle = { x: W / 2, y: (edge.top + H - edge.bottom) / 2 };
  const along = { x: (W / 2 - edge.x) / REACH, y: (H - edge.top - edge.bottom) / 2 / REACH };
  /** From the land to the paper: straight down on it, north at the back. @param {number} x @param {number} z @returns {Point} */
  const onPaper = (x, z) => [middle.x + x * along.x, middle.y + z * along.y];

  // The title, the button that folds it away, and the compass.
  /** @type {Box[]} */
  const taken = wide
    ? [{ left: 0, right: 372, top: 0, bottom: 176 }, { left: W - 74, right: W, top: 0, bottom: 70 }, { left: 0, right: 118, top: H - 118, bottom: H }]
    : [{ left: 0, right: W, top: 0, bottom: 112 }];
  const unit = Math.max(0.72, wide ? Math.min(W / 1400, H / 820) : 0.78);
  /** How far each had to step aside. @type {Map<string, Point>} */
  const aside = new Map();
  /** @type {Place[]} */
  const places = [];
  for (const place of land.places) {
    const [x, y] = onPaper(place.x, place.z);
    let best = { least: Infinity, by: /** @type {Point} */ ([0, 0]) };
    for (const by of wide ? ROUND : TALL) {
      const box = boxOf(place, x + by[0], y + by[1], W);
      const out = Math.max(0, 14 - box.left) + Math.max(0, box.right - W + 14) + Math.max(0, 14 - box.top) + Math.max(0, box.bottom - H + 14);
      const much = taken.reduce((sum, other) => sum + over(box, other), out * 400);
      if (much < best.least) best = { least: much, by };
      if (!much) break;
    }
    aside.set(place.id, best.by);
    const at = { x: x + best.by[0], y: y + best.by[1] };
    taken.push(boxOf(place, at.x, at.y, W));
    const { z: _z, ...rest } = place;
    if (place.kind === "climb") {
      places.push({ ...rest, ...at, r: wide ? Math.min(150, W * 0.105) : Math.min(120, W * 0.27), high: 0.82 });
    } else if (place.kind === "tag" || place.kind === "way") {
      const size = grown(place.done || 0);
      const way = place.way;
      places.push({ ...rest, ...at, r: (50 + size * 62 + (way ? 12 + way.index * 3 : 0)) * unit, high: 0.24 + size * 0.72 + (way ? 0.12 + way.index * 0.045 : 0) });
    } else places.push({ ...rest, ...at });
  }

  // The same trails, moved along with whatever stepped aside at either end.
  const trails = land.trails.map(({ from, to, points }) => {
    const [a, b] = [aside.get(from) || [0, 0], aside.get(to) || [0, 0]];
    return {
      from, to,
      points: points.map(([x, z], i) => {
        const t = i / (points.length - 1 || 1);
        const [px, py] = onPaper(x, z);
        return /** @type {Point} */ ([px + a[0] + (b[0] - a[0]) * t, py + a[1] + (b[1] - a[1]) * t]);
      }),
    };
  });
  // On the mountain the way to the top is the day's tasks; on paper it is one more trail.
  const top = places.find((p) => p.kind === "climb");
  const foot = places.find((p) => p.kind === "today") || places.find((p) => p.kind === "home") || places.find((p) => p !== top);
  if (top && foot) trails.push({ from: foot.id, to: top.id, points: bend(foot, top) });

  const hut = places.find((p) => p.kind === "notes");
  return { W, H, wide, places, trails, lakes: hut ? [{ x: hut.x + LAKE.x, y: hut.y + LAKE.y, rx: LAKE.rx, ry: LAKE.ry }] : [] };
}
/** @typedef {ReturnType<typeof mapFor>} Sheet */

/**
 * The trails: from base camp to everywhere, each place joined on at the
 * nearest one that is already joined.
 * @param {Place[]} places  base camp first
 */
export function trailsOf(places) {
  /** @type {{ from: string, to: string, points: Point[] }[]} */
  const trails = [];
  if (!places.length) return trails;
  const joined = [places[0]];
  const left = places.slice(1);
  while (left.length) {
    let best = { cost: Infinity, a: joined[0], i: 0 };
    left.forEach((b, i) => {
      for (const a of joined) {
        // Today's mountain is climbed from the front, and nothing goes on from a top.
        const top = a.kind === "climb" ? 4 : a.r ? 1.15 : 1;
        const cost = Math.hypot(a.x - b.x, a.y - b.y) * top * (b.kind === "climb" && a.kind !== "today" ? 5 : 1);
        if (cost < best.cost) best = { cost, a, i };
      }
    });
    const [b] = left.splice(best.i, 1);
    joined.push(b);
    trails.push({ from: best.a.id, to: b.id, points: bend(best.a, b) });
  }
  return trails;
}

const seedOf = (/** @type {string} */ text) => [...text].reduce((sum, letter) => (sum * 33 + letter.charCodeAt(0)) % 99991, 11);

/** A trail from one place to another, wandering a little as trails do. @param {{ id: string, x: number, y: number }} a @param {{ id: string, x: number, y: number }} b @returns {Point[]} */
export function bend(a, b) {
  const r = rng(seedOf(`${a.id}>${b.id}`));
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const far = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / far, dx / far];
  const bow = (r() - 0.5) * far * 0.34;
  const wave = (r() < 0.5 ? -1 : 1) * Math.min(13, far * 0.05);
  const turns = Math.max(1, Math.round(far / 85));
  const n = Math.max(8, Math.round(far / 7));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const off = Math.sin(t * Math.PI) * bow + Math.sin(t * Math.PI * 2 * turns) * wave * Math.sin(t * Math.PI);
    return [a.x + dx * t + nx * off, a.y + dy * t + ny * off];
  });
}

/**
 * The way along the trails from one place to another.
 * @param {ReturnType<typeof trailsOf>} trails @param {string} from @param {string} to
 * @returns {Point[]}  empty when there is none
 */
export function wayBetween(trails, from, to) {
  if (from === to) return [];
  /** @type {Map<string, { back: string, points: Point[] }>} */
  const came = new Map([[from, { back: "", points: [] }]]);
  const next = [from];
  while (next.length && !came.has(to)) {
    const here = /** @type {string} */ (next.shift());
    for (const trail of trails) {
      const there = trail.from === here ? trail.to : trail.to === here ? trail.from : "";
      if (!there || came.has(there)) continue;
      came.set(there, { back: here, points: trail.from === here ? trail.points : [...trail.points].reverse() });
      next.push(there);
    }
  }
  /** @type {Point[][]} */
  const legs = [];
  for (let at = to; at && came.has(at) && at !== from; at = /** @type {any} */ (came.get(at)).back) legs.unshift(/** @type {any} */ (came.get(at)).points);
  return legs.flat();
}

/** The place on the map that a page is. @param {string} pathname @param {string} search */
export function placeOf(pathname, search) {
  const params = new URLSearchParams(search);
  const tag = params.get("tag") || (pathname === "/Mountain" && params.get("to"));
  if (tag) return `tag:${tag}`;
  if (pathname === "/Mountain") return { camp: "camp", range: "range", expeditions: "expeditions" }[params.get("view") || ""] || "climb";
  return { "/Today": "today", "/Active": "tasks", "/Groupings": "tasks", "/Completed": "completed", "/Calendar": "calendar", "/Notes": "notes", "/Settings": "settings", "/RecentlyDeleted": "deleted" }[pathname] || "home";
}
