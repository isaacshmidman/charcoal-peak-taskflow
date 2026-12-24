// @ts-check
/**
 * @file When a task with times ends. A task has one day (due_date), a start
 * and an end, each only a time on the clock, so an end that comes before
 * the start is on the next day: 11:00PM to 7:00AM is a night's sleep. The
 * calendar, both calendar syncs, the AI tools and the Schedule Builder all
 * read times through here, so they agree.
 *
 * Only up to sixteen hours: past that, an end before the start is far more
 * likely a slip (5:00PM to 4:00PM) than a task most of a day long, and it
 * counts as no end at all.
 */

const DAY = 24 * 60;
export const LONGEST_OVERNIGHT = 16 * 60;
/** How long a task lasts when it has a start and no end. */
const USUAL_LENGTH = 60;

/**
 * Whether an end belongs to the day after the start.
 * @param {number} start  minutes after midnight
 * @param {number | null | undefined} end
 */
export function endsNextDay(start, end) {
  return end != null && end <= start && end + DAY - start <= LONGEST_OVERNIGHT;
}

/**
 * When a task ends, in minutes after the midnight its day began with: past
 * 1440 when it runs into the next day.
 * @param {number} start
 * @param {number | null | undefined} end
 */
export function taskEnd(start, end) {
  if (end == null) return start + USUAL_LENGTH;
  if (end > start) return end;
  return endsNextDay(start, end) ? end + DAY : start + USUAL_LENGTH;
}

/**
 * YYYY-MM-DD, some days on.
 * @param {string} ymd
 * @param {number} days
 */
export function addDaysTo(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * How many days from one YYYY-MM-DD to another.
 * @param {string} from
 * @param {string} to
 */
export function daysBetween(from, to) {
  const at = (/** @type {string} */ ymd) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/**
 * Whether a calendar event's end can be a task's end time: the same day, or
 * a night that runs into the next. An event longer than that keeps only its
 * start.
 * @param {Date} start
 * @param {Date} end
 * @param {string} startDay  YYYY-MM-DD, in the calendar's time zone
 * @param {string} endDay
 */
export function endFitsTask(start, end, startDay, endDay) {
  if (endDay === startDay) return true;
  return endDay === addDaysTo(startDay, 1) && end.getTime() - start.getTime() <= LONGEST_OVERNIGHT * 60_000;
}
