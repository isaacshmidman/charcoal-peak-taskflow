// @ts-nocheck
import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { useQuery } from "@tanstack/react-query";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { formatDeleteLabel, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { Button } from "@/components/ui/button";
import PageHeader, { PageSearch } from "@/components/PageHeader";
import { Plus } from "lucide-react";
import { RowPresence } from "@/components/ui/row-presence";
import TaskCard from "@/components/tasks/TaskCard";
import TaskForm from "@/components/tasks/TaskForm";
import SubtaskForm from "@/components/tasks/SubtaskForm";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import TasksViewSwitch from "@/components/tasks/TasksViewSwitch";
import ExpeditionDoor from "@/components/climb/expedition/ExpeditionDoor";
import { useTagFilter } from "@/hooks/useTagFilter";
import { hasTag, isOverdue } from "@/lib/task-views";
import { finishedThisWeek } from "@/lib/home-blocks";
import { useTodayStart } from "@/hooks/useTodayStart";
import TrailPicture, { TrailBand } from "@/components/sky/TrailPicture";
import EmptyScene from "@/components/sky/EmptyScene";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { compareTasks } from "@/lib/task-sort";
import { excludeExternalEvents, taskMatchesSearch } from "@/lib/task-filters";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import { TaskRowsPlaceholder } from "@/components/ui/placeholders";

/** One empty list, the same one every time, so nothing downstream sees "new tasks" on each draw. */
const NO_TASKS = [];

export default function Active() {
  const navigate = useNavigate();
  // Narrowed to one tag when the navigation's tag link brought us here.
  const tag = useTagFilter();
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [addSubtaskParent, setAddSubtaskParent] = useState(null);
  const [editingSubtask, setEditingSubtask] = useState(null);
  const [showSubtaskForm, setShowSubtaskForm] = useState(false);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  // Keyboard shortcuts (parsed centrally in useGlobalShortcuts).
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => {
    setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
  });
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
  const [recurringDeleteTask, setRecurringDeleteTask] = useState(null);
  const [sorts, setSorts] = useState(() => {
    try {
      const saved = localStorage.getItem("sorts_active");
      const parsed = saved ? JSON.parse(saved).filter(Boolean) : null;
      return parsed?.length ? parsed : ["date_asc", "priority_asc"];
    } catch {
      return ["date_asc", "priority_asc"];
    }
  });

  const handleSortsChange = (newSorts) => {
    setSorts(newSorts);
    localStorage.setItem("sorts_active", JSON.stringify(newSorts));
  };

  const { createTask, updateTask, deleteTask, completeRecurringTask, skipRecurringTask } = useOfflineMutation();
  const deleteWithUndo = useDeleteWithUndo(deleteTask, createTask);

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    // Calendar-imported events live only on /Calendar.
    select: excludeExternalEvents,
  });
  const tasks = tasksQuery.data || NO_TASKS;
  const isLoading = awaitingFirstAnswer(tasksQuery);

  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  // Command palette task-open handoff. In place when already here; via
  // sessionStorage when the palette navigated from another page (the key
  // is consumed once tasks are loaded, so a slow query still resolves).
  useShortcutEvent(SHORTCUT_EVENTS.editTask, ({ id } = {}) => {
    const task = tasks.find((t) => t.id === id);
    if (task) { setEditingTask(task); setShowForm(true); }
  });
  useEffect(() => {
    const id = sessionStorage.getItem("paletteOpenTask");
    if (!id || !tasks.length) return;
    sessionStorage.removeItem("paletteOpenTask");
    const task = tasks.find((t) => t.id === id);
    if (task) { setEditingTask(task); setShowForm(true); }
  }, [tasks]);

  // Upsert used by TaskForm's autosave: `existingId` is the id TaskForm
  // is tracking for a not-yet-in-editingTask new task. Editing-state resets
  // live in onOpenChange (this runs while the dialog is still open).
  const handleSubmit = async (data, subtaskTitles = [], existingId = null) => {
    const id = editingTask?.id ?? existingId;
    if (id) {
      await updateTask(id, data);
      const existingSubCount = (subtaskMap[id] || []).length;
      for (let i = 0; i < subtaskTitles.length; i++) {
        await createTask({ title: subtaskTitles[i], status: "todo", task_type: "one_time", parent_id: id, order: existingSubCount + i });
      }
      return { id };
    }
    const created = await createTask(data);
    for (let i = 0; i < subtaskTitles.length; i++) {
      await createTask({ title: subtaskTitles[i], status: "todo", task_type: "one_time", parent_id: created.id, order: i });
    }
    // Returned so TaskForm can flush queued attachments to the new task.
    return created;
  };

  const handleToggleDone = (task) => {
    const isDone = task.status === "done";
    if (!isDone && task.task_type === "recurring") {
      completeRecurringTask(task);
      return;
    }
    updateTask(task.id, { status: isDone ? "todo" : "done", completed_at: isDone ? "" : new Date().toISOString() });
  };

  const handleEdit = (task) => { setEditingTask(task); setAddSubtaskParent(null); setShowForm(true); };
  const handleDelete = (task) => {
    if (task.task_type === "recurring" && !task.parent_id) {
      setRecurringDeleteTask(task);
    } else {
      deleteWithUndo(task, { isSubtask: !!task.parent_id });
    }
  };
  const handleAddSubtask = (parent) => { setAddSubtaskParent(parent); setEditingSubtask(null); setShowSubtaskForm(true); };
  const handleUpdate = (task, changes) => updateTask(task.id, changes);
  const handleEditSubtask = (sub) => { setEditingSubtask(sub); setShowSubtaskForm(true); };
  const handleReorderSubtasks = (reordered) => {
    reordered.forEach((sub, i) => updateTask(sub.id, { order: i }));
  };

  const topLevelTasks = useMemo(() => tasks.filter(t => !t.parent_id), [tasks]);
  const subtaskMap = useMemo(() => {
    const map = {};
    tasks.filter(t => t.parent_id).forEach(t => {
      if (!map[t.parent_id]) map[t.parent_id] = [];
      map[t.parent_id].push(t);
    });
    Object.values(map).forEach(arr => arr.sort((a, b) => (a.order ?? 999) - (b.order ?? 999)));
    return map;
  }, [tasks]);

  const priorityOrderMap = useMemo(() => {
    const map = {};
    priorities.forEach(p => { map[p.id] = p.order; });
    return map;
  }, [priorities]);

  // User-controlled per-calendar visibility + ordering, configured in
  // Settings → Calendar order.
  const { hidden: hiddenCalendars, indexByKey: calendarIndexByKey } = useCalendarOrderState();

  // One comparator for every task list — see lib/task-sort.js.

  const compareFn = (a, b, sortValue) =>

    compareTasks(a, b, sortValue, { priorityOrderMap, calendarIndexByKey });

  const activeTasks = useMemo(() => {
    const filtered = topLevelTasks.filter(t => {
      if (t.status === "done") return false;
      // Drop tasks belonging to a calendar the user has hidden in
      // Settings → Calendar order.
      if (hiddenCalendars.has(calendarKeyForTask(t))) return false;
      if (tag && !hasTag(t, tag)) return false;
      return taskMatchesSearch(t, search);
    });
    return filtered.sort((a, b) => {
      for (const sortValue of sorts) {
        const result = compareFn(a, b, sortValue);
        if (result !== 0) return result;
      }
      return 0;
    });
  }, [topLevelTasks, sorts, priorityOrderMap, search, hiddenCalendars, calendarIndexByKey, tag]);
  // Drawn a couple of screens at a time; the rest as the page is scrolled.
  const list = useGrowingList(activeTasks);

  // The picture beside the list: the way up, and how much is behind you.
  const todayStart = useTodayStart();
  const doneThisWeek = useMemo(() => finishedThisWeek(tasks, todayStart, hiddenCalendars).length, [tasks, todayStart, hiddenCalendars]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        title={tag || "Tasks"}
        sub={isLoading ? NO_COUNT_YET : <>{activeTasks.length} task{activeTasks.length !== 1 ? "s" : ""}{tag ? " with this tag" : ""}</>}
        back={tag ? () => navigate("/Active") : undefined}
        backLabel="All tasks"
        band={isLoading || activeTasks.length ? <TrailBand /> : undefined}
        below={<div className="mt-3 flex flex-wrap items-center gap-2"><TasksViewSwitch className="flex-1 basis-full sm:flex-none sm:basis-auto" />{tag && <ExpeditionDoor tag={tag} />}</div>}
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="active" />
      </PageHeader>

      {/* Active tasks */}
      {isLoading ? (
        <TaskRowsPlaceholder />
      ) : activeTasks.length === 0 ? (
        search ? (
          <EmptyScene kind="clouds" title="Nothing by that name">Try another word, or clear the search.</EmptyScene>
        ) : tag ? (
          <EmptyScene title="Nothing open with this tag">You're at the top of this one.</EmptyScene>
        ) : topLevelTasks.length === 0 ? (
          <EmptyScene title="Clear skies">Add something when you're ready.</EmptyScene>
        ) : (
          <EmptyScene title="You're at the top">Everything's in flow. Enjoy the stillness.</EmptyScene>
        )
      ) : (
        <div className="ds-list max-lg:!mt-0 max-lg:!border-t-0">
          <RowPresence mode="popLayout">
            {list.shown.map((task, i) => (
              <TaskCard
                key={task.id}
                task={task}
                priorities={priorities}
                subtasks={subtaskMap[task.id] || []}
                onToggleDone={handleToggleDone}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onAddSubtask={handleAddSubtask}
                onUpdate={handleUpdate}
                onEditSubtask={handleEditSubtask}
                onReorderSubtasks={handleReorderSubtasks}
                hideMenu
                trail={i}
              />
            ))}
          </RowPresence>
          {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
        </div>
      )}

      <TrailPicture tasks={activeTasks} done={doneThisWeek} isLate={(task) => isOverdue(task, todayStart)} onOpen={handleEdit} />

      <TaskForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) setEditingTask(null); }}
        task={editingTask}
        existingSubtasks={editingTask ? (subtaskMap[editingTask.id] || []) : []}
        onSubmit={handleSubmit}
        onDelete={handleDelete}
        onToggleSubtask={handleToggleDone}
        onDeleteSubtask={(sub) => deleteWithUndo(sub, { isSubtask: true })}
        onEditSubtask={(sub) => { setShowForm(false); setEditingSubtask(sub); setShowSubtaskForm(true); }}
      />

      <SubtaskForm
        open={showSubtaskForm}
        onOpenChange={(o) => { setShowSubtaskForm(o); if (!o) { setEditingSubtask(null); setAddSubtaskParent(null); } }}
        task={editingSubtask}
        parentId={addSubtaskParent?.id}
        onSubmit={async (data, existingId = null) => {
          // Upsert for autosave (editing reset lives in onOpenChange).
          const id = editingSubtask?.id ?? existingId;
          if (id) {
            await updateTask(id, { ...(editingSubtask || {}), ...data });
            return { id };
          }
          if (addSubtaskParent) {
            return await createTask({ ...data, status: "todo", task_type: "one_time", parent_id: addSubtaskParent.id });
          }
        }}
        onDelete={(sub) => { deleteWithUndo(sub, { isSubtask: true }); setEditingSubtask(null); }}
      />

      <RecurringDeleteDialog
        open={!!recurringDeleteTask}
        onOpenChange={(o) => { if (!o) setRecurringDeleteTask(null); }}
        task={recurringDeleteTask}
        onDeleteThis={() => {
          const target = recurringDeleteTask;
          skipRecurringTask(target);
          showDeleteToast({
            label: formatDeleteLabel({ scenario: "recurring_instance", title: target?.title || "" }),
            hideUndo: true,
          });
          setRecurringDeleteTask(null);
        }}
        onDeleteAll={() => { deleteWithUndo(recurringDeleteTask, {}); setRecurringDeleteTask(null); }}
      />
    </div>
  );
}
