// @ts-check
/**
 * @file Expeditions: a big goal as a mountain of its own, that takes weeks.
 * Its steps are the tasks with its tag, so everything that works on tasks
 * works on it. The more steps it has, the bigger the mountain, and there is
 * a camp to reach every few of them. All of this is worked out from the
 * tasks; what is stored is in backend/lib/expedition.js.
 */
import { format } from "date-fns/format";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { parseExpedition } from "@/lib/expedition";
import { finishedOn, MOUNTAINS } from "@/lib/climb/metres";

/** @typedef {import("@/types/tasks").TaskRecord & { id: string, order?: number, created_date?: string }} Task */
/** @typedef {import("@/lib/expedition").Expedition} Stored */

const DAY = 86_400_000;
/** Whole days from one day to another. @param {string} from @param {string} to */
export const daysBetween = (from, to) => Math.round((fromDateStr(to).getTime() - fromDateStr(from).getTime()) / DAY);

/** The most steps each real mountain is taken to have: MOUNTAINS, low to high. */
const STEPS = [2, 4, 6, 9, 13, 18, 25, 33, 43, 57, Infinity];

/** Which real mountain a way of so many steps is as high as. @param {number} steps */
export const mountainFor = (steps) => STEPS.findIndex((most) => steps <= most);

/**
 * How many steps are done at each camp: none on a short way, and never one
 * at the foot or at the top.
 * @param {number} steps
 * @returns {number[]}
 */
export function campsAt(steps) {
  const camps = steps < 4 ? 0 : steps < 8 ? 1 : steps < 14 ? 2 : steps < 24 ? 3 : steps < 40 ? 4 : 5;
  return Array.from({ length: camps }, (_, i) => Math.round((steps * (i + 1)) / (camps + 1)));
}

/**
 * The steps, in the order they are climbed: finished ones as they were
 * finished, then what is left by its day, then as it was written down.
 * @param {string} name
 * @param {Task[]} tasks
 * @returns {Task[]}
 */
export function stepsOf(name, tasks) {
  const mine = tasks.filter((t) => !t.parent_id && t.task_type !== "recurring" && Array.isArray(t.tags) && t.tags.includes(name));
  const done = mine.filter((t) => t.status === "done").sort((a, b) => String(a.completed_at || "").localeCompare(String(b.completed_at || "")));
  const left = mine
    .filter((t) => t.status !== "done")
    .sort((a, b) => String(a.due_date || "9999").localeCompare(String(b.due_date || "9999")) || (a.order ?? 0) - (b.order ?? 0) || String(a.created_date || "").localeCompare(String(b.created_date || "")));
  return [...done, ...left];
}

/**
 * One expedition, as far as it has got.
 * @param {{ id: string, name: string, expedition_json?: string }} tag
 * @param {Task[]} tasks  every task, without calendar events
 * @param {Date} todayStart
 */
export function expeditionOf(tag, tasks, todayStart) {
  const stored = parseExpedition(tag.expedition_json);
  if (!stored) return null;
  const today = toDateStr(todayStart);
  const steps = stepsOf(tag.name, tasks);
  const total = steps.length;
  const at = steps.filter((t) => t.status === "done").length;
  const camps = campsAt(total);
  const index = Math.max(0, mountainFor(Math.max(1, total)));
  const mountain = MOUNTAINS[index];
  const up = (/** @type {number} */ n) => (total ? Math.round((mountain.height * n) / total / 5) * 5 : 0);
  const daysLeft = stored.by ? daysBetween(today, stored.by) : null;
  const left = total - at;
  // How fast it has gone, once there is enough to go by.
  const days = Math.max(1, daysBetween(stored.started, today) + 1);
  const since = steps.filter((t) => finishedOn(t) >= stored.started).length;
  const arrives = left && since >= 2 && days >= 3 ? toDateStr(new Date(todayStart.getTime() + Math.ceil((left * days) / since) * DAY + DAY / 2)) : "";
  return {
    id: tag.id,
    name: tag.name,
    stored,
    steps,
    total,
    at,
    left,
    index,
    mountain,
    height: mountain.height,
    /** How high it is with `n` steps done. */
    up,
    camps,
    /** How many camps have been reached. */
    camp: camps.filter((n) => at >= n).length,
    atTop: total > 0 && left === 0,
    daysLeft,
    late: steps.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length,
    undated: steps.filter((t) => t.status !== "done" && !t.due_date).length,
    /** The day it gets to the top going on like this, "" while that can't be told. */
    arrives,
  };
}
/** @typedef {NonNullable<ReturnType<typeof expeditionOf>>} Way */

/**
 * Every expedition: the ones under way first, soonest summit first, then
 * the ones that got there, last one first.
 * @param {{ id: string, name: string, expedition_json?: string }[]} tags
 * @param {Task[]} tasks
 * @param {Date} todayStart
 */
export function expeditionsOf(tags, tasks, todayStart) {
  const all = /** @type {Way[]} */ (tags.map((tag) => expeditionOf(tag, tasks, todayStart)).filter(Boolean));
  const finished = (/** @type {Way} */ e) => Boolean(e.stored.reached);
  return all.sort((a, b) => Number(finished(a)) - Number(finished(b))
    || (finished(a) ? b.stored.reached.localeCompare(a.stored.reached) : (a.stored.by || "9999").localeCompare(b.stored.by || "9999"))
    || a.name.localeCompare(b.name));
}

const things = (/** @type {number} */ n, /** @type {string} */ what) => `${n} ${what}${n === 1 ? "" : "s"}`;
const said = (/** @type {string} */ day, /** @type {string} */ today) => format(fromDateStr(day), day.slice(0, 4) === today.slice(0, 4) ? "MMM d" : "MMM d, yyyy");

/** Where it has got to: "Between camp 1 and camp 2". @param {Way} way */
export function whereabouts({ at, total, camp, camps, atTop }) {
  if (!total) return "At the foot, with no steps yet";
  if (atTop) return "At the top";
  if (!at) return "At base camp";
  if (camps[camp - 1] === at) return `At camp ${camp}`;
  if (!camps.length) return "On the way up";
  if (camp === camps.length) return `Above camp ${camp}, the last one`;
  return camp ? `Between camp ${camp} and camp ${camp + 1}` : "On the way to camp 1";
}

/** The time there is, in a few words. @param {Way} way */
export function timeLeft({ daysLeft, stored, atTop }) {
  if (stored.reached) return "";
  if (atTop || daysLeft == null) return "";
  if (daysLeft < 0) return `${things(-daysLeft, "day")} past the summit day`;
  return daysLeft === 0 ? "Summit day" : daysLeft === 1 ? "Summit day is tomorrow" : `${daysLeft} days to go`;
}

/**
 * How it is going, against the day it should be done by.
 * @param {Way} way
 * @param {string} today
 */
export function pace({ left, daysLeft, arrives, stored, total }, today) {
  if (!total || !left) return "";
  if (daysLeft == null) return arrives ? `Going on like this you're at the top around ${said(arrives, today)}.` : "";
  if (daysLeft < 0) return `${things(left, "step")} still to go. Pick a new day, or finish it off.`;
  const weeks = (daysLeft + 1) / 7;
  const need = weeks <= 1 ? `${things(left, "step")} left this week` : `${Math.max(1, Math.ceil(left / weeks))} a week gets you there`;
  if (!arrives) return `${need}.`;
  const early = daysBetween(arrives, stored.by);
  if (early >= 1) return `Going on like this you're there ${said(arrives, today)}, ${things(early, "day")} early.`;
  if (early === 0) return "Going on like this you're there right on the day.";
  return `Going on like this you're there ${said(arrives, today)}. ${need[0].toUpperCase()}${need.slice(1)} on time.`;
}

/**
 * The days to put steps on so they are spread evenly up to the summit day,
 * the last one on it. Earlier steps get earlier days.
 * @param {number} count
 * @param {{ from: string, by: string, weekdays?: boolean }} between  `weekdays`: leave weekends free
 * @returns {string[]}
 */
export function spread(count, { from, by, weekdays = false }) {
  if (!count || !by) return [];
  const first = fromDateStr(from);
  const length = Math.max(0, daysBetween(from, by));
  let days = Array.from({ length: length + 1 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  const working = days.filter((d) => d.getDay() % 6 !== 0);
  if (weekdays && working.length) days = working;
  return Array.from({ length: count }, (_, i) => toDateStr(days[Math.min(days.length - 1, Math.ceil(((i + 1) * days.length) / count) - 1)]));
}

/** The steps a re-spread would move: the ones without a day, and the late ones. @param {Way} way @param {string} today */
export const looseSteps = ({ steps }, today) => steps.filter((t) => t.status !== "done" && (!t.due_date || t.due_date < today));

/** What somebody typed, a step a line, without the dashes and numbers people put in front. @param {string} text */
export const linesOf = (text) => String(text || "").split(/\n+/).map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean);

const words = (/** @type {string} */ text, bold = false) => ({ type: "text", text, ...(bold ? { marks: [{ type: "bold" }] } : {}) });
const para = (/** @type {any[]} */ ...content) => ({ type: "paragraph", ...(content.length ? { content } : {}) });

/**
 * The page the journal gets when it is done: how high, how long, and every
 * step under the camp it was on the way to.
 * @param {Way} way
 * @param {string} today
 */
export function summitPage(way, today) {
  const { name, steps, camps, mountain, stored } = way;
  const day = stored.reached || today;
  const took = daysBetween(stored.started, day) + 1;
  const head = `As high as ${mountain.name}, ${mountain.height.toLocaleString("en-US")} m, in ${things(took, "day")}.`;
  const ends = [...camps, steps.length];
  const legs = ends.map((end, i) => ({ to: i === ends.length - 1 ? "To the top" : `To camp ${i + 1}`, steps: steps.slice(ends[i - 1] || 0, end).map((t) => t.title || "Untitled") }));
  return {
    title: `${name}: the summit`,
    content_json: JSON.stringify({
      type: "doc",
      content: [
        para(words(head, true)),
        ...legs.flatMap((leg) => [
          para(words(leg.to, true)),
          { type: "bulletList", content: leg.steps.map((text) => ({ type: "listItem", content: [para(words(text))] })) },
        ]),
        para(),
      ],
    }),
    content_text: [head, ...legs.flatMap((leg) => [leg.to, ...leg.steps])].join("\n"),
    schedule_json: "",
  };
}
