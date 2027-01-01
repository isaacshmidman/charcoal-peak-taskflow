// @ts-check
/**
 * @file A day or a time at the END of a title: "call mum friday 5pm". Pure,
 * and only ever an offer: nothing is applied until the person takes it (a
 * title that rescheduled its own task by mentioning a day was taken out of
 * the app once; see QuickAdd/titleTokens.js). So it is strict: the words
 * must end the title, and ordinary words ("may", "sun") are left alone.
 */
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { addWeeks } from "date-fns/addWeeks";
import { format } from "date-fns/format";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_DAYS = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
/** Short names that are words of their own: they need "on", "next", "this" or a time. */
const ALSO_WORDS = new Set(["sun", "sat", "wed"]);
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEKDAY = `${DAYS.join("|")}|${Object.keys(SHORT_DAYS).join("|")}`;

/** @param {string} body @param {string} lead  the little word that may come first */
const atEnd = (body, lead) => new RegExp(`(?:^|\\s)(?:(${lead})\\s+)?(?:${body})$`, "i");

const TIME = atEnd("(?<h12>1[0-2]|0?[1-9])(?::(?<m12>[0-5]\\d))?\\s?(?<half>am|pm)|(?<h24>[01]\\d|2[0-3]):(?<m24>[0-5]\\d)|(?<word>noon|midnight)", "at");
const EVERY_WEEKDAY = atEnd("every\\s+week\\s?day", "and");
const DATE = atEnd(
  [
    "(?<near>today|tomorrow)",
    `(?:(?<which>next|this)\\s+)?(?<weekday>${WEEKDAY})`,
    "(?<nextWeek>next week)",
    "in\\s+(?<count>\\d{1,3}|a|an|one|two|three|four)\\s+(?<unit>day|week|month)s?",
    `(?<month>${MONTH})\\.?\\s+(?<day>\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(?<year>20\\d\\d))?`,
    `(?<dayFirst>\\d{1,2})(?:st|nd|rd|th)?\\s+(?<monthAfter>${MONTH})(?:\\s+(?<yearAfter>20\\d\\d))?`,
  ].join("|"),
  "on|by",
);
/** Before the words, these change what they mean: "every friday", "before 5pm". */
const NOT_AFTER = /(?:^|\s)(every|each|last|before|after|until|till|to|from|since|-)$/i;
const COUNTS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };

/** The coming Monday, never today. @param {Date} today */
export const comingMonday = (today) => addDays(today, ((8 - today.getDay()) % 7) || 7);

/** @param {Record<string, string>} g @param {string | undefined} lead @param {Date} today @param {boolean} timed @returns {Date | null} */
function dayFrom(g, lead, today, timed) {
  if (g.near) return addDays(today, g.near.toLowerCase() === "today" ? 0 : 1);
  if (g.nextWeek) return comingMonday(today);
  if (g.weekday) {
    const name = g.weekday.toLowerCase();
    if (ALSO_WORDS.has(name) && !g.which && !lead && !timed) return null;
    const wanted = DAYS.includes(name) ? DAYS.indexOf(name) : SHORT_DAYS[/** @type {keyof typeof SHORT_DAYS} */ (name)];
    const ahead = (wanted - today.getDay() + 7) % 7;
    // "this friday" on a Friday is today; a bare "friday" is the coming one.
    return addDays(today, ahead || (g.which?.toLowerCase() === "this" ? 0 : 7));
  }
  if (g.count) {
    const n = COUNTS[/** @type {keyof typeof COUNTS} */ (g.count.toLowerCase())] ?? Number(g.count);
    if (!n) return null;
    const add = { day: addDays, week: addWeeks, month: addMonths }[/** @type {"day"} */ (g.unit.toLowerCase())];
    return add(today, n);
  }
  const month = MONTHS.indexOf((g.month || g.monthAfter).slice(0, 3).toLowerCase());
  const day = Number(g.day || g.dayFirst);
  const written = g.year || g.yearAfter;
  const on = (/** @type {number} */ year) => new Date(year, month, day);
  let date = on(written ? Number(written) : today.getFullYear());
  if (!written && date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) date = on(today.getFullYear() + 1);
  // "feb 30" is not a day.
  return date.getMonth() === month && date.getDate() === day ? date : null;
}

/** "5:00PM", as tasks store it. @param {number} hour 0 to 23 @param {number} minute */
const stored = (hour, minute) => `${hour % 12 || 12}:${String(minute).padStart(2, "0")}${hour < 12 ? "AM" : "PM"}`;

/** @param {Record<string, string>} g @returns {string} */
function timeFrom(g) {
  if (g.word) return g.word.toLowerCase() === "noon" ? "12:00PM" : "12:00AM";
  if (g.h24) return stored(Number(g.h24), Number(g.m24));
  return stored((Number(g.h12) % 12) + (g.half.toLowerCase() === "pm" ? 12 : 0), Number(g.m12 || 0));
}

/** Take a match off the end. Null when the word before it rules it out. @param {string} text @param {RegExp} pattern */
function takeEnd(text, pattern) {
  const match = pattern.exec(text);
  if (!match) return null;
  const rest = text.slice(0, match.index).trimEnd();
  return NOT_AFTER.test(rest) ? null : { rest, match };
}

/** @typedef {{ kind: "date" | "time" | "repeat", words: string }} Piece */
/**
 * @typedef {{ title: string, date: string, time: string, repeat?: "weekdays" }} When  `title` is
 *   without the words; `date` "yyyy-MM-dd" or "" (a time alone); `time` "5:00PM" or "".
 *   `repeat` is there for "every weekday", the one repeat read from words.
 */

/**
 * `parseWhen` with the words each part was read from, in the title's order,
 * so a form can leave any of them in the title as plain words.
 *
 * @param {string} title
 * @param {Date} today
 * @returns {(When & { pieces: Piece[] }) | null}
 */
export function readWhen(title, today) {
  let rest = String(title || "").trimEnd();
  let time = "";
  /** @type {Date | null} */
  let date = null;
  /** @type {Piece[]} */
  const pieces = [];
  /** Each piece is taken off the end, so it stands before those taken already. */
  const take = (/** @type {Piece["kind"]} */ kind, /** @type {string} */ shorter) => {
    pieces.unshift({ kind, words: rest.slice(shorter.length).trim() });
    rest = shorter;
  };

  const takeTime = () => {
    const found = takeEnd(rest, TIME);
    if (!found) return;
    const g = /** @type {Record<string, string>} */ (found.match.groups);
    // "noon" and "midnight" are words too: they need "at" or a day.
    if (g.word && !found.match[1] && !date && !DATE.test(found.rest)) return;
    time = timeFrom(g);
    take("time", found.rest);
  };
  const takeDate = () => {
    const found = takeEnd(rest, DATE);
    if (!found) return;
    const timed = !!time || TIME.test(found.rest);
    date = dayFrom(/** @type {Record<string, string>} */ (found.match.groups), found.match[1], today, timed);
    if (date) take("date", found.rest);
  };

  let repeats = false;
  const takeRepeat = () => {
    const found = takeEnd(rest, EVERY_WEEKDAY);
    if (!found) return;
    repeats = true;
    take("repeat", found.rest);
  };

  takeTime();
  takeRepeat();
  takeDate();
  if (!repeats) takeRepeat();
  if (!time) takeTime();
  // Something has to be left to be the task's name.
  if (!rest || (!date && !time && !repeats)) return null;
  return { title: rest, date: date ? format(date, "yyyy-MM-dd") : "", time, ...(repeats ? { repeat: /** @type {const} */ ("weekdays") } : {}), pieces };
}

/**
 * @param {string} title
 * @param {Date} today
 * @returns {When | null}
 */
export function parseWhen(title, today) {
  const read = readWhen(title, today);
  if (!read) return null;
  const { pieces: _pieces, ...when } = read;
  return when;
}
