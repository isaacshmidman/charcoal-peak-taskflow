// @ts-nocheck
/**
 * @file Everything a row can do to a task, in one place for every page: tick,
 * untick, move or clear its date, skip a repeat, delete. Each says what it
 * did and offers an Undo that puts back exactly what was there.
 *
 *   const actions = useTaskActions();
 *   actions.toggleDone(task);
 *   actions.update(task, { due_date: "2027-01-04" });   // "" clears it
 *   actions.remove(task);        // asks first about a repeating task
 *   actions.many.done(tasks);    // and .date(tasks, day), .remove(tasks)
 *   {actions.dialogs}            // the repeating task's question
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { restoreDeletionSnapshot, truncateToastTitle, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { heldRow, holdRow, releaseRow } from "@/lib/held-rows";
import { sayDay } from "@/lib/quick-days";

const quoted = (task) => `“${truncateToastTitle(task.title || "Untitled")}”`;
const repeats = (task) => task.task_type === "recurring" && !!task.recurrence && task.recurrence !== "none" && !task.parent_id;
const counted = (n, word = "task") => `${n} ${word}${n === 1 ? "" : "s"}`;

/** An Undo can be asked for twice (the button, then z); it happens once. */
function once(run) {
  let done = null;
  return () => (done ||= Promise.resolve(run()));
}

/** @param {{ onRestored?: (oldId: string, newId: string) => void }} [options]  a deleted task came back, with a new id */
export function useTaskActions({ onRestored } = {}) {
  const queryClient = useQueryClient();
  const mutations = useOfflineMutation();
  const { createTask, updateTask, deleteTask, completeRecurringTask, skipRecurringTask } = mutations;
  const restore = async (data) => {
    const made = await createTask(data);
    if (data.restores_task_id && made?.id) onRestored?.(data.restores_task_id, made.id);
    return made;
  };
  const deleteWithUndo = useDeleteWithUndo(deleteTask, restore);
  const { permanentlyDelete } = useDeletedTasks();
  const [asking, setAsking] = useState(null);

  const all = () => queryClient.getQueryData(["tasks"]) || [];
  const now = (task) => all().find((t) => t.id === task.id) || task;
  const partsOf = (id) => all().filter((t) => t.parent_id === id);
  const openParts = (task) => partsOf(task.id).filter((part) => part.status !== "done");

  /** Tick without saying anything. Returns what to say and how to take it back. */
  const tick = (task) => {
    const before = { status: task.status || "todo", completed_at: task.completed_at || "" };
    if (task.task_type === "recurring") {
      const due = task.due_date || "";
      const parts = partsOf(task.id);
      const finishing = completeRecurringTask(task);
      return {
        finishing,
        undo: once(async () => {
          const { copy, unticked } = await finishing;
          releaseRow(task.id);
          await Promise.all([
            updateTask(task.id, { due_date: due, ...before }),
            ...unticked.map(({ id }) => {
              const was = parts.find((part) => part.id === id);
              return updateTask(id, { status: was.status, completed_at: was.completed_at || "" });
            }),
          ]);
          if (copy?.id) await deleteTask(copy.id, { skipDeletedRecord: true });
        }),
      };
    }
    const finishing = updateTask(task.id, { status: "done", completed_at: new Date().toISOString() });
    return { finishing, undo: once(() => { releaseRow(task.id); return updateTask(task.id, before); }) };
  };

  const complete = async (row) => {
    const task = now(row);
    const left = task.parent_id ? 0 : openParts(task).length;
    const { finishing, undo } = tick(task);
    // The row stays a beat with its box filled (lib/held-rows.js).
    if (!task.parent_id) holdRow(task, undo);
    const result = await finishing;

    let label = `Done: ${quoted(task)}`;
    if (task.task_type === "recurring") {
      label += result?.nextDate ? `. Next one is ${sayDay(result.nextDate)}` : ". That was the last one";
    }
    if (left) label += `. ${counted(left, "part")} still open`;

    // The last open part of a task that is still open: offer the whole task.
    let action = null;
    if (task.parent_id) {
      const parent = all().find((t) => t.id === task.parent_id);
      const others = partsOf(task.parent_id).filter((part) => part.id !== task.id);
      if (parent && parent.status !== "done" && others.every((part) => part.status === "done")) {
        action = { label: `Finish ${quoted(parent)} too`, run: () => complete(parent) };
      }
    }
    showDeleteToast({ label, onUndo: undo, action });
  };

  const untick = (row) => {
    const task = now(row);
    const before = { status: task.status, completed_at: task.completed_at || "" };
    updateTask(task.id, { status: "todo", completed_at: "" });
    showDeleteToast({ label: `Open again: ${quoted(task)}`, onUndo: once(() => updateTask(task.id, before)) });
  };

  const setDone = (task, done) => (done ? complete(task) : untick(task));

  const toggleDone = (task) => {
    // Pressed again while its row is still there: take the tick back.
    const held = heldRow(task.id);
    if (held) {
      held.undo();
      showDeleteToast({ label: `Open again: ${quoted(task)}` });
      return undefined;
    }
    return setDone(task, task.status !== "done");
  };

  /** Move a task to a day, or take its date away with "". */
  const moveDate = (row, day) => {
    const task = now(row);
    const was = task.due_date || "";
    const next = day || "";
    if (next === was) return;
    updateTask(task.id, { due_date: next });
    showDeleteToast({
      label: next
        ? `Moved ${quoted(task)} to ${sayDay(next)}${repeats(task) ? ", and it repeats from there" : ""}`
        : `${quoted(task)} has no date now. It's in Tasks`,
      onUndo: once(() => updateTask(task.id, { due_date: was })),
    });
  };

  /** What a row's `onUpdate` calls: a change of date says so; anything else is just saved. */
  const update = (task, changes) => {
    const keys = Object.keys(changes);
    if (keys.length === 1 && keys[0] === "due_date") return moveDate(task, changes.due_date);
    return updateTask(task.id, changes);
  };

  const skip = async (row) => {
    const task = now(row);
    const before = { due_date: task.due_date || "", status: task.status || "todo", completed_at: task.completed_at || "" };
    const result = await skipRecurringTask(task);
    if (result?.skipped) {
      showDeleteToast({
        label: `Skipped. ${quoted(task)} is next on ${sayDay(now(task).due_date)}`,
        onUndo: once(() => updateTask(task.id, before)),
      });
    } else {
      // It was the last one, so skipping took the task away.
      showDeleteToast({
        label: `Skipped the last ${quoted(task)}`,
        onUndo: once(() => restoreDeletionSnapshot(result, { createTask: restore, permanentlyDelete })),
      });
    }
  };

  const remove = (task) => {
    if (task.task_type === "recurring" && !task.parent_id) setAsking(task);
    else deleteWithUndo(task, { isSubtask: !!task.parent_id });
  };

  const addPart = (parent, title) => {
    const order = partsOf(parent.id).reduce((top, part) => Math.max(top, (part.order ?? -1) + 1), 0);
    return createTask({ title, status: "todo", task_type: "one_time", parent_id: parent.id, order });
  };

  const many = {
    async done(tasks) {
      const open = tasks.map(now).filter((task) => task.status !== "done");
      if (!open.length) return;
      const withParts = open.filter((task) => openParts(task).length).length;
      const undos = [];
      // One after another: a repeating task reads the list as it goes.
      for (const task of open) {
        const { finishing, undo } = tick(task);
        undos.push(undo);
        await finishing;
      }
      showDeleteToast({
        label: `${counted(open.length)} done${withParts ? `. ${withParts} had parts still open` : ""}`,
        onUndo: once(async () => { for (const undo of undos) await undo(); }),
      });
    },

    date(tasks, day) {
      const next = day || "";
      const moving = tasks.map(now).filter((task) => (task.due_date || "") !== next);
      if (!moving.length) return;
      const before = moving.map((task) => ({ id: task.id, due_date: task.due_date || "" }));
      before.forEach(({ id }) => updateTask(id, { due_date: next }));
      showDeleteToast({
        label: next
          ? `${counted(moving.length)} moved to ${sayDay(next)}${moving.some(repeats) ? ". Repeats carry on from there" : ""}`
          : `${counted(moving.length)} with no date now, in Tasks`,
        onUndo: once(() => Promise.all(before.map(({ id, due_date }) => updateTask(id, { due_date })))),
      });
    },

    remove(tasks) {
      if (!tasks.length) return undefined;
      const series = tasks.some(repeats) ? ", with every repeat" : "";
      return deleteWithUndo.many(tasks.map(now), { label: `${counted(tasks.length)} deleted${series}` });
    },
  };

  const dialogs = (
    <RecurringDeleteDialog
      open={!!asking}
      onOpenChange={(open) => { if (!open) setAsking(null); }}
      task={asking}
      onDeleteThis={() => { skip(asking); setAsking(null); }}
      onDeleteAll={() => { deleteWithUndo(asking, {}); setAsking(null); }}
    />
  );

  return {
    ...mutations,
    toggleDone, setDone, update, moveDate, skip, remove, addPart, many, dialogs,
    /** Delete without asking about repeats (a subtask, say). */
    deleteWithUndo,
  };
}
