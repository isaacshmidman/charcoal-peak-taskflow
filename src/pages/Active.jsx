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
import { cn } from "@/lib/utils";
import { usePageSearch } from "@/hooks/usePageSearch";
import { nothingMatches, searchLine, searchTasks, wasClose } from "@/lib/search-tasks";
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
import { TagMenu, CopyAsText } from "@/components/tasks/TagPageExtras";
import ListHeading from "@/components/tasks/ListHeading";
import ListMenu from "@/components/tasks/ListMenu";
import QuickLine from "@/components/tasks/QuickLine";
import { headingKind, readFolded, sectionsOf, writeFolded } from "@/lib/task-headings";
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
    setNewDay(null); setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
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
    const found = new Set(searchTasks(tasks, search, open));
    return open.filter((t) => found.has(t)).sort((a, b) => {
      for (const sortValue of sorts) {
        const result = compareFn(a, b, sortValue);
        if (result !== 0) return result;
      }
      return 0;
    });
  }, [open, tasks, sorts, priorityOrderMap, search, calendarIndexByKey]);
  // The list says where each stretch of it is, by what it is sorted by first.
  const weekStart = useWeekStart();
  const todayStart = useTodayStart();
  const kind = headingKind(sorts);
  const [folded, setFolded] = useState(readFolded);
  const fold = (key) => setFolded((was) => {
    const next = new Set(was);
    if (!next.delete(key)) next.add(key);
    writeFolded(next);
    return next;
  });
  /** Headings and rows, in the order they are drawn. A search looks inside the folded ones too. */
  const items = useMemo(() => {
    if (!kind) return activeTasks.map((task) => ({ task }));
    return sectionsOf(activeTasks, kind, { today: todayStart, weekStartsOn: weekStart, priorities }).flatMap((section) => {
      const closed = !search && folded.has(section.key);
      return [{ section, closed }, ...(closed ? [] : section.tasks.map((task) => ({ task })))];
    });
  }, [activeTasks, kind, todayStart, weekStart, priorities, folded, search]);
  /** The rows there are to see: what "All" and a Shift-press mean. */
  const inSight = useMemo(() => items.flatMap((item) => (item.task ? [item.task] : [])), [items]);
  // Drawn a couple of screens at a time; the rest as the page is scrolled.
  const list = useGrowingList(items);
  const picked = useChoosing(inSight);
  /** The day a heading's plus was pressed for ("" is none), or null. */
  const [newDay, setNewDay] = useState(null);
  // Everything open that a hidden calendar keeps off this page.
  const hiddenCount = useMemo(
    () => topLevelTasks.filter((t) => t.status !== "done" && hiddenCalendars.has(calendarKeyForTask(t)) && (!tag || hasTag(t, tag))).length,
    [topLevelTasks, hiddenCalendars, tag],
  );

  // The picture beside the list: the way up, and how much is behind you.
  const doneThisWeek = useMemo(() => finishedThisWeek(tasks, todayStart, hiddenCalendars).length, [tasks, todayStart, hiddenCalendars]);

  let row = -1;
  return (
    <div className={cn("space-y-5", picked.active && "pb-52 sm:pb-24")}>
      {/* Header */}
      <PageHeader
        title={tag || "Tasks"}
        sub={isLoading ? NO_COUNT_YET
          : search.trim() ? searchLine({ words: search, found: activeTasks.length, all: open.length, close: wasClose(activeTasks, tasks, search) })
          : <>{activeTasks.length} task{activeTasks.length !== 1 ? "s" : ""}{tag ? " with this tag" : ""}</>}
        back={tag ? () => navigate("/Active") : undefined}
        backLabel="All tasks"
        titleAfter={tag ? <TagMenu key={tag} tag={tag} /> : undefined}
        band={isLoading || activeTasks.length ? <TrailBand /> : undefined}
        below={<div className="mt-3 flex flex-wrap items-center gap-2"><TasksViewSwitch className="flex-1 basis-full sm:flex-none sm:basis-auto" />{tag && <ExpeditionDoor tag={tag} />}{tag && <CopyAsText tasks={activeTasks} />}</div>}
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} placeholder="Search tasks" />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="active" />
        <ListMenu onChoose={picked.start} empty={!inSight.length} />
      </PageHeader>

      {/* Active tasks */}
      {isLoading ? (
        <TaskRowsPlaceholder />
      ) : activeTasks.length === 0 ? (
        search ? (
          <EmptyScene kind="clouds" title={nothingMatches(search)}>
            Try another word, or clear the search.
            <br />
            <SearchEverything words={search} />
          </EmptyScene>
        ) : tag ? (
          <EmptyScene title="Nothing open with this tag">You're at the top of this one.</EmptyScene>
        ) : topLevelTasks.length === 0 ? (
          <EmptyScene title="Clear skies">
            Add something when you're ready.
            <br />
            <Button type="button" className="mt-3 h-10 px-5" onClick={() => { setNewDay(null); setEditingTask(null); setShowForm(true); }}>Add your first task</Button>
          </EmptyScene>
        ) : (
          <EmptyScene title="You're at the top">
            {doneThisWeek ? `${doneThisWeek} finished this week.` : "Nothing finished yet this week."}
          </EmptyScene>
        )
      ) : (
        <div className={cn("ds-list max-lg:!mt-0 max-lg:!border-t-0", kind && "!border-t-0")}>
          <SearchWords words={search}><RowPresence mode="popLayout">
            {list.shown.map(({ section, closed, task }) => {
              if (section) {
                const { key, label, day, tasks: under } = section;
                return (
                  <ListHeading
                    key={`heading-${key}`}
                    label={label}
                    count={under.length}
                    folded={closed}
                    onFold={() => fold(key)}
                    onAdd={day === undefined ? undefined : () => { setNewDay(day); setEditingTask(null); setShowForm(true); }}
                    addLabel={day ? `Add a task for ${label.toLowerCase()}` : "Add a task with no date"}
                  />
                );
              }
              row += 1;
              return (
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
                  trail={row}
                />
              );
            })}
          </RowPresence></SearchWords>
          {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
        </div>
      )}

      {!isLoading && !search && !picked.active && <QuickLine actions={actions} priorities={priorities} tags={tag ? [tag] : undefined} />}

      {hiddenCount > 0 && !isLoading && (
        <p className="text-sm text-ink-500 dark:text-ink-400">
          {hiddenCount} task{hiddenCount !== 1 ? "s are" : " is"} on calendars you've hidden.{" "}
          <Link to={settingsPath("calendars")} className="underline underline-offset-2">Calendar settings</Link>
        </p>
      )}

      <TrailPicture tasks={activeTasks} done={doneThisWeek} isLate={(task) => isOverdue(task, todayStart)} onOpen={handleEdit} />

      <TaskForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) { setEditingTask(null); setNewDay(null); } }}
        task={editingTask}
        // A task made on a tag's page wears the tag; one made from a heading has its day.
        initialDraft={tag || newDay !== null ? { ...(tag && { tags: [tag] }), ...(newDay !== null && { due_date: newDay }) } : undefined}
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
