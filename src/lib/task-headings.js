// @ts-check
/**
 * @file The headings of the Tasks list, which follow what it is sorted by
 * first: days, priorities or tags. And which of them are folded away, kept
 * on this device.
 */
import { addDays } from "date-fns/addDays";
import { endOfWeek } from "date-fns/endOfWeek";
import { toDateStr } from "@/lib/dates";

/**
 * Which day heading a task is under.
 * @param {{ due_date?: string | null }} task
 * @param {Date} today
 * @param {0 | 1 | 6} weekStartsOn
 */
export function headingFor(task, today, weekStartsOn) {
  const day = task.due_date;
  if (!day) return "No date";
  const now = toDateStr(today);
  if (day < now) return "Late";
  if (day === now) return "Today";
  if (day === toDateStr(addDays(today, 1))) return "Tomorrow";
  const week = endOfWeek(today, { weekStartsOn });
  if (day <= toDateStr(week)) return "This week";
  return day <= toDateStr(addDays(week, 7)) ? "Next week" : "Later";
}

/**
 * What a list sorted like this has headings for, if anything.
 * @param {string[]} sorts
 * @returns {"date" | "priority" | "tag" | null}
 */
export function headingKind(sorts) {
  const first = sorts.find((key) => key !== "none") || "";
  if (first.startsWith("date_")) return "date";
  if (first.startsWith("priority_")) return "priority";
  return first === "tag_az" ? "tag" : null;
}

/**
 * @typedef {{
 *   key: string,
 *   label: string,
 *   day?: string,      // the one day it stands for ("" is no date), when there is one
 *   tasks: any[],
 * }} Section
 */

/**
 * The tasks under their headings, both in the list's own order.
 * @param {any[]} tasks  sorted
 * @param {"date" | "priority" | "tag"} kind
 * @param {{ today: Date, weekStartsOn: 0 | 1 | 6, priorities?: { id: string, name: string }[] }} context
 * @returns {Section[]}
 */
export function sectionsOf(tasks, kind, { today, weekStartsOn, priorities = [] }) {
  const names = new Map(priorities.map((p) => [p.id, p.name]));
  const days = { Today: toDateStr(today), Tomorrow: toDateStr(addDays(today, 1)), "No date": "" };
  /** @param {any} task @returns {Omit<Section, "tasks">} */
  const head = (task) => {
    if (kind === "date") {
      const label = headingFor(task, today, weekStartsOn);
      return { key: `date:${label}`, label, day: days[/** @type {keyof typeof days} */ (label)] };
    }
    if (kind === "priority") {
      const known = names.has(task.priority_id);
      return { key: `priority:${known ? task.priority_id : ""}`, label: (known && names.get(task.priority_id)) || "No priority" };
    }
    const tag = task.tags?.[0] || "";
    return { key: `tag:${tag}`, label: tag || "No tag" };
  };

  /** @type {Map<string, Section>} */
  const found = new Map();
  for (const task of tasks) {
    const { key, ...rest } = head(task);
    const section = found.get(key);
    if (section) section.tasks.push(task);
    else found.set(key, { key, ...rest, tasks: [task] });
  }
  const sections = [...found.values()];
  return kind === "date" && tasks.length < SHORT_LIST ? joinThin(sections) : sections;
}

/** A list with fewer tasks than this doesn't want a heading for each one. */
const SHORT_LIST = 12;
/** The headings that can join: the far days, which say little one by one. */
const FAR = new Set(["This week", "Next week", "Later"]);

/**
 * Far headings in a row with just one task each become one, "Later on".
 * @param {Section[]} sections
 */
function joinThin(sections) {
  const thin = (/** @type {Section} */ s) => FAR.has(s.label) && s.tasks.length === 1;
  /** @type {Section[][]} */
  const runs = [];
  for (const section of sections) {
    const run = runs[runs.length - 1];
    if (run && thin(section) && thin(run[0])) run.push(section);
    else runs.push([section]);
  }
  return runs.map((run) => (run.length === 1 ? run[0] : { key: "date:Later on", label: "Later on", tasks: run.flatMap((s) => s.tasks) }));
}

const FOLDED_KEY = "headingsFolded";

/** @returns {Set<string>} */
export function readFolded() {
  try {
    const kept = JSON.parse(localStorage.getItem(FOLDED_KEY) || "[]");
    return new Set(Array.isArray(kept) ? kept : []);
  } catch {
    return new Set();
  }
}

/** @param {Set<string>} folded */
export function writeFolded(folded) {
  try {
    localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded]));
  } catch { /* storage is off: they stay folded until the page closes */ }
}
