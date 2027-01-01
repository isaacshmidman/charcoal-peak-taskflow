// @ts-check
/**
 * @file Small choices kept on this device (Settings → Appearance). Each has
 * a fixed set of values, and anything else stored reads as the usual one.
 */
import { useSyncExternalStore } from "react";
import { heedMoveLess } from "@/lib/move-less";

/** The choices and what each may be; the first is the usual one. */
const CHOICES = {
  /** The first day of a week, as Date#getDay counts: Sunday, Monday, Saturday. */
  weekStart: ["0", "1", "6"],
  /** How much room a row in a list has. */
  rows: ["roomy", "close"],
  /** The size of the words across the app. */
  textSize: ["normal", "large", "larger"],
  /** Whether single keys (n, /, g t) do anything. Mod+K, Mod+Z and Escape always do. */
  singleKeys: ["on", "off"],
  /** How hours are written: as this device writes them, 2:00 PM, or 14:00 (lib/clock.js). */
  clock: ["device", "12", "24"],
  /** Still scenery and no small movements, as the system's own setting asks. */
  motion: ["full", "less"],
  /** One soft tick when something is done (lib/done-feel.js). */
  doneSound: ["off", "on"],
  /** The numbers beside the places in the bar. */
  barNumbers: ["on", "off"],
  /** The calendar's week numbers, and the things already finished on it. */
  weekNumbers: ["off", "on"],
  calendarDone: ["shown", "hidden"],
  /** Saturday and Sunday in the calendar's week. */
  weekends: ["shown", "hidden"],
  /** How tall an hour is in the calendar's week and day. */
  hourSize: ["normal", "small", "tall", "taller"],
};
/** @typedef {keyof typeof CHOICES} PrefName */

const CHANGED = "device-pref-changed";
/** @param {PrefName} name */
const keyOf = (name) => `pref:${name}`;

/**
 * @param {PrefName} name
 * @returns {string}
 */
export function readPref(name) {
  try {
    const kept = window.localStorage.getItem(keyOf(name));
    if (kept && CHOICES[name].includes(kept)) return kept;
  } catch { /* storage is off: the usual one */ }
  return CHOICES[name][0];
}

/**
 * @param {PrefName} name
 * @param {string} value
 */
export function writePref(name, value) {
  if (!CHOICES[name].includes(value)) return;
  try {
    if (value === CHOICES[name][0]) window.localStorage.removeItem(keyOf(name));
    else window.localStorage.setItem(keyOf(name), value);
  } catch { /* it lasts until the page closes at most */ }
  window.dispatchEvent(new Event(CHANGED));
}

/** The choices the stylesheet reads, as attributes on <html> (index.html sets them before first paint). */
const ON_THE_PAGE = /** @type {const} */ ([["textSize", "data-text-size"], ["rows", "data-rows"], ["motion", "data-motion"]]);

function applyPrefs() {
  for (const [name, attribute] of ON_THE_PAGE) {
    const value = readPref(name);
    if (value === CHOICES[name][0]) document.documentElement.removeAttribute(attribute);
    else document.documentElement.setAttribute(attribute, value);
  }
}

if (typeof window !== "undefined") {
  applyPrefs();
  heedMoveLess(() => readPref("motion") === "less", CHANGED);
  window.addEventListener(CHANGED, applyPrefs);
  window.addEventListener("storage", applyPrefs);
}

/** @param {() => void} heard */
function subscribe(heard) {
  window.addEventListener(CHANGED, heard);
  window.addEventListener("storage", heard);
  return () => {
    window.removeEventListener(CHANGED, heard);
    window.removeEventListener("storage", heard);
  };
}

/**
 * The choice, live: a change in Settings or in another tab is seen at once.
 * @param {PrefName} name
 * @returns {string}
 */
export function usePref(name) {
  return useSyncExternalStore(subscribe, () => readPref(name), () => CHOICES[name][0]);
}

/** @returns {0 | 1 | 6} the first day of the week, as Date#getDay counts */
export const weekStartsOn = () => /** @type {0 | 1 | 6} */ (Number(readPref("weekStart")));
/** The same, live, for a component. */
export const useWeekStart = () => /** @type {0 | 1 | 6} */ (Number(usePref("weekStart")));
