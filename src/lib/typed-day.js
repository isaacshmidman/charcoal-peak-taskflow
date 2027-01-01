// @ts-check
/**
 * @file The day someone means by what they type with a pop-up month open:
 * "fri", "tomorrow", "next week", "jan 5", or a day of the month alone.
 * Words are read as at the end of a title (lib/title-when.js), so both
 * understand the same ones.
 */
import { parseWhen } from "@/lib/title-when";
import { toDateStr } from "@/lib/dates";

/** Names that can be cut short while typing. */
const NAMES = ["today", "tomorrow", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * @param {string} typed
 * @param {Date} [now]
 * @returns {string} "yyyy-MM-dd", or "" when it names no day
 */
export function typedDay(typed, now = new Date()) {
  const words = typed.trim().toLowerCase().replace(/\s+/g, " ");
  if (!words) return "";

  // A number alone is that day of this month, or of the next one that has it.
  if (/^\d{1,2}$/.test(words)) {
    const day = Number(words);
    for (let ahead = 0; ahead < 3 && day >= 1 && day <= 31; ahead += 1) {
      const date = new Date(now.getFullYear(), now.getMonth() + ahead, day);
      if (date.getDate() === day && toDateStr(date) >= toDateStr(now)) return toDateStr(date);
    }
    return "";
  }

  // "tom" and "thurs" as far as they can only mean one name.
  const meant = words.replace(/[a-z]+$/, (last) => {
    if (last.length < 2) return last;
    const found = NAMES.filter((name) => name.startsWith(last));
    return found.length === 1 ? found[0] : last;
  });
  // "on" lets the short names that are also words ("sat", "wed") be read.
  const read = parseWhen(`x on ${meant}`, now);
  return read && read.title === "x" && !read.time ? read.date : "";
}
