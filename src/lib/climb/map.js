// @ts-check
/**
 * @file The map: the whole app as one sheet of country. Home is base camp,
 * today is the mountain above it, every tag is a mountain that grows with
 * what has been finished on it, and the pages are places along the trails
 * between them. This is where each thing goes; components/map draws it.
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

/**
 * Where things are on a wide sheet, as shares of it. Spots for tags are in
 * the order they are taken, the nearest to base camp first.
 */
const WIDE = {
  home: [0.5, 0.85], today: [0.5, 0.67], climb: [0.5, 0.43],
  tasks: [0.355, 0.735], completed: [0.635, 0.735], notes: [0.285, 0.875], calendar: [0.755, 0.86],
  camp: [0.605, 0.905], expeditions: [0.125, 0.725], range: [0.885, 0.735], settings: [0.4, 0.925], training: [0.215, 0.79], deleted: [0.92, 0.915],
};
/** @type {Point[]} */
const SPOTS = [
  [0.26, 0.53], [0.745, 0.54], [0.35, 0.3], [0.655, 0.31], [0.13, 0.41], [0.875, 0.43], [0.255, 0.215], [0.77, 0.19],
  [0.505, 0.155], [0.93, 0.21], [0.075, 0.575], [0.94, 0.6], [0.375, 0.115], [0.635, 0.1], [0.1, 0.285], [0.86, 0.09],
];

/** On a narrow sheet, taller than the window: shares of its width, and pixels down from where the low country begins. */
const TALL = {
  today: [0.5, 26], home: [0.5, 154], tasks: [0.18, 34], completed: [0.82, 34], notes: [0.18, 172], calendar: [0.82, 164],
  camp: [0.5, 252], expeditions: [0.2, 296], range: [0.8, 286], settings: [0.5, 356], training: [0.2, 398], deleted: [0.82, 396],
};
const ROW = 158;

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

const things = (/** @type {number} */ n, /** @type {string} */ what) => `${n.toLocaleString("en-US")} ${what}`;

/**
 * The sheet: every place on it, and the trails between them.
 * @param {{ width: number, height: number, tags: ReturnType<typeof tagsOnMap>["shown"], ways?: import("./expedition").Way[],
 *   pages: { id: string, name: string, sub: string, to: string }[], route?: { name: string, at: number, stops: any[] } | null, tagPath: (tag: string) => string, wayPath?: (tag: string) => string }} given
 *   `pages`: the ones to show, by the names above. `route`: today's climb, null for someone who turned the climb off
 */
export function mapFor({ width, height, tags, ways = [], pages, route = null, tagPath, wayPath = tagPath }) {
  const wide = width >= 980 && height >= 560 && width / height > 1.15;
  const cols = width < 560 ? 2 : width < 860 ? 3 : 4;
  const rows = Math.ceil((tags.length + 1) / cols);
  // On a narrow sheet: the title, the tags' rows, today's mountain, the low country.
  const mid = 118 + rows * ROW;
  const low = mid + 232;
  const W = width;
  const H = wide ? height : Math.max(height, low + 470);
  const lift = wide ? 0 : H - (low + 470);

  /** @type {Place[]} */
  const places = [];
  const has = new Map(pages.map((page) => [page.id, page]));
  const put = (/** @type {string} */ id, /** @type {any} */ more = {}) => {
    const page = has.get(id);
    if (!page) return;
    const [x, y] = wide ? WIDE[id] : id === "climb" ? [0.5, 0] : TALL[id];
    places.push({ ...page, kind: id, x: x * W, y: wide ? y * H : id === "climb" ? low + lift - 128 : low + lift + y, ...more });
  };
  put("home");
  put("today");
  if (route) {
    put("climb", { r: wide ? Math.min(150, W * 0.105) : Math.min(120, W * 0.27), high: 0.82, done: route.at, open: route.stops.length - route.at });
  }
  for (const id of ["tasks", "completed", "calendar", "notes", "camp", "expeditions", "range", "settings", "deleted", "training"]) put(id);

  const spot = (/** @type {number} */ i) => {
    if (wide) return SPOTS[i] && /** @type {Point} */ ([SPOTS[i][0] * W, SPOTS[i][1] * H]);
    const row = Math.floor(i / cols);
    const col = i % cols;
    const r = rng(i * 31 + 5);
    // Rows fill from the lowest up, each a little out of line with the last.
    const x = (col + 0.5 + (row % 2 ? 0.08 : -0.08) * (cols === 2 ? 0.6 : 1)) / cols;
    return /** @type {Point} */ ([x * W, mid + lift - 62 - row * ROW + (r() - 0.5) * 30 + (col % 2 ? 26 : -14)]);
  };
  const unit = wide ? Math.min(W / 1400, H / 820) : 0.78;
  tags.forEach((tag, i) => {
    const at = spot(i);
    if (!at) return;
    const way = ways.find((w) => w.name === tag.name);
    const size = grown(tag.done);
    const sub = way
      ? (way.stored.reached ? "climbed" : `${way.at} of ${things(way.total, "steps")}`)
      : tag.open ? `${things(tag.open, "to do")}` : `all ${things(tag.done, "done")}`;
    places.push({
      id: `tag:${tag.name}`, kind: way ? "way" : "tag", x: at[0], y: at[1], name: tag.name, sub, to: way ? wayPath(tag.name) : tagPath(tag.name),
      r: (50 + size * 62 + (way ? 12 + way.index * 3 : 0)) * Math.max(0.72, unit), high: 0.24 + size * 0.72 + (way ? 0.12 + way.index * 0.045 : 0), open: tag.open, done: tag.done, late: tag.late, way,
    });
  });
  // Country nobody has been to: the next spot, for the next big thing.
  const free = has.get("unclimbed") && spot(tags.length);
  if (free) places.push({ ...(/** @type {any} */ (has.get("unclimbed"))), kind: "unclimbed", x: free[0], y: free[1], r: 60 * Math.max(0.72, unit), high: 0.3 });

  return { W, H, wide, places, trails: trailsOf(places), ...water(W, H, wide, low + lift) };
}
/** @typedef {ReturnType<typeof mapFor>} Sheet */

/** The lake by the hut, and the river out of the mountains past the bridge. @param {number} W @param {number} H @param {boolean} wide @param {number} low */
function water(W, H, wide, low) {
  /** @type {Point[]} */
  const river = wide
    ? [[1.02, 0.33], [0.965, 0.35], [0.95, 0.4], [0.965, 0.47], [0.93, 0.515], [0.84, 0.56], [0.815, 0.62], [0.83, 0.68], [0.805, 0.745], [0.76, 0.785], [0.74, 0.83], [0.73, 0.9], [0.69, 0.95], [0.67, 1.02]].map(([x, y]) => [x * W, y * H])
    : [[1.03, -250], [0.95, -215], [0.96, -160], [0.9, -100], [0.93, -40], [0.985, 20], [0.95, 90], [0.8, 140], [0.7, 190], [0.7, 250], [0.62, 300], [0.66, 370], [0.6, 430], [0.62, 490]].map(([x, y]) => [x * W, low + y]);
  const lakes = wide
    ? [{ x: 0.152 * W, y: 0.88 * H, rx: 0.056 * W, ry: 0.048 * H }, { x: 0.565 * W, y: 0.275 * H, rx: 0.018 * W, ry: 0.02 * H }]
    : [{ x: 0.3 * W, y: low + 238, rx: 0.1 * W, ry: 20 }];
  return { river, lakes };
}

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
  if (pathname === "/Mountain") return { camp: "camp", range: "range", training: "training", expeditions: "expeditions" }[params.get("view") || ""] || "climb";
  return { "/Today": "today", "/Active": "tasks", "/Groupings": "tasks", "/Completed": "completed", "/Calendar": "calendar", "/Notes": "notes", "/Settings": "settings", "/RecentlyDeleted": "deleted" }[pathname] || "home";
}
