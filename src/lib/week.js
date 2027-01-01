// @ts-check
/**
 * @file Week maths that follows "Week starts on" (lib/device-prefs.js), for
 * the calendar and anything else that speaks of "this week".
 */
import { addDays } from "date-fns/addDays";
import { endOfWeek } from "date-fns/endOfWeek";
import { getWeek } from "date-fns/getWeek";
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

/**
 * The number of the week a date is in. Weeks that start on Monday are
 * numbered as ISO does (week 1 has the year's first Thursday); the others
 * count from the week with January 1 in it.
 * @param {Date} date @param {WeekStart} weekStartsOn
 */
export const weekNumber = (date, weekStartsOn) => getWeek(date, { weekStartsOn, firstWeekContainsDate: weekStartsOn === 1 ? 4 : 1 });

/** Whether Week shows this day: all of them, or only Monday to Friday. @param {Date} date @param {boolean} weekends */
export const isShownDay = (date, weekends) => weekends || (date.getDay() !== 0 && date.getDay() !== 6);

/** The first `count` days shown from `first` on. @param {Date} first @param {number} count @param {boolean} weekends */
export function shownDays(first, count, weekends) {
  const days = [];
  for (let day = first; days.length < count; day = addDays(day, 1)) if (isShownDay(day, weekends)) days.push(day);
  return days;
}

/** As many shown days on from `date` (or back). @param {Date} date @param {number} by @param {boolean} weekends */
export function stepShownDays(date, by, weekends) {
  let day = date;
  for (let left = Math.abs(by); left > 0;) {
    day = addDays(day, Math.sign(by));
    if (isShownDay(day, weekends)) left -= 1;
  }
  return day;
}
