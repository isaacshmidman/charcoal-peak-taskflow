import { parseTaskTime } from "@/lib/sort-helpers";
import { addDaysTo, endsNextDay, taskEnd } from "../../backend/lib/task-times.js";

const DAY = 24 * 60;

/**
 * Whether a task runs into the day after its own.
 * @param {import("@/types/tasks").TaskRecord} task
 */
export function runsOvernight(task) {
  const start = parseTaskTime(task.task_time);
  const end = parseTaskTime(task.task_end_time);
  // An end at midnight finishes its own day.
  return start != null && Boolean(end) && endsNextDay(start, end);
}

/**
 * The tasks with a time that show on a day: its own, and those of the
 * night before that are still going on when it begins.
 * @param {import("@/types/tasks").TaskRecord[]} tasks
 * @param {string} dateStr  YYYY-MM-DD
 * @returns {{ timed: import("@/types/tasks").TaskRecord[], fromNightBefore: import("@/types/tasks").TaskRecord[] }}
 */
export function timedOnDay(tasks, dateStr) {
  const before = addDaysTo(dateStr, -1);
  const top = tasks.filter((t) => !t.parent_id && parseTaskTime(t.task_time) != null);
  return {
    timed: top.filter((t) => t.due_date === dateStr),
    fromNightBefore: top.filter((t) => t.due_date === before && runsOvernight(t)),
  };
}

/** @typedef {import("@/types/tasks").TaskRecord} TaskRecord */
/**
 * @typedef {{
 *   task: TaskRecord,
 *   startMin: number,
 *   endMin: number,
 *   col: number,
 *   cols: number,
 *   colSpan: number,
 *   goesOn?: boolean,
 *   began?: boolean,
 * }} LaidOutTask
 *   goesOn: it carries on into the next day. began: it began the day before,
 *   and this is the rest of it.
 */
/**
 * @typedef {{
 *   task: TaskRecord,
 *   startMin: number,
 *   endMin: number,
 *   goesOn?: boolean,
 *   began?: boolean,
 * }} TimedTask
 */

/**
 * Given timed tasks for a single day, assign each event:
 *   - `col`     — its column index within its cluster (0..cols-1)
 *   - `cols`    — total columns in the cluster (the visual "tracks")
 *   - `colSpan` — how many columns this event spans, expanded right
 *                 into any adjacent free columns. Lets sparse parts of
 *                 a cluster look wide instead of being squeezed by an
 *                 unrelated dense overlap elsewhere in the cluster.
 *
 * Algorithm (matches Google Calendar / FullCalendar / Mozilla's reference
 * weekly view):
 *   1. Sort events by start asc, then end desc (longer event wins ties so
 *      it gets placed in the leftmost column).
 *   2. Group transitively-overlapping events into clusters.
 *   3. Within each cluster, place events column-by-column greedily —
 *      each event lands in the leftmost column whose previous event has
 *      already ended.
 *   4. After all events are placed, walk each event RIGHTWARD from its
 *      assigned col and expand `colSpan` while no other event in the next
 *      column overlaps in time. This is the "expand to fill empty
 *      adjacent columns" pass that prevents an event in a sparse part of
 *      a cluster from looking unjustly narrow when only one segment of
 *      the cluster is dense.
 *
 * Step 4 is the difference from the previous implementation. Without it,
 * a cluster like [A(9–10), B(9–10), C(10:30–11:30)] gives all three
 * `cols=2`, so C renders at 50% width even though nothing sits next to
 * it at 10:30. With step 4, C expands `colSpan` to 2 and renders full
 * width. Render code multiplies `colSpan / cols` instead of `1 / cols`.
 *
 * @param {TaskRecord[]} tasks
 * @param {TaskRecord[]} [fromNightBefore]  tasks of the day before that run into this one
 * @returns {LaidOutTask[]}
 */
export function layoutTimedTasks(tasks, fromNightBefore = []) {
  const events = /** @type {TimedTask[]} */ (fromNightBefore
    .map((t) => ({ task: t, startMin: 0, endMin: parseTaskTime(t.task_end_time) ?? 0, began: true }))
    .concat(/** @type {any[]} */ (tasks
    .map((t) => {
      const startMin = parseTaskTime(t.task_time);
      if (startMin == null) return null;
      // Drawn to the bottom of its day; the rest is on the next one.
      const endMin = Math.min(DAY, taskEnd(startMin, parseTaskTime(t.task_end_time)));
      return { task: t, startMin, endMin, ...(runsOvernight(t) ? { goesOn: true } : {}) };
    })))
    .filter(Boolean))
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // 2. Cluster overlapping events.
  const clusters = /** @type {TimedTask[][]} */ ([]);
  let cur = /** @type {TimedTask[]} */ ([]);
  let curEnd = -1;
  for (const e of events) {
    if (cur.length && e.startMin < curEnd) {
      cur.push(e);
      curEnd = Math.max(curEnd, e.endMin);
    } else {
      if (cur.length) clusters.push(cur);
      cur = [e];
      curEnd = e.endMin;
    }
  }
  if (cur.length) clusters.push(cur);

  const out = /** @type {LaidOutTask[]} */ ([]);
  for (const cluster of clusters) {
    // 3. Greedy per-cluster column assignment.
    const cols = /** @type {number[]} */ ([]); // last endMin per column
    const assigned = /** @type {Array<TimedTask & { col: number, colSpan?: number }>} */ ([]);
    for (const e of cluster) {
      let placed = false;
      for (let i = 0; i < cols.length; i++) {
        if (cols[i] <= e.startMin) {
          cols[i] = e.endMin;
          assigned.push({ ...e, col: i });
          placed = true;
          break;
        }
      }
      if (!placed) {
        assigned.push({ ...e, col: cols.length });
        cols.push(e.endMin);
      }
    }
    const colCount = cols.length;

    // 4. Expand each event rightward into empty adjacent columns.
    //    O(n²) per cluster but clusters are small (rarely > ~10 events).
    for (const e of assigned) {
      let span = 1;
      for (let nextCol = e.col + 1; nextCol < colCount; nextCol++) {
        const blocked = assigned.some(
          (other) =>
            other !== e &&
            other.col === nextCol &&
            other.startMin < e.endMin &&
            other.endMin > e.startMin
        );
        if (blocked) break;
        span += 1;
      }
      e.colSpan = span;
    }

    for (const a of assigned) out.push(/** @type {LaidOutTask} */ ({ ...a, colSpan: a.colSpan ?? 1, cols: colCount }));
  }
  return out;
}

/**
 * The empty stretch at a moment, when it lies between two things: from where
 * the last one ended to where the next begins. Null on top of something, and
 * before the first or after the last.
 *
 * @param {Array<{ startMin: number, endMin: number }>} laidOut
 * @param {number} minutes
 * @returns {{ start: number, end: number } | null}
 */
export function gapAt(laidOut, minutes) {
  let start = -1;
  let end = DAY + 1;
  for (const { startMin, endMin } of laidOut) {
    if (startMin <= minutes && endMin > minutes) return null;
    if (endMin <= minutes) start = Math.max(start, endMin);
    else end = Math.min(end, startMin);
  }
  return start < 0 || end > DAY ? null : { start, end };
}

/**
 * How long a stretch is, in words: "45 min", "2 hr", "1 hr 30 min".
 * @param {number} minutes
 */
export function sayLength(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} hr`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
}
