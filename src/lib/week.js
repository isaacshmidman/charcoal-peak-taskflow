// @ts-check
/**
 * @file Week maths that follows "Week starts on" (lib/device-prefs.js), for
 * the calendar and anything else that speaks of "this week".
 */
import { endOfWeek } from "date-fns/endOfWeek";
import { startOfWeek } from "date-fns/startOfWeek";

/** @typedef {0 | 1 | 6} WeekStart  as Date#getDay counts: Sunday, Monday, Saturday */

/** @param {Date} date @param {WeekStart} weekStartsOn */
export const weekRange = (date, weekStartsOn) => ({
  start: startOfWeek(date, { weekStartsOn }),
  end: endOfWeek(date, { weekStartsOn }),
});

/** The seven days of a week in the order they are shown, as Date#getDay counts. @param {WeekStart} weekStartsOn */
export const weekdayOrder = (weekStartsOn) => Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);

/** Which column of the week a date stands in, 0 to 6. @param {Date} date @param {WeekStart} weekStartsOn */
export const weekColumn = (date, weekStartsOn) => (date.getDay() - weekStartsOn + 7) % 7;
