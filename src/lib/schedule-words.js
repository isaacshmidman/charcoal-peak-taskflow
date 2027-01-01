// @ts-check
/**
 * @file A schedule's times as a person reads them: 2:00 PM or 14:00, by the
 * choice in Settings (lib/clock.js). The rules in backend/lib/schedule.js are
 * shared with the server and always write AM and PM, so what is shown goes
 * through here. Nothing here is ever saved.
 */
import { sayMinutes, sayTime } from "@/lib/clock";
import { dayOf, dayOfEnd, isFilled } from "@/lib/schedule";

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

/** A sentence from the shared rules, its times written the person's way. @param {string} sentence */
export const sayTimes = (sentence) => sentence.replace(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g, (time) => sayTime(time));
