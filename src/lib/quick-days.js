// @ts-check
/**
 * @file The quick day choices wherever a date is picked: Today, Tomorrow,
 * Saturday (Monday to Thursday, when it is still a way off) and Next week,
 * which is the coming Monday. Also how a day is said in a message. Pure, so
 * every date pop-up can share it.
 */
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { fromDateStr, toDateStr } from "@/lib/dates";

/** The Monday after `now`: a week on, when today is a Monday. @param {Date} [now] */
export const nextMonday = (now = new Date()) => addDays(now, (8 - now.getDay()) % 7 || 7);

/**
 * @param {Date} [now]
 * @returns {{ id: "today" | "tomorrow" | "saturday" | "next-week", label: string, date: string }[]}
 */
export function quickDays(now = new Date()) {
  const weekday = now.getDay();
  /** @type {ReturnType<typeof quickDays>} */
  const days = [
    { id: "today", label: "Today", date: toDateStr(now) },
    { id: "tomorrow", label: "Tomorrow", date: toDateStr(addDays(now, 1)) },
  ];
  // On a Friday it is "Tomorrow", and over the weekend it has come.
  if (weekday >= 1 && weekday <= 4) days.push({ id: "saturday", label: "Saturday", date: toDateStr(addDays(now, 6 - weekday)) });
  days.push({ id: "next-week", label: "Next week", date: toDateStr(nextMonday(now)) });
  return days;
}

/**
 * A day inside a sentence: "today", "tomorrow", "Fri, Jan 8" (with the year
 * once it is most of a year off).
 * @param {string} dateStr  "yyyy-MM-dd"
 * @param {Date} [now]
 */
export function sayDay(dateStr, now = new Date()) {
  // Rounded, so a day the clocks changed on still counts as one.
  const days = Math.round((fromDateStr(dateStr).getTime() - fromDateStr(toDateStr(now)).getTime()) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return format(fromDateStr(dateStr), Math.abs(days) > 300 ? "EEE, MMM d, yyyy" : "EEE, MMM d");
}
