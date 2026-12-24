// @ts-nocheck
/**
 * @file The mountain: where the app is, and the way around it. Every page
 * is a place on it, every tag a mountain, and the week goes round it, a
 * day to each side. `?at=` is the place you have just come from.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useClimb } from "@/components/climb/ClimbContext";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { toDateStr } from "@/lib/dates";
import { excludeExternalEvents } from "@/lib/task-filters";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import World from "@/components/world/World";
import "@/components/climb/climb.css";

const NONE = [];

export default function MountainPage() {
  const { tasks, todayStart } = useClimb();
  const dialogs = useTaskDialogs(tasks);
  const { data: everything = NONE } = useQuery({ queryKey: ["tasks"], queryFn: () => apiClient.entities.Task.list("-created_date", 5000) });
  const { data: notes = null } = useQuery({ queryKey: ["notes"], queryFn: () => apiClient.entities.Note.list("-updated_date", 500) });
  const { data: deletedTasks = null } = useQuery({ queryKey: ["deletedTasks"], queryFn: () => apiClient.entities.DeletedTask.list("-deleted_at", 500), select: excludeExternalEvents });
  const { data: deletedNotes = null } = useQuery({ queryKey: ["deletedNotes"], queryFn: () => apiClient.entities.DeletedNote.list("-deleted_at", 500) });
  const deleted = useMemo(() => (deletedTasks && deletedNotes ? [...deletedTasks.filter((t) => !t.parent_id), ...deletedNotes] : null), [deletedTasks, deletedNotes]);
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => dialogs.openNew({ due_date: toDateStr(todayStart) }));

  return (
    <>
      <World ui={dialogs} everything={everything} notes={notes} deleted={deleted} />
      {dialogs.dialogs}
    </>
  );
}
