// @ts-nocheck
import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { useQuery } from "@tanstack/react-query";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useTaskActions } from "@/hooks/useTaskActions";
import { useChoosing } from "@/hooks/useChoosing";
import ChooseBar from "@/components/tasks/ChooseBar";
import { useHeld } from "@/lib/held-rows";
import { Button } from "@/components/ui/button";
import { usePageSearch } from "@/hooks/usePageSearch";
import { searchTasks } from "@/lib/search-tasks";
import { SearchEverything, SearchWords } from "@/components/search/Found";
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
import { compareTasks } from "@/lib/task-sort";
import { excludeExternalEvents } from "@/lib/task-filters";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { RenameTag, CopyAsText } from "@/components/tasks/TagPageExtras";
import { headingFor } from "@/lib/task-headings";
import { useWeekStart } from "@/lib/device-prefs";
import { settingsPath } from "@/lib/settings-sections";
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
  const [search, setSearch] = usePageSearch();
  const [showSearch, setShowSearch] = useState(false);

  // Keyboard shortcuts (parsed centrally in useGlobalShortcuts).
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => {
    setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
  });
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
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

  const actions = useTaskActions();
  const { createTask, updateTask, deleteWithUndo } = actions;

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    // Calendar-imported events live only on /Calendar.
    select: excludeExternalEvents,
  });
  // A just-ticked row is still drawn as it was, for a beat.
  const tasks = useHeld(tasksQuery.data || NO_TASKS);
  const isLoading = awaitingFirstAnswer(tasksQuery);

  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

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

  const handleEdit = (task) => { setEditingTask(task); setAddSubtaskParent(null); setShowForm(true); };
  const handleAddSubtask = (parent) => { setAddSubtaskParent(parent); setEditingSubtask(null); setShowSubtaskForm(true); };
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

  /** Everything open here, before any search. */
  const open = useMemo(
    () => topLevelTasks.filter(t => {
      if (t.status === "done") return false;
      // Drop tasks belonging to a calendar the user has hidden in
      // Settings → Calendar order.
      if (hiddenCalendars.has(calendarKeyForTask(t))) return false;
      return !tag || hasTag(t, tag);
    }),
    [topLevelTasks, hiddenCalendars, tag],
  );
  const activeTasks = useMemo(() => {
    const found = new Set(searchTasks(tasks, search));
    return open.filter((t) => found.has(t)).sort((a, b) => {
      for (const sortValue of sorts) {
        const result = compareFn(a, b, sortValue);
        if (result !== 0) return result;
      }
      return 0;
    });
  }, [open, tasks, sorts, priorityOrderMap, search, calendarIndexByKey]);
  // Drawn a couple of screens at a time; the rest as the page is scrolled.
  const list = useGrowingList(activeTasks);
  const picked = useChoosing(activeTasks);

  // Sorted by date, the list says where each stretch of it is.
  const weekStart = useWeekStart();
  const byDate = sorts[0] === "date_asc" || sorts[0] === "date_desc";
  // Everything open that a hidden calendar keeps off this page.
  const hiddenCount = useMemo(
    () => topLevelTasks.filter((t) => t.status !== "done" && hiddenCalendars.has(calendarKeyForTask(t)) && (!tag || hasTag(t, tag))).length,
    [topLevelTasks, hiddenCalendars, tag],
  );

  // The picture beside the list: the way up, and how much is behind you.
  const todayStart = useTodayStart();
  const doneThisWeek = useMemo(() => finishedThisWeek(tasks, todayStart, hiddenCalendars).length, [tasks, todayStart, hiddenCalendars]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        title={tag || "Tasks"}
        sub={isLoading ? NO_COUNT_YET
          : search.trim() ? `${activeTasks.length} of ${open.length} task${open.length !== 1 ? "s" : ""}`
          : <>{activeTasks.length} task{activeTasks.length !== 1 ? "s" : ""}{tag ? " with this tag" : ""}</>}
        back={tag ? () => navigate("/Active") : undefined}
        backLabel="All tasks"
        titleAfter={tag ? <RenameTag tag={tag} /> : undefined}
        band={isLoading || activeTasks.length ? <TrailBand /> : undefined}
        below={<div className="mt-3 flex flex-wrap items-center gap-2"><TasksViewSwitch className="flex-1 basis-full sm:flex-none sm:basis-auto" />{tag && <ExpeditionDoor tag={tag} />}{tag && <CopyAsText tasks={activeTasks} />}</div>}
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} placeholder="Search tasks" />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="active" />
      </PageHeader>

      {/* Active tasks */}
      {isLoading ? (
        <TaskRowsPlaceholder />
      ) : activeTasks.length === 0 ? (
        search ? (
          <EmptyScene kind="clouds" title="Nothing by that name">
            Try another word, or clear the search.
            <br />
            <SearchEverything words={search} />
          </EmptyScene>
        ) : tag ? (
          <EmptyScene title="Nothing open with this tag">You're at the top of this one.</EmptyScene>
        ) : topLevelTasks.length === 0 ? (
          <EmptyScene title="Clear skies">Add something when you're ready.</EmptyScene>
        ) : (
          <EmptyScene title="You're at the top">
            {doneThisWeek ? `${doneThisWeek} finished this week.` : "Nothing finished yet this week."}
          </EmptyScene>
        )
      ) : (
        <div className="ds-list max-lg:!mt-0 max-lg:!border-t-0">
          <SearchWords words={search}><RowPresence mode="popLayout">
            {list.shown.flatMap((task, i) => {
              const row = (
              <TaskCard
                key={task.id}
                task={task}
                priorities={priorities}
                subtasks={subtaskMap[task.id] || []}
                onToggleDone={actions.toggleDone}
                onEdit={handleEdit}
                onDelete={actions.remove}
                onAddSubtask={handleAddSubtask}
            onAddPart={actions.addPart}
                onUpdate={actions.update}
                onEditSubtask={handleEditSubtask}
                onReorderSubtasks={handleReorderSubtasks}
                hideMenu
                {...picked.rowProps(task)}
                trail={i}
              />
              );
              if (!byDate) return row;
              const heading = headingFor(task, todayStart, weekStart);
              if (i > 0 && heading === headingFor(list.shown[i - 1], todayStart, weekStart)) return row;
              return [
                <h2 key={`heading-${heading}`} className="!border-t-0 px-1 pb-1 pt-4 text-[13px] font-medium text-ink-500 dark:text-ink-400">{heading}</h2>,
                row,
              ];
            })}
          </RowPresence></SearchWords>
          {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
        </div>
      )}

      {hiddenCount > 0 && !isLoading && (
        <p className="text-sm text-ink-500 dark:text-ink-400">
          {hiddenCount} task{hiddenCount !== 1 ? "s are" : " is"} on calendars you've hidden.{" "}
          <Link to={settingsPath("calendars")} className="underline underline-offset-2">Calendar settings</Link>
        </p>
      )}

      <TrailPicture tasks={activeTasks} done={doneThisWeek} isLate={(task) => isOverdue(task, todayStart)} onOpen={handleEdit} />

      <TaskForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) setEditingTask(null); }}
        task={editingTask}
        // A task made on a tag's page wears the tag.
        initialDraft={tag ? { tags: [tag] } : undefined}
        existingSubtasks={editingTask ? (subtaskMap[editingTask.id] || []) : []}
        onSubmit={handleSubmit}
        onDelete={actions.remove}
        onToggleSubtask={actions.toggleDone}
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

      {actions.dialogs}
      <ChooseBar picked={picked} actions={actions} />
    </div>
  );
}
