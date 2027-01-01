// @ts-check
/** @file How tall an hour is in Week and Day: four steps, chosen with + and - and kept on this device. */
import { usePref, readPref, writePref } from "@/lib/device-prefs";

/** From the shortest to the tallest. */
const STEPS = ["small", "normal", "tall", "taller"];
const HEIGHTS = {
  week: { small: 32, normal: 44, tall: 60, taller: 80 },
  day: { small: 36, normal: 48, tall: 66, taller: 88 },
};

/** @param {"week" | "day"} view @returns {number} pixels to an hour, live */
export function useHourHeight(view) {
  const size = /** @type {keyof typeof HEIGHTS.week} */ (usePref("hourSize"));
  return HEIGHTS[view][size];
}

/** One step taller (1) or shorter (-1). @param {1 | -1} by */
export function zoomHours(by) {
  const at = STEPS.indexOf(readPref("hourSize")) + by;
  if (STEPS[at]) writePref("hourSize", STEPS[at]);
}

/** Whether there is a step left that way. @param {string} size @param {1 | -1} by */
export const canZoom = (size, by) => Boolean(STEPS[STEPS.indexOf(size) + by]);
