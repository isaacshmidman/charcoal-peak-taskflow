// @ts-check
/**
 * @file One task at a time: the pitch being climbed right now. Its clock
 * is worked out from when it began, never counted, so it is right after a
 * reload, on another page, or with the laptop shut for a while (a rest is
 * a rest only when the person asked for one).
 *
 * Kept on this device: a climb is something you are doing here and now.
 */
import { useSyncExternalStore } from "react";
import { format } from "date-fns/format";
import { sayDateTime } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";

const KEY = "climbPitch";
const LOG_KEY = "climbWall";

/** How long a pitch can be, in minutes. 0 has no end. */
export const LENGTHS = [
  { minutes: 15, name: "Short pitch", says: "15 min" },
  { minutes: 25, name: "Full pitch", says: "25 min" },
  { minutes: 50, name: "Big wall", says: "50 min" },
  { minutes: 0, name: "No rope", says: "no clock" },
];

/** @typedef {{ taskId: string, title: string, minutes: number, startedAt: number, restingSince: number, rested: number }} Pitch */

/** @returns {Pitch | null} */
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    return raw && typeof raw.taskId === "string" && Number.isFinite(raw.startedAt)
      ? { taskId: raw.taskId, title: String(raw.title || ""), minutes: Number(raw.minutes) || 0, startedAt: raw.startedAt, restingSince: Number(raw.restingSince) || 0, rested: Number(raw.rested) || 0 }
      : null;
  } catch {
    return null;
  }
}

/** @type {Pitch | null | undefined} */
let current;
/** @type {Set<() => void>} */
const listeners = new Set();
const get = () => (current === undefined ? (current = load()) : current);

/** @param {Pitch | null} next */
function set(next) {
  current = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch { /* storage refused: it lasts for this visit */ }
  listeners.forEach((listener) => listener());
}

/** Seconds on the wall so far, rests left out. @param {Pitch} pitch @param {number} [now] */
export function climbedFor(pitch, now = Date.now()) {
  const until = pitch.restingSince || now;
  return Math.max(0, (until - pitch.startedAt - pitch.rested) / 1000);
}

/** How far up the pitch: 0 at the bottom, 1 at its top. Without a clock it nears the top and never gets there. @param {Pitch} pitch @param {number} [now] */
export function howFar(pitch, now = Date.now()) {
  const seconds = climbedFor(pitch, now);
  if (!pitch.minutes) return 1 - Math.exp(-seconds / 1500);
  return Math.min(1, seconds / (pitch.minutes * 60));
}

/**
 * "Paused since 2:15 PM", with the day when it was not today; nothing while
 * the clock runs.
 * @param {Pitch | null} pitch @param {number} [now]
 */
export function pausedSince(pitch, now = Date.now()) {
  if (!pitch?.restingSince) return "";
  const then = new Date(pitch.restingSince);
  const day = toDateStr(then) === toDateStr(new Date(now)) ? "" : `${format(then, "EEE, MMM d")}, `;
  return `Paused since ${day}${sayDateTime(then)}`;
}

/** "24:07" @param {number} seconds */
export function clockOf(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}

/** Minutes on the wall, by day, on this device. @returns {Record<string, number>} */
export function wallLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** @param {Pitch} pitch */
function writeDown(pitch) {
  const minutes = climbedFor(pitch) / 60;
  if (minutes < 1) return;
  try {
    const log = wallLog();
    const day = toDateStr(new Date());
    log[day] = Math.round(((log[day] || 0) + minutes) * 10) / 10;
    // A year of days is plenty.
    const kept = Object.fromEntries(Object.entries(log).sort(([a], [b]) => b.localeCompare(a)).slice(0, 366));
    localStorage.setItem(LOG_KEY, JSON.stringify(kept));
  } catch { /* storage refused */ }
}

/** @param {{ id: string, title?: string }} task @param {number} minutes */
export function startPitch(task, minutes) {
  const was = get();
  if (was) writeDown(was);
  set({ taskId: task.id, title: task.title || "", minutes, startedAt: Date.now(), restingSince: 0, rested: 0 });
}
export function rest() {
  const pitch = get();
  if (pitch && !pitch.restingSince) set({ ...pitch, restingSince: Date.now() });
}
export function climbOn() {
  const pitch = get();
  if (pitch?.restingSince) set({ ...pitch, rested: pitch.rested + (Date.now() - pitch.restingSince), restingSince: 0 });
}
/** More rope. @param {number} minutes */
export function longer(minutes) {
  const pitch = get();
  if (pitch) set({ ...pitch, minutes: Math.ceil(climbedFor(pitch) / 60) + minutes });
}
/** Off the wall, and the time is written down. */
export function endPitch() {
  const pitch = get();
  if (pitch) writeDown(pitch);
  set(null);
}

const onStorage = (/** @type {StorageEvent} */ event) => {
  if (event.key !== KEY) return;
  current = load();
  listeners.forEach((listener) => listener());
};
/** @param {() => void} listener */
function subscribe(listener) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

/** The pitch being climbed, or null. */
export function usePitch() {
  return useSyncExternalStore(subscribe, get, () => null);
}
