import { useQueryClient } from '@tanstack/react-query';
import { isOnline } from '@/lib/offlineCache';
import { TaskOffline } from '@/lib/offlineEntityRegistry';
import { apiClient } from '@/api/apiClient';
import { useDeletedTasks } from '@/hooks/useDeletedTasks';
import { reportSaveTrouble } from '@/lib/save-trouble';
import { openNewTask } from '@/lib/task-window';
import { isRecoverableConnectionError } from '@/lib/network';
import { format } from 'date-fns/format';
import { getNextRecurringDueDate } from '@/lib/recurrence';

const createOptimisticId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * @typedef {import("@/types/tasks").DeleteSnapshot} DeleteSnapshot
 * @typedef {import("@/types/tasks").TaskCreateInput} TaskCreateInput
 * @typedef {import("@/types/tasks").TaskRecord} TaskRecord
 */

/**
 * Returns offline-aware create/update/delete functions for Task.
 * - Online: calls the API normally, invalidates the cache.
 * - Offline: applies optimistically to the live query cache, queues for replay.
 */
/** New tasks the server refused: their words, with any parts that were to go under them. */
const refusedCreates = new Map();

export function useOfflineMutation() {
  const queryClient = useQueryClient();
  const { recordDeletion } = useDeletedTasks();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tasks'] });

  /**
   * @param {(current: TaskRecord[]) => TaskRecord[]} fn
   */
  const applyToCache = (fn) => {
    /** @type {TaskRecord[]} */
    const current = queryClient.getQueryData(['tasks']) || [];
    const updated = fn(current);
    queryClient.setQueryData(['tasks'], updated);
    return updated;
  };

  /**
   * @param {TaskCreateInput} data
   * @returns {Promise<TaskRecord>}
   */
  const createTask = async (data) => {
    const optimisticId = createOptimisticId('offline');
    const optimistic = { ...data, id: optimisticId, created_date: new Date().toISOString(), updated_date: new Date().toISOString() };

    // A part of a task that was refused has nothing to hang from: its words
    // wait with the task's, for Try again.
    const refusedParent = data.parent_id && refusedCreates.get(data.parent_id);
    if (refusedParent) {
      refusedParent.subtask_titles = [...(refusedParent.subtask_titles || []), data.title];
      return optimistic;
    }

    // Subtask rows live in an <AnimatePresence> keyed by id, so inserting
    // one under a temporary offline id and then swapping in the real id
    // RE-KEYS the row: React unmounts it and mounts a different one, and
    // AnimatePresence plays an exit and a second enter on what is really
    // one row. That is the double-take when a subtask is added or an undo
    // restores one. Online, skip the placeholder and insert once, already
    // carrying its real id — a round-trip is imperceptible next to a
    // second animation. Offline still needs the optimistic row, and the
    // placeholder is inserted late if the request turns out to fail.
    const deferInsert = !!data.parent_id && isOnline();
    if (!deferInsert) applyToCache((current) => [optimistic, ...current]);

    if (isOnline()) {
      try {
        // Named, so a retry after a lost answer can't make a second task.
        const result = await apiClient.entities.Task.create(data, { createKey: optimisticId });
        if (deferInsert) applyToCache((current) => [result, ...current]);
        else applyToCache((current) => current.map(t => t.id === optimisticId
          // A restored task can come back with its files; the paperclip shows at once.
          ? { ...t, id: result.id, ...(result.attachment_count ? { attachment_count: result.attachment_count } : {}) }
          : t));
        return result;
      } catch (error) {
        if (isRecoverableConnectionError(error)) {
          if (deferInsert) applyToCache((current) => [optimistic, ...current]);
          TaskOffline.queueMutation({ type: 'create', data: { ...data, _offlineId: optimisticId } });
          return optimistic;
        }

        if (!deferInsert) applyToCache((current) => current.filter(t => t.id !== optimisticId));
        // Its words are kept: Try again opens the form with all of them in it.
        const draft = { ...data };
        refusedCreates.set(optimisticId, draft);
        reportSaveTrouble({ title: data.title, retry: () => (data.parent_id ? createTask(data) : openNewTask(draft)), error });
        return optimistic;
      }
    } else {
      TaskOffline.queueMutation({ type: 'create', data: { ...data, _offlineId: optimisticId } });
      return optimistic;
    }
  };

  /**
   * @param {string} id
   * @param {Partial<TaskRecord>} data
   */
  const updateTask = async (id, data) => {
    const title = data.title || /** @type {TaskRecord[]} */ (queryClient.getQueryData(['tasks']) || []).find(t => t.id === id)?.title;
    applyToCache((current) =>
      current.map(t => t.id === id ? { ...t, ...data, updated_date: new Date().toISOString() } : t)
    );
    if (isOnline() && !String(id).startsWith('offline_')) {
      try {
        await apiClient.entities.Task.update(id, data);
      } catch (error) {
        if (isRecoverableConnectionError(error)) {
          TaskOffline.queueMutation({ type: 'update', id, data });
          return;
        }
        invalidate();
        reportSaveTrouble({ title, retry: () => updateTask(id, data), error });
      }
    } else if (String(id).startsWith('offline_')) {
      TaskOffline.updateQueuedCreate(id, data);
    } else {
      TaskOffline.queueMutation({ type: 'update', id, data });
    }
  };

  /**
   * @param {string} id
   * @param {{ skipDeletedRecord?: boolean }} [options]
   * @returns {Promise<DeleteSnapshot>}
   */
  const deleteTask = async (id, { skipDeletedRecord = false } = {}) => {
    const [deletion] = await deleteTasks([id], { skipDeletedRecord });
    return deletion || { task: undefined, subtasks: [], deletedRecordId: null };
  };

  /**
   * @param {string[]} ids
   * @param {{ skipDeletedRecord?: boolean }} [options]
   * @returns {Promise<DeleteSnapshot[]>}
   */
  const deleteTasks = async (ids, { skipDeletedRecord = false } = {}) => {
    const normalizedIds = [...new Set(ids.filter(Boolean).map(String))];
    if (normalizedIds.length === 0) return [];

    /** @type {TaskRecord[]} */
    const current = queryClient.getQueryData(['tasks']) || [];
    const targetIdSet = new Set(normalizedIds);
    const deletions = normalizedIds.map((id) => {
      const task = current.find((item) => String(item.id) === id);
      const subtasks = current.filter((item) => String(item.parent_id) === id);

      return {
        task,
        subtasks,
        deletedRecordId: null,
        subtaskIds: subtasks.filter((item) => !String(item.id).startsWith('offline_')).map((item) => String(item.id)),
        offlineSubtaskIds: subtasks.filter((item) => String(item.id).startsWith('offline_')).map((item) => String(item.id)),
      };
    });

    const removedIds = new Set([
      ...normalizedIds,
      ...deletions.flatMap((deletion) => deletion.subtasks.map((subtask) => String(subtask.id))),
    ]);

    // Snapshot the live priority list at delete time so Recently deleted keeps the card
    // color even if the priority is later renamed or deleted in Settings.
    const snapshotPriorities =
      /** @type {{ id: string, color?: string }[]} */ (queryClient.getQueryData(['priorities']) || []);

    const deletedRecordPromises = deletions.map(async (deletion) => {
      if (deletion.task?.id && !deletion.task.parent_id && !skipDeletedRecord) {
        deletion.deletedRecordId = await recordDeletion(
          /** @type {TaskRecord & { id: string }} */ (deletion.task),
          deletion.subtasks,
          snapshotPriorities
        );
      }
    });

    applyToCache((cache) =>
      cache.filter(
        (task) => !removedIds.has(String(task.id)) && !targetIdSet.has(String(task.parent_id))
      )
    );

    const onlineDeleteIds = new Set();
    const queuedDeleteIds = [];

    deletions.forEach((deletion, index) => {
      const taskId = normalizedIds[index];

      if (taskId.startsWith('offline_')) {
        TaskOffline.dequeueCreate(taskId);
        deletion.offlineSubtaskIds.forEach((subtaskId) => TaskOffline.dequeueCreate(subtaskId));
        return;
      }

      if (isOnline()) {
        onlineDeleteIds.add(taskId);
        deletion.subtaskIds.forEach((subtaskId) => onlineDeleteIds.add(subtaskId));
        return;
      }

      deletion.subtaskIds.forEach((subtaskId) => queuedDeleteIds.push(subtaskId));
      queuedDeleteIds.push(taskId);
    });

    if (onlineDeleteIds.size > 0) {
      let failure = null;
      await Promise.all(
        [...onlineDeleteIds].map((taskId) =>
          apiClient.entities.Task.delete(taskId).catch((error) => {
            if (isRecoverableConnectionError(error)) {
              TaskOffline.queueMutation({ type: 'delete', id: taskId });
              return;
            }
            failure = error;
          })
        )
      );
      if (failure) {
        invalidate();
        reportSaveTrouble({ title: deletions[0]?.task?.title, retry: () => deleteTasks(normalizedIds, { skipDeletedRecord: true }), error: failure });
      }
    } else {
      queuedDeleteIds.forEach((taskId) => TaskOffline.queueMutation({ type: 'delete', id: taskId }));
    }

    await Promise.all(deletedRecordPromises);

    return deletions.map(({ task, subtasks, deletedRecordId }) => ({ task, subtasks, deletedRecordId }));
  };

  /**
   * Complete a recurring task: create a one-time snapshot of the completed
   * instance as a live task, then advance the recurring task to the next date.
   *
   * Returns what it did, so it can be taken back exactly (useTaskActions):
   * the copy it made, the date it moved to (null when the series is over),
   * and the parts it unticked.
   *
   * @param {TaskRecord & { id: string }} task
   */
  const completeRecurringTask = async (task) => {
    const nextDate = getNextRecurringDueDate(task);
    const now = new Date().toISOString();

    /** @type {TaskRecord[]} */
    const current = queryClient.getQueryData(['tasks']) || [];
    const subtasks = current.filter(t => t.parent_id === task.id);

    // Create a one-time snapshot of this completed instance as a regular live task.
    // Since it's one_time, re-completing it later just toggles done/todo — no duplicates.
    const snapshot = await createTask({
      title: task.title,
      description: task.description || '',
      priority_id: task.priority_id || '',
      status: 'done',
      task_type: 'one_time',
      recurrence: 'none',
      recurrence_days: [],
      recurrence_end_date: '',
      due_date: task.due_date || '',
      task_time: task.task_time || '',
      task_end_time: task.task_end_time || '',
      reminder: task.reminder || '',
      description_json: task.description_json || '',
      tags: task.tags || [],
      completed_at: now,
    });

    // Copy subtasks to the snapshot in parallel (safe: synchronous cache
    // updates run before any await, so each sees the prior additions)
    if (snapshot?.id && subtasks.length > 0) {
      await Promise.all(subtasks.map((sub, i) =>
        createTask({
          title: sub.title,
          description: sub.description || '',
          description_json: sub.description_json || '',
          status: sub.status || 'todo',
          task_type: 'one_time',
          due_date: sub.due_date || '',
          task_time: sub.task_time || '',
          task_end_time: sub.task_end_time || '',
          completed_at: sub.completed_at || '',
          parent_id: snapshot.id,
          order: i,
        })
      ));
    }

    if (nextDate) {
      const nextDateStr = format(nextDate, 'yyyy-MM-dd');
      const unticked = subtasks.filter(sub => sub.id && sub.status === 'done');
      // Advance recurring task and reset done subtasks in parallel
      await Promise.all([
        updateTask(task.id, { due_date: nextDateStr, status: 'todo', completed_at: '' }),
        ...unticked.map(sub => updateTask(sub.id, { status: 'todo', completed_at: '' })),
      ]);
      return { copy: snapshot, nextDate: nextDateStr, unticked };
    }

    // No next date or past end date — just mark done normally
    await updateTask(task.id, { status: 'done', completed_at: now });
    return { copy: snapshot, nextDate: null, unticked: [] };
  };

  /**
   * @param {TaskRecord & { id: string }} task
   */
  const skipRecurringTask = async (task) => {
    const nextDate = getNextRecurringDueDate(task);

    if (nextDate) {
      await updateTask(task.id, {
        due_date: format(nextDate, 'yyyy-MM-dd'),
        status: 'todo',
        completed_at: '',
      });
      return { skipped: true };
    }

    return deleteTask(task.id);
  };

  return { createTask, updateTask, deleteTask, deleteTasks, completeRecurringTask, skipRecurringTask };
}
