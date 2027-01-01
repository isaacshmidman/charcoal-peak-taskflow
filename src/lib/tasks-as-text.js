// @ts-check
/** @file A list of tasks as plain lines, to paste into a message. */
import { format } from "date-fns/format";
import { fromDateStr } from "@/lib/dates";

/** @param {{ title?: string, due_date?: string | null }[]} tasks */
export function tasksAsText(tasks) {
  return tasks
    .map((task) => `${task.title || "Untitled"}${task.due_date ? ` (${format(fromDateStr(task.due_date), "EEE, MMM d")})` : ""}`)
    .join("\n");
}
