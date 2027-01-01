// @ts-check
/**
 * @file A schedule's times as a person reads them: 2:00 PM or 14:00, by the
 * choice in Settings (lib/clock.js). The rules in backend/lib/schedule.js are
 * shared with the server and always write AM and PM, so what is shown goes
 * through here. Nothing here is ever saved.
 */
import { format } from "date-fns/format";
import { sayMinutes, sayShort, sayTime } from "@/lib/clock";
import { DAY, dayOf, dayOfEnd, isFilled } from "@/lib/schedule";

/**
 * "7:00 AM – 8:00 AM", as formatRange writes it.
 * @param {{ start: number, end: number }} slot
 */
export function sayRange(slot) {
  const day = dayOf(slot.start);
  const on = dayOfEnd(slot.end) - day;
  return (
    `${day ? `Day ${day + 1}, ` : ""}${sayMinutes(slot.start)} – ${sayMinutes(slot.end)}` +
    (on > 1 ? ` (day ${day + on + 1})` : on === 1 ? " (next day)" : "")
  );
}

/** "10:00 PM", "2:00 AM the next day", "9:00 AM on day 3". @param {number} minutes */
export function sayEnd(minutes) {
  const day = dayOfEnd(minutes);
  return `${sayMinutes(minutes)}${day > 1 ? ` on day ${day + 1}` : day === 1 ? " the next day" : ""}`;
}

/**
 * A line for a note list: the first filled slots.
 * @param {import("@/lib/schedule").Schedule} schedule
 */
export function sayPreview(schedule) {
  const filled = schedule.slots.filter(isFilled);
  if (!filled.length) return "Empty schedule";
  return filled.slice(0, 3).map((slot) => `${sayMinutes(slot.start)} ${slot.text.trim()}`).join(" · ");
}

/**
 * When a schedule is, in a few words: "Mon, 9 to 11 AM". From the first thing
 * written in it to the last, or the whole of its hours while it is empty. The
 * day is said only when one is set.
 * @param {import("@/lib/schedule").Schedule} schedule
 */
export function sayWhen(schedule) {
  const filled = schedule.slots.filter(isFilled);
  const slots = filled.length ? filled : schedule.slots;
  const [start, end] = [slots[0].start, slots[slots.length - 1].end];
  const [first, last] = [dayOf(start), dayOfEnd(end)];
  const dayName = (/** @type {number} */ day) => {
    if (!schedule.date) return last ? `Day ${day + 1}` : "";
    const [y, m, d] = schedule.date.split("-").map(Number);
    return format(new Date(y, m - 1, d + day), "EEE");
  };
  if (first !== last) return `${dayName(first)} ${sayShort(start)} to ${dayName(last)} ${sayShort(end)}`;
  const day = dayName(first);
  if (start % DAY === 0 && end - start === DAY) return day ? `${day}, all day` : "All day";
  let from = sayShort(start);
  const to = sayShort(end);
  // "9 to 11 AM": said once when both ends share it.
  const half = /\s(AM|PM)$/.exec(to)?.[0];
  if (half && from.endsWith(half)) from = from.slice(0, -half.length);
  return `${day ? `${day}, ` : ""}${from} to ${to}`;
}

/** A sentence from the shared rules, its times written the person's way. @param {string} sentence */
export const sayTimes = (sentence) => sentence.replace(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g, (time) => sayTime(time));
