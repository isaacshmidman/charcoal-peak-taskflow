// @ts-check
/**
 * @file What a calendar move or resize changed, and how to say it — for
 * the "Moved … · Undo" toast. Pure, so the wording and the undo patch are
 * tested without a calendar.
 */
import { format } from "date-fns/format";
import { minutesToTaskTime, parseTaskTime } from "./sort-helpers.js";
import { addDaysTo, endsNextDay, taskEnd } from "../../backend/lib/task-times.js";

const MOVE_FIELDS = /** @type {const} */ (["due_date", "task_time", "task_end_time"]);

/**
 * The fields a move would actually change, with their values before and
 * after. Empty when nothing changes (e.g. dropped back where it was).
 *
 * @param {any} task
 * @param {Record<string, string>} patch
 * @returns {{ before: Record<string, string>, after: Record<string, string> }}
 */
export function moveChanges(task, patch) {
  /** @type {Record<string, string>} */
  const before = {};
  /** @type {Record<string, string>} */
  const after = {};
  for (const field of MOVE_FIELDS) {
    if (!(field in patch)) continue;
    const was = task?.[field] ?? "";
    const now = patch[field] ?? "";
    if (was !== now) {
      before[field] = was;
      after[field] = now;
    }
  }
  return { before, after };
}

const STEP = 15;
const DAY = 24 * 60;

/**
 * What a press of Alt and an arrow key asks of a task: so many days, or so
 * many minutes with its length kept. Empty when it can't go that way (no
 * time to move, or already at the edge of its day).
 *
 * @param {any} task
 * @param {{ days?: number, minutes?: number }} by
 * @returns {Record<string, string>}
 */
export function nudgePatch(task, { days = 0, minutes = 0 }) {
  if (days) return task?.due_date ? { due_date: addDaysTo(task.due_date, days) } : {};
  const start = parseTaskTime(task?.task_time);
  if (start == null || !minutes) return {};
  const next = Math.min(DAY - STEP, Math.max(0, start + minutes));
  if (next === start) return {};
  /** @type {Record<string, string>} */
  const patch = { task_time: minutesToTaskTime(next) };
  const end = parseTaskTime(task.task_end_time);
  if (end != null) {
    const overnight = endsNextDay(start, end);
    const length = taskEnd(start, end) - start;
    patch.task_end_time = minutesToTaskTime(overnight ? (next + length) % DAY : Math.min(DAY - 1, next + length));
  }
  return patch;
}

/**
 * Said when someone tries to move what a connected calendar won't let us change.
 * @param {any} task
 */
export const cantMoveMessage = (task) => `${task?.source_calendar_name || "This calendar"} can’t be changed from here`;

/** "2:00PM" → "2:00 PM". */
const friendlyTime = (time) => String(time).replace(/(AM|PM)$/i, " $1");

/** @param {string} dateStr */
const friendlyDate = (dateStr) => format(new Date(`${dateStr}T00:00:00`), "EEE, MMM d");

/**
 * The toast line for a move, e.g. Moved “Standup” to Thu, Sep 24 at 2:00 PM.
 *
 * @param {any} task
 * @param {Record<string, string>} after  the changed fields (moveChanges().after)
 */
export function describeMove(task, after) {
  const rawTitle = String(task?.title || "Task");
  const title = `“${rawTitle.length > 32 ? `${rawTitle.slice(0, 31)}…` : rawTitle}”`;
  const date = after.due_date ?? task?.due_date ?? "";
  const time = "task_time" in after ? after.task_time : task?.task_time || "";

  const repeats = task?.task_type === "recurring" && task?.recurrence && task.recurrence !== "none";

  // Only the end moved: a resize.
  if (Object.keys(after).length === 1 && "task_end_time" in after) {
    return `${title} now ends ${friendlyTime(after.task_end_time)}`;
  }
  const where = "task_time" in after && !after.task_time
    ? `all day ${friendlyDate(date)}`
    : time ? `${friendlyDate(date)} at ${friendlyTime(time)}` : friendlyDate(date);
  // A repeating task takes its later days with it, which is worth saying.
  return repeats && "due_date" in after
    ? `Moved ${title} to ${where}. It now repeats from that day`
    : `Moved ${title} to ${where}`;
}
