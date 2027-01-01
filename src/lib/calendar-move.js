// @ts-check
/**
 * @file What a calendar move or resize changed, and how to say it — for
 * the "Moved … · Undo" toast. Pure, so the wording and the undo patch are
 * tested without a calendar.
 */
import { format } from "date-fns/format";
import { sayTime } from "./clock.js";
import { providerLabel } from "./integrationNotices.js";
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
 * Said when someone tries to move what a connected calendar won't let us
 * change: where it lives, which is where it can be moved. No curly quotes
 * round the calendar's name: the message would cut it short.
 * @param {any} task
 */
export function cantMoveMessage(task) {
  const service = task?.source_provider ? providerLabel(task.source_provider) : "";
  const calendar = task?.source_calendar_name;
  if (!service) return `${calendar || "This calendar"} can’t be changed from here`;
  return `Move it in ${service}${calendar ? ` (${calendar})` : ""}`;
}

/**
 * The way to the calendar an event lives in. Google opens on the event's own
 * day; iCloud has no such address, so its calendar. Null for any other.
 * @param {any} task
 * @returns {{ label: string, url: string } | null}
 */
export function openThere(task) {
  const label = "Open it there";
  if (task?.source_provider === "apple") return { label, url: "https://www.icloud.com/calendar/" };
  if (task?.source_provider !== "google") return null;
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(task.due_date || "");
  const path = day ? `/r/day/${day[1]}/${Number(day[2])}/${Number(day[3])}` : "";
  return { label, url: `https://calendar.google.com/calendar${path}` };
}

/** What a copy leaves behind: who it was, what came of it, and where it came from. */
const NOT_COPIED = ["id", "created_date", "updated_date", "created_by", "created_by_id", "attachment_count", "order", "is_sample",
  "completed_at", "also_in", "source_provider", "source_kind", "source_calendar_id", "source_calendar_name", "source_color_hex",
  "source_writable", "source_recurrence_rule"];

/**
 * A new open task like this one, where `patch` puts it. One copy of a
 * repeating task is just that day: it doesn't repeat.
 *
 * @param {any} task
 * @param {Record<string, string>} patch
 * @returns {Record<string, any>}
 */
export function copyFields(task, patch) {
  const kept = Object.fromEntries(Object.entries(task).filter(([key]) => !NOT_COPIED.includes(key)));
  const once = task.task_type === "recurring" ? { task_type: "one_time", recurrence: "none", recurrence_days: [], recurrence_end_date: "" } : {};
  return { ...kept, ...once, ...patch, status: "todo", completed_at: "" };
}

/** @param {string} dateStr */
export const friendlyDate = (dateStr) => format(new Date(`${dateStr}T00:00:00`), "EEE, MMM d");

/**
 * A short, quoted title for a message.
 * @param {any} task
 */
export function quoted(task) {
  const raw = String(task?.title || "Task");
  return `“${raw.length > 32 ? `${raw.slice(0, 31)}…` : raw}”`;
}

/**
 * The toast line for a move, e.g. Moved “Standup” to Thu, Sep 24 at 2:00 PM.
 *
 * @param {any} task
 * @param {Record<string, string>} after  the changed fields (moveChanges().after)
 */
export function describeMove(task, after) {
  const title = quoted(task);
  const date = after.due_date ?? task?.due_date ?? "";
  const time = "task_time" in after ? after.task_time : task?.task_time || "";

  const repeats = task?.task_type === "recurring" && task?.recurrence && task.recurrence !== "none";

  // Only the end moved: a resize.
  if (Object.keys(after).length === 1 && "task_end_time" in after) {
    return `${title} now ends ${sayTime(after.task_end_time)}`;
  }
  const where = "task_time" in after && !after.task_time
    ? `all day ${friendlyDate(date)}`
    : time ? `${friendlyDate(date)} at ${sayTime(time)}` : friendlyDate(date);
  // A repeating task takes its later days with it, which is worth saying.
  return repeats && "due_date" in after
    ? `Moved ${title} to ${where}. It now repeats from that day`
    : `Moved ${title} to ${where}`;
}
