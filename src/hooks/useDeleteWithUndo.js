import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { lightRow } from "@/lib/light-row";

/**
 * Truncate a title for inclusion in toast copy (max 50 chars).
 * @param {string} title
 */
export function truncateToastTitle(title) {
  const t = title || "";
  return t.length > 50 ? `${t.slice(0, 49)}…` : t;
}

/**
 * Build a toast label for a delete/restore scenario.
 * @param {{ scenario: string, title?: string, count?: number }} opts
 */
export function formatDeleteLabel({ scenario, title = "", count = 0 }) {
  const t = truncateToastTitle(title);
  switch (scenario) {
    case "task_single": return `“${t}” deleted`;
    case "task_bulk": return `${count} tasks deleted`;
    case "subtask_single": return `“${t}” deleted`;
    case "recurring_instance": return `“${t}” deleted, this time only`;
    case "recurring_series": return `“${t}” and its repeats deleted`;
    case "restore_single": return `“${t}” restored`;
    case "restore_bulk": return `${count} tasks restored`;
    case "permanent_single": return `“${t}” deleted for good`;
    case "permanent_bulk": return `${count} tasks deleted for good`;
    default: return t ? `“${t}” deleted` : "Deleted";
  }
}

/**
 * @typedef {import("@/types/tasks").DeleteSnapshot} DeleteSnapshot
 * @typedef {import("@/types/tasks").TaskCreateInput} TaskCreateInput
 * @typedef {import("@/types/tasks").TaskRecord} TaskRecord
 */

/**
 * @param {TaskRecord} task
 * @param {Partial<TaskCreateInput>} [overrides]
 * @returns {TaskCreateInput}
 */
export function buildTaskPayload(task, overrides = {}) {
  /** @type {TaskCreateInput} */
  const payload = {
    title: task.title || "",
    description: task.description || "",
    description_json: task.description_json || "",
    priority_id: task.priority_id || "",
    status: task.status || "todo",
    task_type: task.task_type || "one_time",
    recurrence: task.recurrence || "none",
    recurrence_days: task.recurrence_days || [],
    recurrence_end_date: task.recurrence_end_date || "",
    due_date: task.due_date || "",
    task_time: task.task_time || "",
    // Both were missing, so an undone or restored task came back without
    // its end time (and would have lost its reminder).
    task_end_time: task.task_end_time || "",
    reminder: task.reminder || "",
    tags: task.tags || [],
    completed_at: task.completed_at || "",
    ...overrides,
  };

  if (payload.parent_id === undefined && task.parent_id) {
    payload.parent_id = task.parent_id;
  }

  if (task.order != null && payload.order === undefined) {
    payload.order = task.order;
  }

  return payload;
}

/**
 * What a restore adds to the task it creates, naming the deleted task it
 * brings back, so the server moves that task's files onto the new one
 * (backend/store.js createEntityRecord). Nothing for a task that only ever
 * existed offline: the server never held files for it.
 *
 * @param {string | null | undefined} deletedTaskId
 * @returns {{ restores_task_id?: string }}
 */
export function restoring(deletedTaskId) {
  return deletedTaskId && !String(deletedTaskId).startsWith("offline_") ? { restores_task_id: String(deletedTaskId) } : {};
}

/**
 * @param {DeleteSnapshot} deletion
 * @param {{
 *   createTask: (data: TaskCreateInput) => Promise<TaskRecord | undefined>,
 *   permanentlyDelete?: (id: string) => Promise<unknown>,
 * }} options
 * @returns {Promise<string | undefined>}  the restored task's new id
 */
export async function restoreDeletionSnapshot({ task, subtasks = [], deletedRecordId }, { createTask, permanentlyDelete }) {
  if (!task || !createTask) return undefined;

  if (task.parent_id) {
    return (await createTask(buildTaskPayload(task, restoring(task.id))))?.id;
  }

  const restoredTask = await createTask(buildTaskPayload(task, restoring(task.id)));
  const restoredParentId = restoredTask?.id;

  if (restoredParentId) {
    for (const subtask of [...subtasks].sort((a, b) => (a.order ?? 999) - (b.order ?? 999))) {
      await createTask(buildTaskPayload(subtask, { parent_id: restoredParentId, ...restoring(subtask.id) }));
    }
  }

  if (deletedRecordId && permanentlyDelete) {
    await permanentlyDelete(deletedRecordId);
  }
  return restoredParentId;
}

/**
 * @param {DeleteSnapshot[]} deletions
 * @param {{
 *   createTask: (data: TaskCreateInput) => Promise<TaskRecord | undefined>,
 *   permanentlyDelete?: (id: string) => Promise<unknown>,
 * }} options
 */
export async function restoreDeletionSnapshots(deletions, { createTask, permanentlyDelete }) {
  const ids = [];
  for (const deletion of deletions) {
    ids.push(await restoreDeletionSnapshot(deletion, { createTask, permanentlyDelete }));
  }
  return ids;
}

/**
 * Returns a deleteWithUndo(task, { isSubtask }) function.
 * - Shows a toast with the task/subtask name and an Undo button
 * - Undo re-creates the deleted record(s), so the restore survives refetches
 *
 * @param {(id: string, options?: Record<string, unknown>) => Promise<DeleteSnapshot>} deleteTask
 * @param {(data: TaskCreateInput) => Promise<TaskRecord | undefined>} createTask
 */
export function useDeleteWithUndo(deleteTask, createTask) {
  const { permanentlyDelete } = useDeletedTasks();

  /**
   * @param {TaskRecord & { id: string }} task
   * @param {{ isSubtask?: boolean, scenario?: string } & Record<string, unknown>} [options]
   */
  const deleteWithUndo = async (task, { isSubtask = false, scenario, ...deleteOptions } = {}) => {
    const deletion = await deleteTask(task.id, deleteOptions);
    const effectiveScenario = scenario
      || (isSubtask ? "subtask_single"
        : task.task_type === "recurring" ? "recurring_series"
        : "task_single");
    const label = formatDeleteLabel({ scenario: effectiveScenario, title: task.title || "Untitled task" });

    showDeleteToast({
      label,
      undone: `“${truncateToastTitle(task.title || "Untitled task")}” is back`,
      onUndo: async () => {
        const [id] = await restoreDeletionSnapshots([deletion], { createTask, permanentlyDelete });
        // A part is shown where it is; folded away, its task is.
        lightRow(id);
        if (task.parent_id) lightRow(task.parent_id, { scroll: false });
      },
    });

    return deletion;
  };

  /**
   * @param {(TaskRecord & { id: string })[]} tasks
   * @param {{ label?: string }} [options]
   */
  deleteWithUndo.many = async (tasks, { label } = {}) => {
    /** @type {DeleteSnapshot[]} */
    const deletions = [];

    for (const task of tasks) {
      deletions.push(await deleteTask(task.id));
    }

    const defaultLabel = formatDeleteLabel({ scenario: "task_bulk", count: tasks.length });
    showDeleteToast({
      label: label || defaultLabel,
      undone: tasks.length === 1 ? `“${truncateToastTitle(tasks[0].title || "Untitled task")}” is back` : `${tasks.length} tasks are back`,
      onUndo: async () => lightRow(await restoreDeletionSnapshots(deletions, { createTask, permanentlyDelete })),
    });

    return deletions;
  };

  return deleteWithUndo;
}
