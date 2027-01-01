// @ts-check
/**
 * @file Move several tasks on by some days, each from its own day, with one
 * Undo for them all (the choosing bar's "A day later" and "A week later").
 * Open subtasks with days of their own go as far as their task does. A task
 * with no date has no day to count from, so it stays, and that is said.
 */
import { addDays } from "date-fns/addDays";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { fromDateStr, toDateStr } from "@/lib/dates";

const counted = (/** @type {number} */ n) => `${n} task${n === 1 ? "" : "s"}`;

/**
 * @param {Record<string, any>[]} chosen  as they are now
 * @param {Record<string, any>[]} all     every task, for their subtasks
 * @param {number} days
 * @param {(id: string, changes: Record<string, any>) => any} updateTask
 */
export function pushDays(chosen, all, days, updateTask) {
  const dated = chosen.filter((task) => task.due_date);
  const stayed = chosen.length - dated.length;
  if (!dated.length) {
    showDeleteToast({ label: "No date to count from. Pick a day instead" });
    return;
  }
  const ids = new Set(dated.map((task) => task.id));
  const parts = all.filter((part) => ids.has(part.parent_id) && !ids.has(part.id) && part.status !== "done" && part.due_date);
  const moves = [...dated, ...parts].map((task) => ({
    id: task.id,
    was: task.due_date,
    next: toDateStr(addDays(fromDateStr(task.due_date), days)),
  }));
  const put = (/** @type {"was" | "next"} */ which) => Promise.all(moves.map((move) => updateTask(move.id, { due_date: move[which] })));
  put("next");

  const by = days === 7 ? "a week" : days === 1 ? "a day" : `${days} days`;
  // Undo and Redo take turns, so each runs once a turn.
  /** @type {Promise<unknown> | null} */
  let undone = null;
  showDeleteToast({
    label: `${counted(dated.length)} moved ${by} later${stayed ? `. ${stayed} with no date stayed` : ""}`,
    undone: `${counted(dated.length)} back where ${dated.length === 1 ? "it was" : "they were"}`,
    onUndo: () => (undone ||= put("was")),
    onRedo: async () => { await undone; undone = null; await put("next"); },
  });
}
