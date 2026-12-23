// @ts-check
/**
 * @file What the sky is doing right now, for the whole app: one clock,
 * ticking on the minute, that writes the sky's colours onto the page as
 * CSS variables (lib/sky.js) and tells the few components that place
 * something by the time (the sun itself, a now-line) when to move.
 *
 * It also moves when the app comes back into view, so a tab left open
 * overnight wakes up to the morning.
 *
 * The sun can be held (`holdSky`): dragged to another hour, with all of the
 * light following it, until it is let go and the day runs back to now.
 * Nothing but the picture goes by it, so a clock that matters reads the
 * real time, never this one, while `held` is true.
 */
import { useSyncExternalStore } from "react";
import { airShown, subscribeToAirShown } from "@/lib/climb/shown";
import { seasonOf } from "@/lib/season";
import { skyVars } from "@/lib/sky";
import { browserZone, DAY_MINUTES, isSunUp, minutesOf, partOfDay, skyProgress, sunTimes } from "@/lib/sun";

/**
 * @typedef {{
 *   now: Date, minutes: number, sun: import("@/lib/sun").SunTimes,
 *   up: boolean, progress: number, part: "night" | "dawn" | "day" | "dusk",
 *   held: boolean, opening: boolean, real: number, season: import("@/lib/season").Season,
 * }} Sky  `minutes`: the minute the light is of. `real`: the minute it is. They differ only while the sun is `held`, or while the day is `opening` (then what is said still goes by the real one).
 */

/** Where the sun is being held, in minutes, or null when it is where it belongs. @type {number | null} */
let held = null;
/** Whether it is there because the day has only just begun (`openDay`). */
let opening = false;
/** How bad the weather is, 0 to 1 (`setGloom`). */
let gloom = 0;

/** @returns {Sky} */
function read() {
  const now = new Date();
  const real = minutesOf(now);
  const minutes = held ?? real;
  const sun = sunTimes(now);
  return { now, minutes, real, held: held != null, opening: held != null && opening, sun, up: isSunUp(minutes, sun), progress: skyProgress(minutes, sun), part: partOfDay(minutes, sun), season: seasonOf(now) };
}

/** @type {Sky | null} */
let current = null;
/** @type {Set<() => void>} */
const listeners = new Set();
/** @type {ReturnType<typeof setTimeout> | undefined} */
let timer;

const get = () => (current ??= read());

/** The sky as of the last minute, for code that isn't a component. */
export const skyNow = get;

/** Put the sky's colours on the page. Called on each minute, and when the theme changes. */
export function paintSky() {
  if (typeof document === "undefined") return;
  const { minutes, sun, up, part, season } = get();
  const root = document.documentElement;
  const air = airShown();
  const vars = skyVars(minutes, sun, root.classList.contains("dark"), { season: air ? season : null, gloom: air ? gloom : 0 });
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  root.dataset.sky = part;
  root.dataset.sun = up ? "up" : "down";
  // The strip above the page on a phone is the top of the same sky.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--sky-top"]);
  if (held != null) return;
  try {
    // For the first paint next time, before any of this has loaded (index.html).
    localStorage.setItem("sunTimes", JSON.stringify({ zone: browserZone(), sunrise: sun.sunrise, sunset: sun.sunset, always: sun.always }));
  } catch { /* private mode: the page starts with an ordinary day's light */ }
}

function update() {
  const next = read();
  const before = get();
  if (next.minutes === before.minutes && next.held === before.held && next.now.toDateString() === before.now.toDateString()) return;
  current = next;
  paintSky();
  listeners.forEach((listener) => listener());
}

const lessMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** The run back to now, while it lasts. */
let running = 0;

/**
 * Take the sun to another minute of today, and the light with it.
 * @param {number} minutes
 */
export function holdSky(minutes) {
  cancelAnimationFrame(running);
  opening = false;
  held = Math.max(0, Math.min(DAY_MINUTES - 1, Math.round(minutes)));
  update();
}

/**
 * Run the day from where it is held to now.
 * @param {number} long  milliseconds
 * @param {(t: number) => number} pace
 */
function runToNow(long, pace) {
  cancelAnimationFrame(running);
  const from = held ?? 0;
  let began = 0;
  const step = (/** @type {number} */ now) => {
    began ||= now;
    const t = Math.min(1, (now - began) / long);
    if (t >= 1) { held = null; update(); return; }
    held = Math.round(from + (minutesOf(new Date()) - from) * pace(t));
    update();
    running = requestAnimationFrame(step);
  };
  running = requestAnimationFrame(step);
}

/** Let go: the day runs back to now. @param {{ at?: "once" }} [how]  `once`: without the run, for a page that is going away */
export function letSkyGo({ at } = {}) {
  cancelAnimationFrame(running);
  if (held == null) return;
  if (at === "once" || lessMotion()) { held = null; update(); return; }
  runToNow(Math.min(1300, 420 + Math.abs(minutesOf(new Date()) - held) * 1.6), (t) => 1 - (1 - t) ** 3);
}

const OPENED = "dayOpened";
/**
 * The first time the app is opened on a day, the day begins: it is just
 * before dawn, and the sun comes up over the page and on to where it is.
 */
export function openDay() {
  const { now, real, sun } = get();
  const today = now.toDateString();
  try {
    if (localStorage.getItem(OPENED) === today) return;
    localStorage.setItem(OPENED, today);
  } catch { return; }
  // Up before the sun, there is nothing to run through yet.
  if (!airShown() || lessMotion() || sun.always || real < sun.sunrise + 45) return;
  opening = true;
  held = Math.max(0, Math.round(sun.dawn - 25));
  update();
  runToNow(2600, (t) => t * t * (3 - 2 * t));
}

let gathering = 0;
/**
 * The weather, which is what is late: the sky fills as things pile up and
 * clears as they are done, over a second or two.
 * @param {number} to  0 clear, 1 a storm
 */
export function setGloom(to) {
  cancelAnimationFrame(gathering);
  const goal = Math.max(0, Math.min(1, to));
  if (goal === gloom) return;
  const from = gloom;
  let began = 0;
  if (lessMotion()) { gloom = goal; paintSky(); return; }
  const step = (/** @type {number} */ now) => {
    began ||= now;
    const t = Math.min(1, (now - began) / 1600);
    gloom = from + (goal - from) * t;
    paintSky();
    if (t < 1) gathering = requestAnimationFrame(step);
  };
  gathering = requestAnimationFrame(step);
}

/** How bad the weather is just now, 0 to 1. */
export const gloomNow = () => (airShown() ? gloom : 0);

if (typeof window !== "undefined") subscribeToAirShown(paintSky);

function tick() {
  clearTimeout(timer);
  update();
  timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
}

const onVisible = () => { if (document.visibilityState === "visible") tick(); };

/** Be told when the minute, and so the sky, changes. @param {() => void} listener @returns {() => void} */
export function subscribeToSky(listener) {
  if (!listeners.size) {
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    tick();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onVisible);
  };
}

/** The sky now, kept current to the minute. @returns {Sky} */
export function useSky() {
  return useSyncExternalStore(subscribeToSky, get, get);
}
