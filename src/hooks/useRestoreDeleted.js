// @ts-check
/**
 * @file Bringing one thing back out of Recently deleted, wherever it is asked
 * for: the page itself, and a link that led to something deleted.
 */
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { restoring } from "@/hooks/useDeleteWithUndo";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";

export function useRestoreDeleted() {
  const { permanentlyDelete } = useDeletedTasks();
  const { createTask } = useOfflineMutation();
  const notes = useOfflineEntityMutation("Note");
  const deletedNotes = useOfflineEntityMutation("DeletedNote");

  /** @param {any} record  from Recently deleted. Returns what it became. */
  const restoreNote = async (record) => {
    const created = await notes.create({
      title: record.title, content_json: record.content_json, content_text: record.content_text,
      schedule_json: record.schedule_json || "", pinned: !!record.pinned, tags: record.tags || [], priority_id: record.priority_id || "",
    });
    await deletedNotes.remove(record.id);
    return created;
  };

  /** @param {any} record  from Recently deleted. Returns the task it became. */
  const restoreTask = async (record) => {
    // The whole task. This list used to leave out the rich-text description,
    // the end time and the reminder, so a restored task came back as plain
    // text with no duration.
    const created = await createTask({
      title: record.title,
      description: record.description,
      description_json: record.description_json || "",
      priority_id: record.priority_id,
      status: record.was_completed ? "done" : "todo",
      task_type: record.task_type,
      recurrence: record.recurrence,
      recurrence_days: record.recurrence_days,
      recurrence_end_date: record.recurrence_end_date,
      due_date: record.due_date,
      task_time: record.task_time,
      task_end_time: record.task_end_time || "",
      reminder: record.reminder || "",
      tags: record.tags,
      completed_at: record.completed_at,
      // Its files are waiting on the server; naming the task brings them back on this one.
      ...restoring(record.task_id),
    });
    if (created?.id) {
      for (const sub of record.subtasks || []) {
        await createTask({
          title: sub.title,
          status: sub.status,
          due_date: sub.due_date,
          task_time: sub.task_time,
          completed_at: sub.completed_at,
          task_type: "one_time",
          parent_id: created.id,
          ...restoring(sub.id),
        });
      }
    }
    await permanentlyDelete(record.id);
    return created;
  };

  return { restoreTask, restoreNote };
}
