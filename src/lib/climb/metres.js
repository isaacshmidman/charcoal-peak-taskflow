// @ts-check
/**
 * @file The climb in numbers. Everything finished is metres climbed: more
 * for something long, for the parts it had, and for what matters most to
 * the person. Nothing new is stored for it. It is all worked out from the
 * tasks themselves, so it is the same on every device and it was already
 * there on the first day.
 */
import { calendarKeyForTask } from "@/lib/calendar-order";
import { compareTasks } from "@/lib/task-sort";
import { isDueByToday, isOverdue, openTasks } from "@/lib/task-views";
import { toDateStr } from "@/lib/dates";
import { rng } from "@/lib/sky";

/** @typedef {import("@/types/tasks").TaskRecord & { id: string }} Task */
/** @typedef {{ id: string, name?: string, order?: number, color?: string }} Priority */
/** @typedef {{ id: string, task: Task, metres: number, done: boolean, late: boolean, crux: boolean }} Stop */

/** What any one thing is worth. */
export const BASE = 60;
/** The most that is still late that gets onto a day's mountain; the rest waits on Today. */
export const LATE_ON_ROUTE = 5;
/** And the most of anything: past this a day is a list, not a climb. */
const MOST = 40;

/** "9:30AM" as minutes after midnight, or null. @param {string | null | undefined} time */
export function minutesOf(time) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(time || ""));
  if (!m) return null;
  const hour = m[3] ? (Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0) : Number(m[1]);
  return hour * 60 + Number(m[2]);
}

/** The priority that matters most, when there is more than one to choose from. @param {Priority[]} priorities */
export function topPriority(priorities) {
  if (priorities.length < 2) return "";
  return [...priorities].sort((a, b) => (a.order ?? 99) - (b.order ?? 99))[0].id;
}

/**
 * How far up one task takes you.
 * @param {Partial<Task>} task
 * @param {{ top?: string, parts?: number }} [about]  `top`: the id of the highest priority. `parts`: its subtasks
 */
export function metresOf(task, { top = "", parts = 0 } = {}) {
  const from = minutesOf(task.task_time);
  const to = minutesOf(task.task_end_time);
  const long = from != null && to != null && to > from ? Math.min(180, to - from) : 0;
  const plain = BASE + long * 0.75 + Math.min(8, parts) * 15;
  return Math.round((plain * (top && task.priority_id === top ? 1.5 : 1)) / 5) * 5;
}

/** How many subtasks each task has. @param {Task[]} tasks */
export function partsOf(tasks) {
  /** @type {Map<string, number>} */
  const parts = new Map();
  for (const task of tasks) if (task.parent_id) parts.set(task.parent_id, (parts.get(task.parent_id) || 0) + 1);
  return parts;
}

/** The day something was finished, here. @param {Partial<Task>} task */
export function finishedOn(task) {
  if (task.status !== "done" || !task.completed_at) return "";
  const when = new Date(task.completed_at);
  return Number.isNaN(when.getTime()) ? "" : toDateStr(when);
}

/**
 * Today as a route up a mountain: what is already finished, in the order
 * it was, then what is left. Late things come first (they are the ground
 * nearest you), then what has a time, then the rest by priority.
 *
 * @param {{ tasks: Task[], priorities: Priority[], hiddenCalendars?: Set<string>, todayStart: Date }} input
 *   `tasks` without calendar events
 */
export function routeFor({ tasks, priorities, hiddenCalendars, todayStart }) {
  const top = topPriority(priorities);
  const parts = partsOf(tasks);
  const today = toDateStr(todayStart);
  /** @type {Record<string, number>} */
  const priorityOrderMap = {};
  priorities.forEach((p) => { priorityOrderMap[p.id] = p.order ?? 99; });

  const done = tasks
    .filter((t) => !t.parent_id && finishedOn(t) === today && !hiddenCalendars?.has(calendarKeyForTask(/** @type {any} */ (t))))
    .sort((a, b) => String(a.completed_at).localeCompare(String(b.completed_at)));
  const open = openTasks(tasks, hiddenCalendars).filter((t) => isDueByToday(t, todayStart));
  const late = open.filter((t) => isOverdue(t, todayStart)).sort((a, b) => String(b.due_date).localeCompare(String(a.due_date)));
  const now = open
    .filter((t) => !isOverdue(t, todayStart))
    .sort((a, b) => (minutesOf(a.task_time) ?? 9999) - (minutesOf(b.task_time) ?? 9999) || compareTasks(a, b, "priority_asc", { priorityOrderMap }));

  const lateOn = late.slice(0, LATE_ON_ROUTE);
  const ahead = [...lateOn, ...now].slice(0, Math.max(1, MOST - done.length));
  /** @type {Stop[]} */
  const stops = [...done, ...ahead].map((task) => ({
    id: task.id,
    task,
    metres: metresOf(task, { top, parts: parts.get(task.id) }),
    done: task.status === "done",
    late: task.status !== "done" && isOverdue(task, todayStart),
    crux: false,
  }));
  // The hardest move of the day, when there are enough to have one.
  if (stops.length >= 3 && top) {
    const hard = stops.filter((s) => s.task.priority_id === top).sort((a, b) => b.metres - a.metres)[0];
    if (hard) hard.crux = true;
  }
  const sum = (/** @type {Stop[]} */ list) => list.reduce((total, stop) => total + stop.metres, 0);
  return {
    day: today,
    name: peakName(today),
    stops,
    at: done.length,
    climbed: sum(stops.filter((s) => s.done)),
    top: sum(stops),
    late: late.length,
    /** Late things that did not fit on the mountain. */
    waiting: open.length - ahead.length,
  };
}
/** @typedef {ReturnType<typeof routeFor>} Route */

/** What is left of a day: its own, and what is late. @param {Pick<Route, "stops" | "at" | "waiting" | "late">} route */
export function leftOn(route) {
  const all = route.stops.length - route.at + route.waiting;
  return { all, today: all - route.late, late: route.late };
}

// ── Every day is its own mountain ───────────────────────────────────────

const WORDS = ["Kettle", "Lantern", "Juniper", "Foxglove", "Marmalade", "Cinder", "Bramble", "Pocket", "Button", "Copper", "Sparrow", "Thistle", "Saddle", "Candle", "Pepper", "Tinder", "Willow", "Magpie", "Anchor", "Ember", "Biscuit", "Clover", "Feather", "Harbor", "Moth", "Otter", "Plum", "Raven", "Velvet", "Walnut", "Teacup", "Whistle", "Barley", "Cobble", "Drummer", "Ginger", "Hazel", "Ivory", "Mitten", "Nettle", "Pebble", "Quill", "Russet"];
const SHAPES = [(/** @type {string} */ w) => `${w} Peak`, (/** @type {string} */ w) => `Mount ${w}`, (/** @type {string} */ w) => `${w} Horn`, (/** @type {string} */ w) => `${w} Tooth`, (/** @type {string} */ w) => `Old ${w}`, (/** @type {string} */ w) => `The ${w}`];

/** A day as a number that never changes. @param {string} day  yyyy-MM-dd */
export const seedOf = (day) => Number(String(day).replace(/\D/g, "")) || 1;

/** The name of a day's mountain: always the same for the same day. @param {string} day */
export function peakName(day) {
  const r = rng(seedOf(day) * 13 + 5);
  r();
  const word = WORDS[Math.floor(r() * WORDS.length)];
  return SHAPES[Math.floor(r() * SHAPES.length)](word);
}

/**
 * Every day something was finished on, oldest first.
 * @param {{ tasks: Task[], priorities: Priority[] }} input
 */
export function climbedDays({ tasks, priorities }) {
  const top = topPriority(priorities);
  const parts = partsOf(tasks);
  /** @type {Map<string, { day: string, name: string, metres: number, tasks: Task[] }>} */
  const days = new Map();
  for (const task of tasks) {
    if (task.parent_id) continue;
    const day = finishedOn(task);
    if (!day) continue;
    const entry = days.get(day) || { day, name: peakName(day), metres: 0, tasks: [] };
    entry.metres += metresOf(task, { top, parts: parts.get(task.id) });
    entry.tasks.push(task);
    days.set(day, entry);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * What a person gets done on a day they get something done: the middle of
 * the last two weeks' days, so one huge day doesn't set the bar.
 * @param {{ day: string, tasks: unknown[] }[]} days  oldest first
 * @param {string} today
 * @returns {number}  0 when there is too little to go on
 */
export function usualDay(days, today) {
  const counts = days.filter((d) => d.day < today).slice(-14).map((d) => d.tasks.length).sort((a, b) => a - b);
  if (counts.length < 3) return 0;
  return counts[Math.floor(counts.length / 2)];
}

/** Real mountains, low to high, in metres above the sea. */
export const MOUNTAINS = [
  { name: "Vesuvius", where: "Italy", height: 1281 },
  { name: "Ben Nevis", where: "Scotland", height: 1345 },
  { name: "Mount Olympus", where: "Greece", height: 2918 },
  { name: "Mount Fuji", where: "Japan", height: 3776 },
  { name: "The Matterhorn", where: "Switzerland and Italy", height: 4478 },
  { name: "Mont Blanc", where: "France and Italy", height: 4806 },
  { name: "Kilimanjaro", where: "Tanzania", height: 5895 },
  { name: "Denali", where: "Alaska", height: 6190 },
  { name: "Aconcagua", where: "Argentina", height: 6961 },
  { name: "K2", where: "Pakistan and China", height: 8611 },
  { name: "Everest", where: "Nepal and China", height: 8849 },
];
const ROUND = MOUNTAINS.reduce((sum, m) => sum + m.height, 0);

/**
 * Where all the metres so far have got someone: up each real mountain in
 * turn, from the sea to its top, and round again after Everest.
 * @param {number} total
 */
export function standing(total) {
  const round = Math.floor(total / ROUND);
  let left = total - round * ROUND;
  let index = 0;
  while (index < MOUNTAINS.length - 1 && left >= MOUNTAINS[index].height) {
    left -= MOUNTAINS[index].height;
    index += 1;
  }
  return { round, index, mountain: MOUNTAINS[index], up: left, toGo: MOUNTAINS[index].height - left };
}

/** "12,480 m" @param {number} metres */
export const inMetres = (metres) => `${Math.round(metres).toLocaleString("en-US")} m`;
