// @ts-check
/**
 * @file What the magnifying glass shows of a place: the few things worth
 * knowing before going in, as numbers that float over it, light standing on
 * the ground round it, and one sentence. Going in is for the rest.
 *
 * Every number is counted by the same functions as the page it stands for
 * (lib/home-blocks.js, lib/task-views.js), so the two can't disagree.
 */
import { minutesThisWeek, readSat } from "@/lib/train/log";
import { finishedOn, inMetres } from "@/lib/climb/metres";
import { toDateStr } from "@/lib/dates";
import { clock } from "@/lib/day-picture";
import { dayAgenda, finishedThisWeek, scheduleToday, weekProgress } from "@/lib/home-blocks";
import { openTasks } from "@/lib/task-views";

/** @typedef {"done" | "late" | "ahead" | ""} Tone */
/** @typedef {{ label: string, value: number, tone: Tone }} Column */
/**
 * @typedef {{ title: string, line: string, open: string, facts: { n: string, label: string, tone?: Tone }[],
 *   columns?: Column[], ring?: number | null, slips?: string[] }} Glance
 *   `columns`: light standing round the place, one for each. `ring`: a share of 1, round a mountain's foot. `slips`: papers in the air
 */
/**
 * @typedef {{ route: import("@/lib/climb/metres").Route, faces: import("./world").Face[], tasks: any[], everything: any[], notes: any[] | null, deleted: any[] | null,
 *   hidden: Set<string>, todayStart: Date, minutes: number, ways: any[] }} Known
 *   `tasks`: without calendar events; `everything`: with them. `notes` and `deleted`: null until they have loaded
 */

const many = (/** @type {number} */ n, /** @type {string} */ one, more = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;
const n = (/** @type {number} */ value) => value.toLocaleString("en-US");
const titleOf = (/** @type {any} */ thing) => String(thing?.title || "").trim() || "Untitled";
const kept = (/** @type {any[]} */ facts) => facts.filter(Boolean);

/** The last seven days, today last, and what was finished on each. @param {any[]} tasks @param {Date} todayStart @returns {Column[]} */
export function lastSevenDays(tasks, todayStart) {
  /** @type {Map<string, number>} */
  const per = new Map();
  for (const task of tasks) {
    const day = !task.parent_id && finishedOn(task);
    if (day) per.set(day, (per.get(day) || 0) + 1);
  }
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(todayStart);
    date.setDate(date.getDate() - 6 + i);
    return { label: i === 6 ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" }), value: per.get(toDateStr(date)) || 0, tone: "done" };
  });
}

/** What comes next on today's clock. @param {Known} known */
export function nextUp({ everything, todayStart, hidden, minutes }) {
  const rows = scheduleToday(everything, todayStart, hidden).filter((row) => row.start != null);
  const now = rows.find((row) => Number(row.start) <= minutes && minutes < Number(row.end ?? row.start));
  if (now) return `${now.title} until ${clock(Number(now.end))}`;
  const next = rows.find((row) => Number(row.start) > minutes);
  return next ? `${next.title} at ${clock(Number(next.start))}` : "";
}

/**
 * @param {import("./world").Place} place
 * @param {Known} known
 * @returns {Glance}
 */
export function glanceOf(place, known) {
  const { route, faces, tasks, everything, notes, deleted, hidden, todayStart, ways } = known;
  const open = openTasks(tasks, hidden);
  const today = toDateStr(todayStart);
  const left = route.stops.length - route.at + route.waiting;
  const dueToday = open.filter((t) => t.due_date === today).length;
  const base = { title: place.name, open: `Open ${place.name}`, facts: /** @type {Glance["facts"]} */ ([]) };
  const next = nextUp(known);

  if (place.kind === "home") {
    const week = weekProgress(tasks, open, todayStart, hidden);
    return {
      ...base,
      line: next ? `Next, ${next}.` : left ? `${many(left, "thing")} left today.` : "The day is clear.",
      facts: kept([{ n: n(dueToday), label: "due today" }, route.late && { n: n(route.late), label: "late", tone: "late" }, { n: n(week.done), label: "done this week", tone: "done" }]),
      columns: lastSevenDays(tasks, todayStart),
    };
  }
  if (place.kind === "today") {
    const first = route.stops[route.at];
    return {
      ...base,
      line: first ? `First, ${titleOf(first.task)}.` : route.stops.length ? "All of it done." : "Nothing on it today.",
      facts: kept([{ n: n(left), label: "to go" }, route.at && { n: n(route.at), label: "done", tone: "done" }, route.late && { n: n(route.late), label: "late", tone: "late" }]),
      ring: route.stops.length ? route.at / (route.stops.length + route.waiting) : null,
    };
  }
  if (place.kind === "climb") {
    return {
      ...base, open: "Start up it",
      line: route.stops.length ? `${inMetres(route.climbed)} of ${inMetres(route.top)} climbed.` : "A rest day.",
      facts: kept([route.stops.length && { n: `${Math.round((route.climbed / (route.top || 1)) * 100)}%`, label: "of the way", tone: "done" }]),
    };
  }
  if (place.kind === "calendar") {
    const agenda = faces.map((face) => ({ face, ...dayAgenda(open, everything, face.day, hidden) }));
    const events = agenda.reduce((sum, day) => sum + day.events.length, 0);
    const due = agenda.reduce((sum, day) => sum + day.tasks.length, 0);
    const busiest = [...agenda].sort((a, b) => b.tasks.length + b.events.length - a.tasks.length - a.events.length)[0];
    const most = busiest.tasks.length + busiest.events.length;
    return {
      ...base,
      line: next ? `Next, ${next}.` : most ? `${busiest.face.name} is the fullest, with ${most}.` : "Nothing in the next seven days.",
      facts: kept([{ n: n(due), label: due === 1 ? "task this week" : "tasks this week" }, events ? { n: n(events), label: events === 1 ? "event" : "events" } : null]),
      columns: agenda.map((day, i) => ({ label: day.face.short, value: day.tasks.length + day.events.length, tone: i ? "ahead" : "done" })),
    };
  }
  if (place.kind === "tasks") {
    const undated = open.filter((t) => !t.due_date).length;
    return {
      ...base,
      line: open.length ? `${many(open.length, "open task")}, ${undated ? `${n(undated)} with no date` : "all with a date"}.` : "Nothing open at all.",
      facts: kept([{ n: n(open.length), label: "open" }, { n: n(open.filter((t) => t.due_date && t.due_date > today).length), label: "ahead", tone: "ahead" }, route.late && { n: n(route.late), label: "late", tone: "late" }]),
    };
  }
  if (place.kind === "completed") {
    const week = finishedThisWeek(tasks, todayStart, hidden);
    const all = tasks.filter((t) => !t.parent_id && t.status === "done").length;
    return {
      ...base,
      line: week.length ? `Last, ${titleOf(week[0])}.` : all ? "Nothing yet this week." : "The first stone is still to be laid.",
      facts: [{ n: n(week.length), label: "this week", tone: "done" }, { n: n(all), label: "in all" }],
      columns: lastSevenDays(tasks, todayStart),
    };
  }
  if (place.kind === "notes") {
    const latest = (notes || []).slice(0, 3);
    return {
      ...base,
      line: !notes ? "Finding the journal." : latest.length ? `Last open at ${titleOf(latest[0])}.` : "An empty journal.",
      facts: notes ? [{ n: n(notes.length), label: notes.length === 1 ? "note" : "notes" }] : [],
      slips: latest.map(titleOf),
    };
  }
  if (place.kind === "expeditions") {
    const under = ways.filter((way) => !way.stored.reached);
    return {
      ...base,
      line: under.length ? `${under[0].name}, ${under[0].at} of ${many(under[0].total, "step")}.` : "No big goal under way.",
      facts: kept([{ n: n(under.length), label: "under way" }, ways.length > under.length && { n: n(ways.length - under.length), label: "climbed", tone: "done" }]),
      ring: under.length && under[0].total ? under[0].at / under[0].total : null,
    };
  }
  if (place.kind === "tag" || place.kind === "way") {
    const mine = open.filter((t) => (t.tags || []).includes(place.name)).sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9")));
    const all = (place.open || 0) + (place.done || 0);
    return {
      ...base,
      line: mine.length ? `Next, ${titleOf(mine[0])}.` : "Everything on it is done.",
      facts: kept([{ n: n(place.open || 0), label: "to do" }, place.done && { n: n(place.done), label: "done", tone: "done" }, place.late && { n: n(place.late), label: "late", tone: "late" }]),
      ring: all ? (place.done || 0) / all : null,
    };
  }
  if (place.kind === "deleted") {
    return {
      ...base,
      line: !deleted ? "Looking down." : deleted.length ? "What's down there can still be brought back." : "Nothing down there.",
      facts: deleted ? [{ n: n(deleted.length), label: deleted.length === 1 ? "thing" : "things" }] : [],
    };
  }
  if (place.kind === "camp") return { ...base, open: "Sit by the fire", line: left ? `${many(left, "thing")} to put away before the day is over.` : "The day is done. Come and sit.", facts: [] };
  if (place.kind === "range") return { ...base, open: "See your range", line: "Every day so far, as mountains.", facts: [{ n: n(new Set(tasks.map(finishedOn).filter(Boolean)).size), label: "days climbed", tone: "done" }] };
  if (place.kind === "training") {
    const minutes = minutesThisWeek(readSat());
    return { ...base, open: "Take a breath", line: "A quiet minute, to settle down or get ready.", facts: minutes ? [{ n: n(minutes), label: minutes === 1 ? "minute this week" : "minutes this week", tone: "done" }] : [] };
  }
  return { ...base, line: "How it looks, how it opens, and what it connects to.", facts: [] };
}
