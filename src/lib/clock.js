// @ts-check
/**
 * @file How an hour is written for people: "2:00 PM" or "14:00", by the
 * choice in Settings → Appearance. Only what is shown goes through here. What
 * is saved stays as it always was ("2:00PM"), so nothing that reads a stored
 * time may use these.
 */
import { readPref } from "@/lib/device-prefs";

/** @type {boolean | null} */
let deviceIs24 = null;

/** Whether hours are written from 0 to 23. */
export function is24Hour() {
  const choice = readPref("clock");
  if (choice !== "device") return choice === "24";
  deviceIs24 ??= (() => {
    try {
      return !new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12;
    } catch {
      return false;
    }
  })();
  return deviceIs24;
}

const DAY = 24 * 60;
const two = (/** @type {number} */ n) => String(n).padStart(2, "0");

/**
 * Minutes after midnight: "2:00 PM" or "14:00".
 * @param {number} minutes  past a day's end counts on into the next
 */
export function sayMinutes(minutes) {
  const at = ((Math.round(minutes) % DAY) + DAY) % DAY;
  const hour = Math.floor(at / 60);
  if (is24Hour()) return `${two(hour)}:${two(at % 60)}`;
  return `${hour % 12 || 12}:${two(at % 60)} ${hour < 12 ? "AM" : "PM"}`;
}

/** A whole hour beside a grid: "2 PM" or "14:00". @param {number} hour */
export function sayHour(hour) {
  const at = ((hour % 24) + 24) % 24;
  return is24Hour() ? `${two(at)}:00` : `${at % 12 || 12} ${at < 12 ? "AM" : "PM"}`;
}

/** As short as it can be: "2 PM", "2:15 PM", "14:15". @param {number} minutes */
export const sayShort = (minutes) => (minutes % 60 === 0 ? sayHour(minutes / 60) : sayMinutes(minutes));

/** @param {Date} date */
export const sayDateTime = (date) => sayMinutes(date.getHours() * 60 + date.getMinutes());

/**
 * A stored time ("2:00PM", "2:00 PM", "14:00"), for reading. Anything else
 * comes back as it was.
 * @param {string | null | undefined} stored
 */
export function sayTime(stored) {
  const found = /^\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*$/i.exec(stored || "");
  if (!found) return stored || "";
  const half = found[3]?.toUpperCase();
  const hour = half ? (Number(found[1]) % 12) + (half === "PM" ? 12 : 0) : Number(found[1]);
  return sayMinutes(hour * 60 + Number(found[2] || 0));
}
