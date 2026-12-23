// @ts-check
/**
 * @file The route card somebody writes by the fire: tomorrow's hours, in a
 * schedule. It is an ordinary note with its schedule on and tomorrow's date
 * at the top, so it opens in the journal, can go to the calendar and is
 * thrown away like any other.
 */
import { activeSchedule, formatClock, parseClock, scheduleFromDefaults, setDate, setSlotText } from "@/lib/schedule";
import { toDateStr } from "@/lib/dates";
import { pageTitle } from "@/lib/climb/log";

/** @typedef {import("@/lib/schedule").Schedule} Schedule */
/** @typedef {{ title?: string, task_time?: string }} Task */

/** What a day's card is called. @param {Date} day */
export const cardTitle = (day) => `Plan for ${pageTitle(day)}`;

/**
 * The card for a day, if there is one: any note showing as a schedule that
 * starts then, wherever it was made.
 * @template {{ schedule_json?: string }} T
 * @param {T[]} notes
 * @param {string} date
 */
export const cardFor = (notes, date) => notes.find((note) => activeSchedule(note)?.date === date) || null;

/**
 * A new card for a day: an hour a line from eight to six, unless the
 * person's own settings for new schedules say otherwise.
 * @param {Date} day
 * @param {Record<string, any>} [defaults]
 */
export function newCard(day, defaults = {}) {
  const schedule = setDate(scheduleFromDefaults({ dayStart: 480, dayEnd: 1080, ...defaults }), toDateStr(day)).schedule;
  return { title: cardTitle(day), content_json: "", content_text: "", schedule_json: JSON.stringify(schedule) };
}

const plain = (/** @type {unknown} */ text) => String(text || "").trim().replace(/\s+/g, " ").toLowerCase();

/** Whether a task is written on the card already. @param {Schedule} schedule @param {Task} task */
export const isOnCard = (schedule, task) => Boolean(plain(task.title)) && schedule.slots.some((slot) => plain(slot.text).includes(plain(task.title)));

/**
 * Where a task goes on the card: the hour it has a time in if that is free,
 * or else the first free one after it, or else the first free one at all.
 * @param {Schedule} schedule
 * @param {Task} task
 * @returns {number} the slot, or -1 when they are all taken
 */
export function slotFor(schedule, task) {
  const free = (/** @type {number} */ from) => schedule.slots.findIndex((slot, i) => i >= from && !slot.text.trim());
  const at = parseClock(task.task_time || "");
  if (at == null) return free(0);
  const inIt = schedule.slots.findIndex((slot) => slot.end > at);
  const near = inIt < 0 ? -1 : free(inIt);
  return near < 0 ? free(0) : near;
}

/**
 * The card with a task written on it. One that starts at a time of its own
 * says so when the line doesn't.
 * @param {Schedule} schedule
 * @param {Task} task
 * @returns {{ schedule?: Schedule, error?: string }}
 */
export function writeOnCard(schedule, task) {
  const index = slotFor(schedule, task);
  if (index < 0) return { error: "Every line is taken. Split one in two to make room." };
  const at = parseClock(task.task_time || "");
  const title = String(task.title || "").trim();
  return setSlotText(schedule, index, at == null || at === schedule.slots[index].start ? title : `${title}, ${formatClock(at)}`);
}
