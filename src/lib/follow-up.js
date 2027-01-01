// @ts-check
/**
 * @file "Follow up in a week": a new task with the same name, tags, details
 * and priority, a week from today. Used by a row's menu and by the form of a
 * finished task.
 */
import { addDays } from "date-fns/addDays";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { truncateToastTitle } from "@/hooks/useDeleteWithUndo";
import { toDateStr } from "@/lib/dates";
import { lightRow } from "@/lib/light-row";
import { sayDay } from "@/lib/quick-days";
import { openTask } from "@/lib/task-window";

/**
 * @param {Record<string, any>} task
 * @param {{ createTask: (data: any) => Promise<any>, deleteTask: (id: string, options?: any) => Promise<any> }} saving
 */
export async function followUp(task, { createTask, deleteTask }) {
  const day = toDateStr(addDays(new Date(), 7));
  const made = await createTask({
    title: task.title || "",
    description: task.description || "",
    description_json: task.description_json || "",
    priority_id: task.priority_id || "",
    tags: task.tags || [],
    status: "todo",
    task_type: "one_time",
    due_date: day,
  });
  let undone = /** @type {Promise<any> | null} */ (null);
  showDeleteToast({
    label: `Follow-up “${truncateToastTitle(task.title || "Untitled")}” set for ${sayDay(day)}`,
    undone: "The follow-up is gone",
    onUndo: () => (undone ||= deleteTask(made.id, { skipDeletedRecord: true })),
    action: { label: "Open", run: () => openTask(made.id) },
  });
  lightRow(made.id, { scroll: false });
  return made;
}
