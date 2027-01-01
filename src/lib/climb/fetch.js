// @ts-check
/**
 * @file Asking the dog what to do next. It brings back one thing, with one
 * reason, so nobody has to choose from a list: something about to begin
 * first, then what matters most today, what has waited, the rest of today,
 * and then a way to get ahead. What is tagged "waiting" waits on somebody
 * else, so it is never brought.
 */
import { format } from "date-fns";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { clock, fullClock } from "@/lib/day-picture";
import { isOverdue, openTasks } from "@/lib/task-views";
import { compareTasks } from "@/lib/task-sort";
import { minutesOf, topPriority } from "./metres";

/** @typedef {import("./metres").Task} Task */
/** @typedef {{ task: Task, why: string }} Find */

const EVENT = "askTheDog";
/** Send the dog off. (components/company/Fetch.jsx brings it back.) */
export const askDog = () => window.dispatchEvent(new Event(EVENT));
/** @param {() => void} listener */
export function onAskDog(listener) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

const SKIPPED = "dogNotToday";
/** What was told "Not today" on a day, on this device. @param {string} day  yyyy-MM-dd  @returns {Set<string>} */
export function notToday(day) {
  try {
    const kept = JSON.parse(localStorage.getItem(SKIPPED) || "null");
    return new Set(kept?.day === day ? kept.ids : []);
  } catch {
    return new Set();
  }
}
/** @param {string} day @param {string} id */
export function setNotToday(day, id) {
  const ids = notToday(day).add(id);
  try { localStorage.setItem(SKIPPED, JSON.stringify({ day, ids: [...ids] })); } catch { /* it lasts until the dog is asked again */ }
}

const SENT_AWAY = "dogSentAway";
/** Sent away this often in a day, it is left at home until the next. */
const ENOUGH = 2;

/** How often each was sent away on a day, on this device. @param {string} day @returns {Record<string, number>} */
function sentAway(day) {
  try {
    const kept = JSON.parse(localStorage.getItem(SENT_AWAY) || "null");
    return kept?.day === day && kept.times ? kept.times : {};
  } catch {
    return {};
  }
}
/** The dog was sent back with it, for something else. @param {string} day  yyyy-MM-dd @param {string} id */
export function sendAway(day, id) {
  const times = sentAway(day);
  times[id] = (times[id] || 0) + 1;
  try { localStorage.setItem(SENT_AWAY, JSON.stringify({ day, times })); } catch { /* not remembered: it may be brought again */ }
}
/** What isn't to be fetched again today. @param {string} day @returns {Set<string>} */
export function sentEnough(day) {
  return new Set(Object.entries(sentAway(day)).filter(([, times]) => times >= ENOUGH).map(([id]) => id));
}

const FETCHES = "dogFetches";
/** How often the dog has come back with something on a day, on this device. @param {string} day  yyyy-MM-dd */
export function fetchesOn(day) {
  try {
    const kept = JSON.parse(localStorage.getItem(FETCHES) || "null");
    return kept?.day === day ? Number(kept.times) || 0 : 0;
  } catch {
    return 0;
  }
}
/** It is back with one. @param {string} day  yyyy-MM-dd */
export function countFetch(day) {
  const times = fetchesOn(day) + 1;
  try { localStorage.setItem(FETCHES, JSON.stringify({ day, times })); } catch { /* it takes the long way again */ }
}

/** Tagged "waiting", however it is typed: somebody else has the next move. @param {Task} task */
export const isWaiting = (task) => Array.isArray(task.tags) && task.tags.some((tag) => String(tag).trim().toLowerCase() === "waiting");

/** The longest a quick one may be booked for, in minutes, and the most its notes may say. */
const QUICK_MINUTES = 15;
const QUICK_NOTES = 140;
/**
 * Something for ten spare minutes: no parts, no long notes, and if it says
 * how long it takes, not long.
 * @param {Task} task @param {Task[]} tasks  with the subtasks
 */
export function isQuick(task, tasks) {
  const from = minutesOf(task.task_time);
  const to = minutesOf(task.task_end_time);
  if (from != null && to != null && to - from > QUICK_MINUTES) return false;
  return String(task.description || "").trim().length <= QUICK_NOTES && !tasks.some((part) => part.parent_id === task.id);
}

const DAY = 24 * 60 * 60 * 1000;
/** "Monday", or "Nov 30" when that is not a Monday anyone would think of. @param {Date} day @param {number} away  in days */
const named = (day, away) => (Math.abs(away) < 7 ? format(day, "EEEE") : format(day, "MMM d"));

/**
 * Everything the dog could bring, the best first.
 * @param {{ tasks: Task[], priorities: import("./metres").Priority[], hiddenCalendars?: Set<string>, todayStart: Date, minutes: number, skip?: Set<string> }} input
 *   `tasks` without calendar events. `minutes`: the time it is. `skip`: told "Not today", and left alone while it stays dated after today
 * @returns {Find[]}
 */
export function findsFor({ tasks, priorities, hiddenCalendars, todayStart, minutes, skip }) {
  const top = topPriority(priorities);
  const topName = priorities.find((p) => p.id === top)?.name || "";
  /** @type {Record<string, number>} */
  const priorityOrderMap = {};
  priorities.forEach((p) => { priorityOrderMap[p.id] = p.order ?? 99; });
  const today = toDateStr(todayStart);

  const finds = openTasks(tasks, hiddenCalendars)
    .filter((task) => !isWaiting(task) && !(skip?.has(task.id) && String(task.due_date || "") > today) && !hiddenCalendars?.has(calendarKeyForTask(/** @type {any} */ (task))))
    .map((task) => {
      const most = Boolean(top) && task.priority_id === top;
      const matters = most && topName ? `, and it's marked ${topName}` : "";
      const due = task.due_date ? fromDateStr(task.due_date) : null;
      const away = due ? Math.round((due.getTime() - todayStart.getTime()) / DAY) : null;
      const at = task.due_date === today ? minutesOf(task.task_time) : null;
      if (at != null && at >= minutes - 30 && at <= minutes + 60) {
        const wait = at - minutes;
        return { task, rank: 0, why: wait > 1 ? `It's at ${clock(at)}, ${wait} minutes from now.` : wait >= -1 ? "It's time for it now." : `It began at ${clock(at)}.` };
      }
      if (isOverdue(task, todayStart)) return { task, rank: most ? 1 : 3, why: `It has been with you since ${named(/** @type {Date} */ (due), /** @type {number} */ (away))}${matters}.` };
      if (at != null && at > minutes) return { task, rank: 6, why: `It isn't until ${fullClock(at)}, but it could be done early.` };
      if (away === 0) return { task, rank: most ? 2 : 4, why: `It's for today${matters}.` };
      if (away == null) return { task, rank: most ? 5 : 7, why: most && topName ? `It has no date, but it's marked ${topName}.` : "It has no date, so today is as good as any." };
      return { task, rank: away <= 7 ? 5.5 : 8, why: `It's due ${away === 1 ? "tomorrow" : named(/** @type {Date} */ (due), away)}. You'd be ahead.` };
    });
  return finds
    .sort((a, b) => a.rank - b.rank
      || (a.rank === 0 ? (minutesOf(a.task.task_time) ?? 0) - (minutesOf(b.task.task_time) ?? 0) : 0)
      || compareTasks(a.task, b.task, "priority_asc", { priorityOrderMap })
      || String(a.task.due_date || "9").localeCompare(String(b.task.due_date || "9"))
      || String(a.task.id).localeCompare(String(b.task.id)))
    .map(({ task, why }) => ({ task, why }));
}
