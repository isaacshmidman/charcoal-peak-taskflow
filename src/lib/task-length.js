// @ts-check
/**
 * @file How long a new time lasts: the length the person last set by hand,
 * an hour until they have. Kept on this device.
 */
import { parseTaskTime } from "@/lib/sort-helpers";
import { taskEnd } from "../../backend/lib/task-times.js";

const KEY = "taskLength";

function usualLength() {
  try {
    const minutes = Number(window.localStorage.getItem(KEY));
    if (minutes > 0 && minutes < 24 * 60) return minutes;
  } catch { /* storage is off: an hour */ }
  return 60;
}

/** Remember the length between a start and an end the person chose. @param {string} start @param {string} end */
export function rememberLength(start, end) {
  const from = parseTaskTime(start);
  const to = parseTaskTime(end);
  if (from == null || to == null) return;
  try {
    window.localStorage.setItem(KEY, String(taskEnd(from, to) - from));
  } catch { /* storage is off */ }
}

/** The end a new or re-timed task gets, never past 11:59 PM. @param {string} start */
export function endFor(start) {
  const from = parseTaskTime(start);
  if (from == null) return "";
  const end = Math.min(from + usualLength(), 24 * 60 - 1);
  const hour = Math.floor(end / 60);
  return `${hour % 12 || 12}:${String(end % 60).padStart(2, "0")}${hour < 12 ? "AM" : "PM"}`;
}
