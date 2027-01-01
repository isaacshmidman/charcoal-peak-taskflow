// @ts-check
/**
 * @file Whether a task of today has passed its time. One clock serves every
 * row, and a row is drawn again only when its own answer changes.
 */
import { useSyncExternalStore } from "react";
import { toDateStr } from "@/lib/dates";

/** @type {Set<() => void>} */
const listeners = new Set();
/** @type {ReturnType<typeof setInterval> | null} */
let timer = null;
const tick = () => listeners.forEach((heard) => heard());

/** @param {() => void} heard */
function subscribe(heard) {
  listeners.add(heard);
  timer ??= setInterval(tick, 15_000);
  return () => {
    listeners.delete(heard);
    if (!listeners.size && timer) { clearInterval(timer); timer = null; }
  };
}

/**
 * @param {string | null | undefined} date  "yyyy-MM-dd"
 * @param {string | null | undefined} time  as stored, "9:00AM" or "09:00"
 * @param {Date} [now]
 */
export function hasPassed(date, time, now = new Date()) {
  if (!date || !time || date !== toDateStr(now)) return false;
  const found = /^\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*$/i.exec(time);
  if (!found) return false;
  const half = found[3]?.toUpperCase();
  const hour = half ? (Number(found[1]) % 12) + (half === "PM" ? 12 : 0) : Number(found[1]);
  return hour * 60 + Number(found[2] || 0) < now.getHours() * 60 + now.getMinutes();
}

/**
 * @param {string | null | undefined} date
 * @param {string | null | undefined} time
 */
export function usePassed(date, time) {
  return useSyncExternalStore(subscribe, () => hasPassed(date, time), () => false);
}
