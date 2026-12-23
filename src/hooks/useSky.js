// @ts-check
/**
 * @file What the sky is doing right now, for the whole app: one clock,
 * ticking on the minute, that writes the sky's colours onto the page as
 * CSS variables (lib/sky.js) and tells the few components that place
 * something by the time (the sun itself, a now-line) when to move.
 *
 * It also moves when the app comes back into view, so a tab left open
 * overnight wakes up to the morning.
 */
import { useSyncExternalStore } from "react";
import { skyVars } from "@/lib/sky";
import { browserZone, isSunUp, minutesOf, partOfDay, skyProgress, sunTimes } from "@/lib/sun";

/**
 * @typedef {{
 *   now: Date, minutes: number, sun: import("@/lib/sun").SunTimes,
 *   up: boolean, progress: number, part: "night" | "dawn" | "day" | "dusk",
 * }} Sky
 */

/** @returns {Sky} */
function read() {
  const now = new Date();
  const minutes = minutesOf(now);
  const sun = sunTimes(now);
  return { now, minutes, sun, up: isSunUp(minutes, sun), progress: skyProgress(minutes, sun), part: partOfDay(minutes, sun) };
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
  const { minutes, sun, up, part } = get();
  const root = document.documentElement;
  const vars = skyVars(minutes, sun, root.classList.contains("dark"));
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  root.dataset.sky = part;
  root.dataset.sun = up ? "up" : "down";
  // The strip above the page on a phone is the top of the same sky.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--sky-top"]);
  try {
    // For the first paint next time, before any of this has loaded (index.html).
    localStorage.setItem("sunTimes", JSON.stringify({ zone: browserZone(), sunrise: sun.sunrise, sunset: sun.sunset, always: sun.always }));
  } catch { /* private mode: the page starts with an ordinary day's light */ }
}

function update() {
  const next = read();
  const before = get();
  if (next.minutes === before.minutes && next.now.toDateString() === before.now.toDateString()) return;
  current = next;
  paintSky();
  listeners.forEach((listener) => listener());
}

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
