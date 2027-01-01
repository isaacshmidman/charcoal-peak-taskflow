// @ts-nocheck
/**
 * @file Everything a row can do to a task, in one place for every page: tick,
 * untick, move or clear its date, skip a repeat, delete. Each says what it
 * did and offers an Undo that puts back exactly what was there, and lights
 * the row it put back (lib/light-row.js).
 *
 *   const actions = useTaskActions();
 *   actions.toggleDone(task);
 *   actions.update(task, { due_date: "2027-01-04" });   // "" clears it
 *   actions.remove(task);        // asks first about a repeating task
 *   actions.addPart(task, title);  // or several titles at once, with Undo
 *   actions.copy(task);          // and .makeOwn(part): a part into a task
 *   actions.copyText(task);      // its title, day and parts, to the clipboard
 *   actions.followUp(task);      // the same again, a week from today
 *   actions.many.done(tasks);    // and .date(tasks, day), .remove(tasks),
 *                                // .tag(tasks, name), .later(tasks) (an hour)
 *   actions.setTime(task, day, minutes);
 *   {actions.dialogs}            // the repeating task's question
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addDays } from "date-fns/addDays";
import { differenceInCalendarDays } from "date-fns/differenceInCalendarDays";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { buildTaskPayload, restoreDeletionSnapshot, truncateToastTitle, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { useKeepTags } from "@/hooks/useKeepTags";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { heldRow, holdRow, releaseRow } from "@/lib/held-rows";
import { sayDay } from "@/lib/quick-days";
import { sayTime } from "@/lib/clock";
import { minutesToTaskTime, parseTaskTime } from "@/lib/sort-helpers";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { feelDone } from "@/lib/done-feel";
import { openTask } from "@/lib/task-window";
import { lightRow } from "@/lib/light-row";
import { followUp } from "@/lib/follow-up";
import { tasksAsText } from "@/lib/tasks-as-text";

const quoted = (task) => `“${truncateToastTitle(task.title || "Untitled")}”`;
const repeats = (task) => task.task_type === "recurring" && !!task.recurrence && task.recurrence !== "none" && !task.parent_id;
const counted = (n, word = "task") => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Taken back, the row says where it is. The change is drawn at once, so this doesn't wait for the saving. */
const lit = (ids, undo) => () => {
  const undone = undo();
  lightRow(ids);
  return undone;
};

/** An Undo can be asked for twice (the button, then z); it happens once. */
function once(run) {
  let done = null;
  return () => (done ||= Promise.resolve(run()));
}

/** Undo and Redo taking turns (lib/undo-history.js): each Undo runs once a turn. */
function turns(undo, redo) {
  let done = null;
  return {
    onUndo: () => (done ||= Promise.resolve(undo())),
    onRedo: async () => { await done; done = null; await redo(); },
  };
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
  const keepTags = useKeepTags();
  const { permanentlyDelete } = useDeletedTasks();
  const [asking, setAsking] = useState(null);

  const all = () => queryClient.getQueryData(["tasks"]) || [];
  const now = (task) => all().find((t) => t.id === task.id) || task;
  const partsOf = (id) => all().filter((t) => t.parent_id === id);
  const openParts = (task) => partsOf(task.id).filter((part) => part.status !== "done");

  /** Open parts with days of their own go as far as their task does. */
  const partsWith = (task, day) => {
    if (!day || !task.due_date || task.parent_id) return [];
    const by = differenceInCalendarDays(fromDateStr(day), fromDateStr(task.due_date));
    return openParts(task)
      .filter((part) => part.due_date)
      .map((part) => ({ id: part.id, was: part.due_date, next: toDateStr(addDays(fromDateStr(part.due_date), by)) }));
  };
  const withThem = (parts) => (parts.length ? `, and ${counted(parts.length, "part")} with ${parts.length === 1 ? "it" : "them"}` : "");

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
    const ticked = tick(task);
    const { finishing } = ticked;
    // A repeating task has moved on by then, so only a plain one is done again.
    const back = task.task_type === "recurring"
      ? null
      : turns(() => { releaseRow(task.id); return updateTask(task.id, { status: task.status || "todo", completed_at: task.completed_at || "" }); },
        () => updateTask(task.id, { status: "done", completed_at: new Date().toISOString() }));
    const undo = back?.onUndo || ticked.undo;
    feelDone();
    // The row stays a beat with its box filled (lib/held-rows.js).
    if (!task.parent_id) holdRow(task, undo);
    const result = await finishing;

    let label = `Done: ${quoted(task)}`;
    if (task.task_type === "recurring") {
      // Short: the row is still there to say which one it was.
      const next = result?.nextDate ? sayDay(result.nextDate) : "";
      label = next ? `Done. Next ${/^to(day|morrow)$/.test(next) ? "" : "on "}${next}` : "Done. That was the last one";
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
    showDeleteToast({ label, onUndo: lit(task.id, undo), onRedo: back?.onRedo, undone: `${quoted(task)} is open again`, action });
  };

  const untick = (row) => {
    const task = now(row);
    const before = { status: task.status, completed_at: task.completed_at || "" };
    updateTask(task.id, { status: "todo", completed_at: "" });
    const back = turns(() => updateTask(task.id, before), () => updateTask(task.id, { status: "todo", completed_at: "" }));
    showDeleteToast({
      label: `Open again: ${quoted(task)}`,
      undone: `${quoted(task)} is done again`,
      onUndo: lit(task.id, back.onUndo),
      onRedo: back.onRedo,
    });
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
    const parts = partsWith(task, next);
    updateTask(task.id, { due_date: next });
    parts.forEach((part) => updateTask(part.id, { due_date: part.next }));
    let label = `${quoted(task)} has no date now. It's in Tasks`;
    if (next) {
      label = `Moved ${quoted(task)} to ${sayDay(next)}${withThem(parts)}`;
      if (repeats(task)) label += parts.length ? ". It repeats from there" : ", and it repeats from there";
    }
    const put = (date, part) => Promise.all([
      updateTask(task.id, { due_date: date }),
      ...parts.map((each) => updateTask(each.id, { due_date: each[part] })),
    ]);
    const back = turns(() => put(was, "was"), () => put(next, "next"));
    showDeleteToast({
      label,
      undone: was ? `${quoted(task)} is back to ${sayDay(was)}` : `${quoted(task)} has no date again`,
      onUndo: lit(task.id, back.onUndo),
      onRedo: back.onRedo,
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
        undone: before.due_date ? `${quoted(task)} is back to ${sayDay(before.due_date)}` : `${quoted(task)} is back as it was`,
        onUndo: lit(task.id, once(() => updateTask(task.id, before))),
      });
    } else {
      // It was the last one, so skipping took the task away.
      showDeleteToast({
        label: `Skipped the last ${quoted(task)}`,
        undone: `${quoted(task)} is back`,
        onUndo: once(async () => lightRow(await restoreDeletionSnapshot(result, { createTask: restore, permanentlyDelete }))),
      });
    }
  };

  const remove = (task) => {
    if (task.task_type === "recurring" && !task.parent_id) setAsking(task);
    else deleteWithUndo(task, { isSubtask: !!task.parent_id });
  };

  /**
   * One part, or a pasted list of them with one Undo.
   * @param {Record<string, any>} parent
   * @param {string | string[]} titles
   */
  const addPart = async (parent, titles) => {
    const list = [titles].flat();
    const order = partsOf(parent.id).reduce((top, part) => Math.max(top, (part.order ?? -1) + 1), 0);
    const add = (title, i) => createTask({ title, status: "todo", task_type: "one_time", parent_id: parent.id, order: order + i });
    if (list.length === 1) return add(list[0], 0);
    // One after another, so they are listed as they were written.
    const made = [];
    for (let i = 0; i < list.length; i++) made.push(await add(list[i], i));
    showDeleteToast({
      label: `Added ${counted(made.length, "subtask")}`,
      undone: `${counted(made.length, "subtask")} taken away again`,
      onUndo: once(() => Promise.all(made.map((part) => deleteTask(part.id, { skipDeletedRecord: true })))),
    });
    return made;
  };

  /** The same task again, open, with its parts. Its files stay where they are. */
  const copy = async (row) => {
    const task = now(row);
    const again = (from, extra) => {
      const { order: _order, ...fields } = buildTaskPayload(from, { status: "todo", completed_at: "", ...extra });
      return fields;
    };
    const parts = partsOf(task.id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    // A finished task done again starts today.
    const made = await createTask(again(task, task.status === "done" ? { due_date: toDateStr(new Date()) } : {}));
    for (let i = 0; i < parts.length; i++) {
      const part = await createTask({ ...again(parts[i], { parent_id: made.id }), order: i });
      parts[i] = part;
    }
    showDeleteToast({
      label: `Made a copy of ${quoted(task)}`,
      undone: "The copy is gone",
      onUndo: once(() => deleteTask(made.id, { skipDeletedRecord: true })),
      action: { label: "Open", run: () => openTask(made.id) },
    });
  };

  /** The title and day, and a line for each part, to paste somewhere else. */
  const copyText = async (row) => {
    const task = now(row);
    const parts = partsOf(task.id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const lines = [tasksAsText([task]), ...parts.map((part) => `- ${part.title}${part.status === "done" ? " (done)" : ""}`)];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showDeleteToast({ label: "Copied" });
    } catch {
      showDeleteToast({ label: "That couldn't be copied" });
    }
  };

  /** A part becomes a task of its own, with the day it had. */
  const makeOwn = (row) => {
    const part = now(row);
    if (!part.parent_id) return;
    releaseRow(part.id);
    updateTask(part.id, { parent_id: "" });
    showDeleteToast({
      label: `${quoted(part)} is its own task now${part.due_date ? "" : ". It's in Tasks"}`,
      undone: `${quoted(part)} is a subtask again`,
      onUndo: lit(part.parent_id, once(() => updateTask(part.id, { parent_id: part.parent_id }))),
    });
  };

  const many = {
    async done(tasks) {
      const open = tasks.map(now).filter((task) => task.status !== "done");
      if (!open.length) return;
      const withParts = open.filter((task) => openParts(task).length).length;
      const undos = [];
      // One after another: a repeating task reads the list as it goes.
      feelDone();
      for (const task of open) {
        const { finishing, undo } = tick(task);
        undos.push(undo);
        await finishing;
      }
      showDeleteToast({
        label: `${counted(open.length)} done${withParts ? `. ${withParts} had parts still open` : ""}`,
        undone: `${counted(open.length)} open again`,
        onUndo: once(async () => {
          lightRow(open.map((task) => task.id));
          for (const undo of undos) await undo();
        }),
      });
    },

    date(tasks, day) {
      const next = day || "";
      const moving = tasks.map(now).filter((task) => (task.due_date || "") !== next);
      if (!moving.length) return;
      const chosen = new Set(moving.map((task) => task.id));
      const parts = moving.flatMap((task) => partsWith(task, next)).filter((part) => !chosen.has(part.id));
      const before = [
        ...moving.map((task) => ({ id: task.id, due_date: task.due_date || "" })),
        ...parts.map((part) => ({ id: part.id, due_date: part.was })),
      ];
      const move = () => Promise.all([
        ...moving.map(({ id }) => updateTask(id, { due_date: next })),
        ...parts.map((part) => updateTask(part.id, { due_date: part.next })),
      ]);
      move();
      const back = turns(() => Promise.all(before.map(({ id, due_date }) => updateTask(id, { due_date }))), move);
      showDeleteToast({
        label: next
          ? `${counted(moving.length)} moved to ${sayDay(next)}${withThem(parts)}${moving.some(repeats) ? ". Repeats carry on from there" : ""}`
          : `${counted(moving.length)} with no date now, in Tasks`,
        undone: `${counted(moving.length)} back where ${moving.length === 1 ? "it was" : "they were"}`,
        onUndo: lit(moving.map((task) => task.id), back.onUndo),
        onRedo: back.onRedo,
      });
    },

    remove(tasks) {
      if (!tasks.length) return undefined;
      const repeating = tasks.filter(repeats).length;
      // A repeating task is one record: deleting it takes the series, and that is said.
      let series = "";
      if (repeating && tasks.length === 1) series = ". It repeats, so the whole series went";
      else if (repeating === 1) series = ". 1 repeats, so its whole series went";
      else if (repeating) series = `. ${repeating} repeat, so their whole series went`;
      return deleteWithUndo.many(tasks.map(now), { label: `${counted(tasks.length)} deleted${series}` });
    },

    /** Add one tag to each, leaving the tags they have. */
    tag(tasks, name) {
      const wearing = tasks.map(now).filter((task) => !(task.tags || []).includes(name));
      if (!wearing.length) {
        showDeleteToast({ label: `Already tagged “${truncateToastTitle(name)}”` });
        return;
      }
      const before = wearing.map((task) => ({ id: task.id, tags: task.tags || [] }));
      const forget = keepTags([name]);
      before.forEach(({ id, tags }) => updateTask(id, { tags: [...tags, name] }));
      showDeleteToast({
        label: `Tagged ${counted(wearing.length)} “${truncateToastTitle(name)}”`,
        undone: `“${truncateToastTitle(name)}” taken off again`,
        onUndo: lit(before.map(({ id }) => id), once(() => Promise.all([...before.map(({ id, tags }) => updateTask(id, { tags })), forget()]))),
      });
    },

    /** Push each task that has a time an hour on, its end with it. */
    later(tasks) {
      const timed = tasks.map(now).filter((task) => parseTaskTime(task.task_time) != null);
      // One that would pass midnight would land on the wrong day: it stays.
      const fits = (time) => { const at = parseTaskTime(time); return at == null || at + 60 < 24 * 60; };
      const moving = timed.filter((task) => fits(task.task_time) && fits(task.task_end_time));
      const stayed = timed.length - moving.length;
      const stays = stayed ? `${stayed} stayed, an hour on would pass midnight` : "";
      if (!moving.length) {
        if (stays) showDeleteToast({ label: stays });
        return;
      }
      const on = (time) => (parseTaskTime(time) == null ? time || "" : minutesToTaskTime(parseTaskTime(time) + 60));
      retime(
        moving.map((task) => ({ task, changes: { task_time: on(task.task_time), task_end_time: on(task.task_end_time) } })),
        `${counted(moving.length)} moved an hour later${stays ? `. ${stays}` : ""}`,
      );
    },
  };

  /** Write new times (and perhaps days), with one Undo for them all. */
  const retime = (moves, label) => {
    const before = moves.map(({ task, changes }) => ({
      id: task.id,
      was: Object.fromEntries(Object.keys(changes).map((key) => [key, task[key] || ""])),
    }));
    const move = () => Promise.all(moves.map(({ task, changes }) => updateTask(task.id, changes)));
    move();
    const back = turns(() => Promise.all(before.map(({ id, was }) => updateTask(id, was))), move);
    showDeleteToast({
      label,
      undone: `${moves.length === 1 ? quoted(moves[0].task) : counted(moves.length)} back where ${moves.length === 1 ? "it was" : "they were"}`,
      onUndo: lit(before.map(({ id }) => id), back.onUndo),
      onRedo: back.onRedo,
    });
  };

  /**
   * Give a task a time on a day, as a row dropped on the day's hours does. An
   * end time comes along, as long as before.
   * @param {Record<string, any>} row
   * @param {string} day  "yyyy-MM-dd"
   * @param {number} minutes  after midnight
   */
  const setTime = (row, day, minutes) => {
    const task = now(row);
    const start = parseTaskTime(task.task_time);
    const end = parseTaskTime(task.task_end_time);
    const time = minutesToTaskTime(minutes);
    if (task.due_date === day && start === minutes) return;
    const long = start != null && end != null && end > start ? end - start : 0;
    retime([{
      task,
      changes: { due_date: day, task_time: time, task_end_time: long ? minutesToTaskTime(Math.min(minutes + long, 24 * 60 - 1)) : "" },
    }], `${quoted(task)} is at ${sayTime(time)}${task.due_date === day ? "" : `, ${sayDay(day)}`}`);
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
    toggleDone, setDone, update, moveDate, setTime, skip, remove, addPart, copy, copyText, makeOwn, many, dialogs,
    followUp: (task) => followUp(now(task), mutations),
    /** Delete without asking about repeats (a subtask, say). */
    deleteWithUndo,
  };
}
