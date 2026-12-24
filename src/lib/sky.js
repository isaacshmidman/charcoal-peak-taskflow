// @ts-check
/**
 * @file The colours of the sky and the hills at any minute of the day.
 *
 * Four palettes in the light theme (day, dawn, dusk, and a pale evening
 * for after dark) and four in the dark one, mixed into each other by the
 * real sunrise and sunset (lib/sun.js), so the picture never jumps from
 * one to the next. The sun is a moon whenever the sun is really down,
 * whichever theme is on: the theme decides how bright the page is, the
 * clock decides what is in the sky.
 *
 * `skyVars` gives them as CSS variables. Every picture in the app is drawn
 * with those (components/sky/), so once a minute the colours change without
 * anything being drawn again.
 */
import { seasonVars } from "./season.js";
import { DAY_MINUTES, isSunUp, mix, partOfDay } from "./sun.js";

/**
 * @typedef {{ sky: string[], hill: string[], edge: string[], body: string, glow: string, cloud: string }} Palette
 *   sky: top, middle, horizon. hill: 0 is the farthest, 5 the ground
 *   nearby. edge: each hill's lit rim. body: the sun or the moon.
 */

/** @type {Record<"light" | "dark", Record<"day" | "dawn" | "dusk" | "night", Palette>>} */
export const PALETTES = {
  light: {
    day: { sky: ["#a9d6e2", "#def0e4", "#ffe9ad"], hill: ["#b9d7d6", "#8dbcbe", "#397880", "#1f5d67", "#0f434d", "#072c35"], edge: ["#d6e9e2", "#b3d6d2", "#5a9aa0", "#347884", "#1d5b66", "#114450"], body: "#ffc02e", glow: "#fff3c4", cloud: "#ffffff" },
    dawn: { sky: ["#a9c0de", "#f1d5d3", "#ffd0a1"], hill: ["#cfc6d6", "#a9a9c4", "#5a6d92", "#3b5377", "#273d5d", "#17293f"], edge: ["#ecd9da", "#cfc3d2", "#8b93b3", "#5a7298", "#3c5678", "#273d5a"], body: "#ff9d5c", glow: "#ffe3c4", cloud: "#fff6f2" },
    dusk: { sky: ["#e2cbc8", "#ffcf9c", "#ffab72"], hill: ["#e6b7a0", "#c9938f", "#7a5672", "#553e5f", "#3a2c4b", "#241c35"], edge: ["#f8cfae", "#e4ae9d", "#a87587", "#7c5a78", "#574466", "#3b2f4d"], body: "#ff7a3d", glow: "#ffe0ae", cloud: "#fff1e4" },
    // Dark out, light theme: a pale evening, with the moon in it.
    night: { sky: ["#a9b9d9", "#ccd4e6", "#e6dde6"], hill: ["#b9c3d9", "#95a4c2", "#4e6389", "#374c70", "#243754", "#14263d"], edge: ["#d3dae9", "#b5c0d7", "#7487ab", "#526890", "#39506f", "#263a55"], body: "#fffbe8", glow: "#ffffff", cloud: "#f7f9ff" },
  },
  dark: {
    // Light out, dark theme: deep water colours and a low, soft sun.
    day: { sky: ["#0b2a38", "#13414f", "#2b5f63"], hill: ["#2a5d69", "#214e5b", "#1a4250", "#143542", "#0e2833", "#081c26"], edge: ["#3d7580", "#306471", "#285663", "#1e4654", "#173744", "#0f2833"], body: "#f3bd62", glow: "#ffd28a", cloud: "#2b5c6b" },
    dawn: { sky: ["#0e1f38", "#2d3553", "#74534f"], hill: ["#3b4663", "#2d3b57", "#22314b", "#1a273e", "#121d30", "#0b1523"], edge: ["#5c6079", "#434f6b", "#33425d", "#28374f", "#1d2a40", "#142031"], body: "#f29a63", glow: "#ffb98a", cloud: "#3d4a68" },
    dusk: { sky: ["#131a33", "#3a2c4a", "#7d4b43"], hill: ["#46395a", "#372f4d", "#2a2741", "#201f36", "#171829", "#0e111d"], edge: ["#66506a", "#4c405e", "#3b3551", "#2f2c46", "#222236", "#171a29"], body: "#ee7f4e", glow: "#ffa477", cloud: "#46395a" },
    night: { sky: ["#04111b", "#0b2636", "#1d4a5e"], hill: ["#234c5e", "#1b4051", "#163746", "#112d3b", "#0c2330", "#071821"], edge: ["#356274", "#285366", "#22495a", "#1b3d4d", "#15313f", "#0e2531"], body: "#f4efd6", glow: "#a9cbd0", cloud: "#234c60" },
  },
};

/** @param {Palette} a @param {Palette} b @param {number} t @returns {Palette} */
const between = (a, b, t) => ({
  sky: a.sky.map((c, i) => mix(c, b.sky[i], t)),
  hill: a.hill.map((c, i) => mix(c, b.hill[i], t)),
  edge: a.edge.map((c, i) => mix(c, b.edge[i], t)),
  body: mix(a.body, b.body, t),
  glow: mix(a.glow, b.glow, t),
  cloud: mix(a.cloud, b.cloud, t),
});

/**
 * The palette at a minute of the day.
 * @param {number} minutes
 * @param {import("./sun.js").SunTimes} sun
 * @param {boolean} dark  the dark theme
 * @returns {Palette}
 */
export function paletteAt(minutes, sun, dark) {
  const set = PALETTES[dark ? "dark" : "light"];
  if (sun.always === "day") return set.day;
  if (sun.always === "night") return sun.dusk - sun.dawn > 60 && minutes > sun.dawn && minutes < sun.dusk ? between(set.night, set.dusk, 0.5) : set.night;
  const length = sun.sunset - sun.sunrise;
  const edge = Math.min(110, length / 3);
  /** @type {Array<[number, Palette]>} */
  const keys = [
    [0, set.night],
    [sun.dawn - 15, set.night],
    [sun.sunrise, set.dawn],
    [sun.sunrise + edge * 0.35, set.dawn],
    [sun.sunrise + edge, set.day],
    [sun.sunset - edge, set.day],
    [sun.sunset - edge * 0.25, set.dusk],
    [sun.sunset, set.dusk],
    [sun.dusk + 15, set.night],
    [DAY_MINUTES, set.night],
  ];
  const next = keys.findIndex(([at]) => at >= minutes);
  if (next <= 0) return set.night;
  const [[from, a], [to, b]] = [keys[next - 1], keys[next]];
  const palette = a === b ? a : between(a, b, to === from ? 1 : (minutes - from) / (to - from));
  // Never a colour halfway between the sun and the moon.
  const body = isSunUp(minutes, sun) ? (a === set.night ? b.body : b === set.night ? a.body : palette.body) : set.night.body;
  return { ...palette, body };
}

/** "#0c2532" as "12 37 50". @param {string} hex */
const triplet = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

/** What a sky full of weather goes towards: its top, middle and foot. */
const STORM = { light: ["#93a7b0", "#aebcc0", "#c6cfcd"], dark: ["#0a1219", "#141f28", "#26343c"] };

/**
 * The palette as CSS variables (defaults for before the script runs are in
 * src/styles/zephyrly.css).
 * @param {number} minutes
 * @param {import("./sun.js").SunTimes} sun
 * @param {boolean} dark
 * @param {{ season?: import("./season.js").Season | null, gloom?: number }} [air]  the time of year, and how bad the weather is, 0 to 1
 * @returns {Record<string, string>}
 */
export function skyVars(minutes, sun, dark, { season = null, gloom = 0 } = {}) {
  const p = paletteAt(minutes, sun, dark);
  if (gloom > 0) p.sky = p.sky.map((colour, i) => mix(colour, STORM[dark ? "dark" : "light"][i], Math.min(1, gloom) * 0.62));
  const up = isSunUp(minutes, sun);
  const part = partOfDay(minutes, sun);
  /** @type {Record<string, string>} */
  const vars = {
    "--sky-top": p.sky[0],
    "--sky-mid": p.sky[1],
    "--sky-low": p.sky[2],
    "--sky-body": p.body,
    // Each on its own, for where one is seen to cover the other.
    "--sky-sun": up ? p.body : PALETTES[dark ? "dark" : "light"][minutes < sun.noon ? "dawn" : "dusk"].body,
    "--sky-moon": PALETTES[dark ? "dark" : "light"].night.body,
    "--sky-glow": p.glow,
    "--cloud": p.cloud,
    "--stars": dark ? (up ? "0" : part === "night" ? "1" : "0.45") : "0",
  };
  // Each also as three numbers (`-c`): the surfaces of anything standing on
  // that hill are made from them (`.land` in src/index.css).
  p.hill.forEach((colour, i) => { vars[`--hill-${i}`] = colour; vars[`--hill-${i}-c`] = triplet(colour); });
  p.edge.forEach((colour, i) => { vars[`--edge-${i}`] = colour; vars[`--edge-${i}-c`] = triplet(colour); });
  return Object.assign(vars, seasonVars(p, season, dark));
}

// ── The shape of the land ───────────────────────────────────────────────

/** Repeatable "random" numbers: a hill is the same hill every time. @param {number} seed */
export const rng = (seed) => {
  let s = seed;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0;
    return (s >>> 0) / 4294967296;
  };
};

/**
 * A ridge line: points from 0 to `width`, wandering around `y`.
 * @param {{ width: number, y: number, amp: number, seed: number, rough?: number, detail?: number }} options
 * @returns {Array<[number, number]>}
 */
export function ridge({ width, y, amp, seed, rough = 0.5, detail = 6 }) {
  const r = rng(seed);
  let line = [y + amp * (r() - 0.5), y + amp * (r() - 0.5)];
  let size = amp;
  for (let k = 0; k < detail; k += 1) {
    /** @type {number[]} */
    const finer = [];
    for (let i = 0; i < line.length - 1; i += 1) finer.push(line[i], (line[i] + line[i + 1]) / 2 + (r() - 0.5) * size * 1.5);
    finer.push(line[line.length - 1]);
    line = finer;
    size *= rough;
  }
  return line.map((v, i) => [(i * width) / (line.length - 1), v]);
}

/** The height of a ridge at `x`. @param {Array<[number, number]>} line @param {number} x */
export function ridgeAt(line, x) {
  const last = line.length - 1;
  const k = Math.max(0, Math.min(last - 1, Math.floor((x / line[last][0]) * last)));
  const [a, b] = [line[k], line[k + 1]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/**
 * The top of a stretch of land in a strip `height` tall: a ridge that
 * wanders, fitted so its lowest point is just above the land and its
 * highest inside the strip. What stands on the land is put on the same line.
 * @param {{ on: number, seed: number, height: number, width: number }} land
 * @returns {Array<[number, number]>}
 */
export function landLine({ on, seed, height, width }) {
  const raw = ridge({ width, y: height * 0.5, amp: height * 0.62, seed, rough: on < 2 ? 0.52 : 0.42 });
  const ys = raw.map(([, y]) => y);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const low = height - 12;
  const k = Math.min(1, (low - height * 0.3) / (bottom - top || 1));
  return raw.map(([x, y]) => [x, low - (bottom - y) * k]);
}

/**
 * The part of a picture's hill that is below `from`, as a strip of its own:
 * for standing on a hill in a picture that is mostly sky.
 * @param {{ y: number, amp: number, seed: number, rough?: number, width: number, height: number, from: number }} hill
 *   `height`: the whole picture's
 * @returns {{ line: Array<[number, number]>, width: number, height: number, foot: number }}  `foot`: how much of the picture that is, in hundredths
 */
export function footOf({ y, amp, seed, rough, width, height, from }) {
  return {
    line: ridge({ width, y, amp, seed, rough }).map(([x, at]) => /** @type {[number, number]} */ ([x, at - from])),
    width,
    height: height - from,
    foot: ((height - from) / height) * 100,
  };
}

/**
 * The same ridge, going on past both its ends (as itself in a mirror), so
 * it can slide in from the side with no edge to be seen.
 * @param {Array<[number, number]>} line
 * @param {number} by
 * @returns {Array<[number, number]>}
 */
export function goingOn(line, by) {
  const width = line[line.length - 1][0];
  const before = /** @type {Array<[number, number]>} */ (line.filter(([x]) => x > 0 && x <= by).map(([x, y]) => [-x, y]).reverse());
  const after = /** @type {Array<[number, number]>} */ (line.filter(([x]) => x < width && x >= width - by).map(([x, y]) => [width * 2 - x, y]).reverse());
  return [...before, ...line, ...after];
}

const n = (/** @type {number} */ v) => Math.round(v * 10) / 10;

/**
 * A ridge as the outline of a hill, filled down to `floor`.
 * @param {Array<[number, number]>} line
 * @param {number} floor
 * @param {number} [dx]
 * @param {number} [dy]
 */
export function hillPath(line, floor, dx = 0, dy = 0) {
  const [from, to] = [n(line[0][0] - 60), n(line[line.length - 1][0] + 60)];
  return `M${line.map(([x, y]) => `${n(x + dx)} ${n(y + dy)}`).join("L")}L${to} ${floor}L${from} ${floor}L${from} ${n(line[0][1] + dy)}Z`;
}

/**
 * A smooth ridge through points, filled down to `floor`: for land whose
 * height says something, where wandering would say it wrong.
 * @param {number[][]} points
 * @param {number} floor
 */
export function smoothRidge(points, floor) {
  const line = points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    const mid = n((px + x) / 2);
    return `C${mid} ${n(py)} ${mid} ${n(y)} ${n(x)} ${n(y)}`;
  });
  return `M${n(points[0][0])} ${n(points[0][1])}${line.join("")}V${floor}H${n(points[0][0])}Z`;
}

/** A fir tree standing on (x, y). @param {number} x @param {number} y @param {number} h */
export function treePath(x, y, h) {
  const q = (/** @type {number} */ a, /** @type {number} */ b) => `${n(x + a * h)} ${n(y + b * h)}`;
  return `M${q(0, -1)}L${q(0.13, -0.64)}L${q(0.07, -0.64)}L${q(0.19, -0.32)}L${q(0.1, -0.32)}L${q(0.25, 0.12)}L${q(-0.25, 0.12)}L${q(-0.1, -0.32)}L${q(-0.19, -0.32)}L${q(-0.07, -0.64)}L${q(-0.13, -0.64)}Z`;
}

/**
 * Trees along a ridge, in clumps, as one path.
 * @param {Array<[number, number]>} line
 * @param {{ count: number, height?: number, seed: number }} options
 */
export function treesOn(line, { count, height = 34, seed }) {
  const r = rng(seed * 31 + 7);
  const width = line[line.length - 1][0];
  let path = "";
  let clump = 0;
  for (let k = 0; k < count; k += 1) {
    if (k % 4 === 0) clump = r() * width;
    const x = clump + (r() - 0.5) * width * 0.11 * (1 + (k % 4) * 0.3);
    const size = height * (0.55 + r() * 0.75);
    if (x > 4 && x < width - 4) path += treePath(x, ridgeAt(line, x) + 3, size);
  }
  return path;
}
