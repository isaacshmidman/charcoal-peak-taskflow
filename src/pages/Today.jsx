// @ts-nocheck
import { useState, useMemo, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { useQuery } from "@tanstack/react-query";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { formatDeleteLabel, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { Button } from "@/components/ui/button";
import OverdueDialog from "@/components/OverdueDialog";
import { computeOverdue } from "@/lib/reviewStats";
import { Plus, Sunrise } from "lucide-react";
import PageHeader, { PageSearch, headerIconButton } from "@/components/PageHeader";
import { RowPresence } from "@/components/ui/row-presence";
import TaskCard from "@/components/tasks/TaskCard";
import TaskForm from "@/components/tasks/TaskForm";
import SubtaskForm from "@/components/tasks/SubtaskForm";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { compareTasks } from "@/lib/task-sort";
import { excludeExternalEvents, taskMatchesSearch } from "@/lib/task-filters";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { isDueByToday, isOverdue, openTasks } from "@/lib/task-views";
import { scheduleToday } from "@/lib/home-blocks";
import { toDateStr } from "@/lib/dates";
import DayArc from "@/components/day/DayArc";
import { Ridge } from "@/components/sky/Scene";
import Company from "@/components/company/Company";
import { ClimbDoor } from "@/components/climb/MiniClimb";
import { useClimb } from "@/components/climb/ClimbContext";
import { cn } from "@/lib/utils";
import VillageRow, { VILLAGE } from "@/components/day/VillageRow";
import { useMedia } from "@/hooks/useMedia";
import { flagColour } from "@/lib/colors";
import DayColumn from "@/components/day/DayColumn";
import { useTodayStart } from "@/hooks/useTodayStart";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import { TaskRowsPlaceholder } from "@/components/ui/placeholders";

/** One empty list, the same one every time, so nothing downstream sees "new tasks" on each draw. */
const NO_TASKS = [];

/** The hill with nothing on it. */
function ClearSkies({ search, later, late }) {
  const [title, text] = search
    ? ["Nothing here by that name", "Try another word, or search everything from the top."]
    : late
      ? ["Nothing new today", "Only what is still with you, below."]
      : later
        ? ["Clear skies", "Nothing left today. What's next is further off."]
        : ["Clear skies", "Add something when you're ready."];
  return (
    <div className="py-6">
      <h2 className="text-[1.45rem] font-semibold tracking-[-0.02em] text-ink-50">{title}</h2>
      <p className="mt-1 text-[15px] text-ink-200">{text}</p>
    </div>
  );
}

export default function Today() {
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [addSubtaskParent, setAddSubtaskParent] = useState(null);
  const [editingSubtask, setEditingSubtask] = useState(null);
  const [showSubtaskForm, setShowSubtaskForm] = useState(false);
  const [recurringDeleteTask, setRecurringDeleteTask] = useState(null);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showReview, setShowReview] = useState(false);

  // Keyboard shortcuts (parsed centrally in useGlobalShortcuts).
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => {
    setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
  });
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
  useShortcutEvent(SHORTCUT_EVENTS.review, () => { if (overdueTasks.length) setShowReview(true); });

  // The phone's + button, pressed on a page with no task form of its own
  // (Settings, Completed), lands here asking for a new task.
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!location.state?.newTask) return;
    setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
    // Asked once: a reload or Back must not open the form again.
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);
  const [sorts, setSorts] = useState(() => {
    try {
      const saved = localStorage.getItem("sorts_today");
      const parsed = saved ? JSON.parse(saved).filter(Boolean) : null;
      return parsed?.length ? parsed : ["priority_asc"];
    } catch {
      return ["priority_asc"];
    }
  });

  const handleSortsChange = (newSorts) => {
    setSorts(newSorts);
    localStorage.setItem("sorts_today", JSON.stringify(newSorts));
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
  // The same answer whole, calendar events included: the day beside the
  // list shows them, the list doesn't.
  const { data: everything = NO_TASKS } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });

  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  const priorityOrderMap = useMemo(() => {
    const map = {};
    priorities.forEach(p => { map[p.id] = p.order; });
    return map;
  }, [priorities]);

  // Subscribe to user-configured calendar order/visibility from Settings.
  // Updates here re-render automatically when the user toggles or reorders.
  const { hidden: hiddenCalendars, indexByKey: calendarIndexByKey } = useCalendarOrderState();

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

  const subtaskMap = useMemo(() => {
    const map = {};
    tasks.filter(t => t.parent_id).forEach(t => {
      if (!map[t.parent_id]) map[t.parent_id] = [];
      map[t.parent_id].push(t);
    });
    Object.values(map).forEach(arr => arr.sort((a, b) => (a.order ?? 999) - (b.order ?? 999)));
    return map;
  }, [tasks]);

  const todayStart = useTodayStart();

  // One comparator for every task list — see lib/task-sort.js.

  const compareFn = (a, b, sortValue) =>

    compareTasks(a, b, sortValue, { priorityOrderMap, calendarIndexByKey });

  const todayAndPast = useMemo(() => {
    // Open tasks due today or earlier, less those on calendars hidden in
    // Settings. The same two questions the navigation's count asks
    // (lib/task-views.js), so the number beside "Today" is this list.
    const base = openTasks(tasks, hiddenCalendars)
      .filter(t => isDueByToday(t, todayStart))
      .filter(t => taskMatchesSearch(t, search));

    return base.sort((a, b) => {
      for (const sortValue of sorts) {
        const result = compareFn(a, b, sortValue);
        if (result !== 0) return result;
      }
      return 0;
    });
  }, [tasks, search, priorityOrderMap, todayStart, sorts, hiddenCalendars, calendarIndexByKey]);
  // Today's own first, then what is left from before, each in the chosen
  // order. Drawn a couple of screens at a time; the rest as the page is scrolled.
  const inOrder = useMemo(() => {
    const late = todayAndPast.filter((t) => isOverdue(t, todayStart));
    return late.length ? [...todayAndPast.filter((t) => !isOverdue(t, todayStart)), ...late] : todayAndPast;
  }, [todayAndPast, todayStart]);
  const list = useGrowingList(inOrder);
  const lateCount = useMemo(() => todayAndPast.filter((t) => isOverdue(t, todayStart)).length, [todayAndPast, todayStart]);
  const todayCount = todayAndPast.length - lateCount;

  // Overdue tasks for the Overdue dialog, ordered by the same sort settings.
  // Hidden calendars drop out here exactly as they do for the list above —
  // these two used to disagree, so hiding a calendar cleaned up Today while
  // the Overdue button kept counting everything it held.
  const overdueTasks = useMemo(() => {
    return computeOverdue(tasks)
      .filter((t) => !hiddenCalendars.has(calendarKeyForTask(t)))
      .sort((a, b) => {
        for (const sortValue of sorts) {
          const result = compareFn(a, b, sortValue);
          if (result !== 0) return result;
        }
        return 0;
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, sorts, priorityOrderMap, calendarIndexByKey, hiddenCalendars]);

  // The day itself: what has a time today, tasks and events both, and how
  // many tasks are already behind you.
  const onTheClock = useMemo(() => scheduleToday(everything, todayStart, hiddenCalendars), [everything, todayStart, hiddenCalendars]);
  const doneToday = useMemo(() => {
    const today = toDateStr(todayStart);
    return tasks.filter((t) => !t.parent_id && t.status === "done" && t.completed_at && toDateStr(new Date(t.completed_at)) === today).length;
  }, [tasks, todayStart]);

  // The same day as a way along the hill: a stop for each thing, and the
  // climber walks to the next as it is ticked.
  const { route } = useClimb();
  const wide = useMedia("(min-width: 1024px)");
  const roomy = useMedia("(min-width: 640px)");
  const stops = useMemo(() => {
    const colours = new Map(priorities.map((p) => [p.id, flagColour(p.color)]));
    return route.stops.map(({ id, done, late, task }) => ({ id, done, late, colour: colours.get(task.priority_id) }));
  }, [route.stops, priorities]);
  const way = { doing: "trail", stops, at: route.at };

  /** Everything late, dated today, with a way back to where each one was. */
  const bringToToday = () => {
    const before = overdueTasks.map((task) => ({ id: task.id, due_date: task.due_date }));
    const today = toDateStr(todayStart);
    before.forEach(({ id }) => updateTask(id, { due_date: today }));
    showDeleteToast({
      label: `${before.length} task${before.length === 1 ? "" : "s"} moved to today`,
      onUndo: () => Promise.all(before.map(({ id, due_date }) => updateTask(id, { due_date }))),
    });
  };

  /** Tasks standing on a hill. */
  const rows = (shown) => (
    <div className="ds-list max-w-5xl">
      <RowPresence mode="popLayout">
        {shown.map((task) => (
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
          />
        ))}
      </RowPresence>
    </div>
  );
  const marker = list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />;

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Today"
        sub={isLoading ? NO_COUNT_YET : <>{todayAndPast.length} task{todayAndPast.length !== 1 ? "s" : ""}</>}
        // Under the title on a phone or a tablet, the same day as an arc.
        band={
          <div className="on-sky relative !mt-0 -mx-[var(--gutter)] overflow-hidden lg:hidden" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 55%, var(--sky-low))" }}>
            <DayArc rows={onTheClock} onOpen={handleEdit} height={132} floor={roomy ? 58 : 34} body={34} />
            <div className="relative h-9 sm:h-20">
              <VillageRow lights={doneToday} />
              {!wide && <Company {...way} on={4} {...VILLAGE} box={roomy ? 80 : 36} size={0.6} style={{ bottom: -14 }} />}
            </div>
          </div>
        }
      >
        <ClimbDoor small />
        {overdueTasks.length > 0 && (
          <Button aria-label="Overdue tasks"
            variant="ghost"
            size="icon"
            className={headerIconButton}
            title="Overdue tasks (v)"
            data-testid="overdue-button"
            onClick={() => setShowReview(true)}
          >
            <Sunrise className="w-4 h-4" />
          </Button>
        )}
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="today" />
      </PageHeader>

      {/* The land the day's tasks stand on. What is left from before is the
          nearest ground: you are standing on it. */}
      <div className="relative -mx-[var(--gutter)] flex flex-1 flex-col lg:mt-28">
        <div className="hidden lg:block">
          <Ridge behind on={0} seed={3} height={104} width={1100} />
          <Ridge behind on={2} seed={29} height={78} width={1100} />
        </div>
        <section aria-label="Due today" className={cn("land dark land-4 relative px-[var(--gutter)] pb-14 pt-1", lateCount === 0 && "flex-1")}>
          <div className="hidden lg:block"><Ridge on={4} seed={6} height={46} width={1100} trees={16} treeHeight={40} /></div>
          {wide && <Company {...way} on={4} seed={6} height={46} width={1100} size={0.86} />}
          {isLoading ? (
            <TaskRowsPlaceholder />
          ) : todayCount > 0 ? (
            rows(list.shown.filter((task) => !isOverdue(task, todayStart)))
          ) : (
            <ClearSkies search={search} later={tasks.some((t) => !t.parent_id && t.status !== "done")} late={lateCount} />
          )}
          {lateCount === 0 && marker}
        </section>

        {lateCount > 0 && !isLoading && (
          <section aria-label="Still with you from before" data-testid="still-here" className="land dark land-5 relative flex-1 px-[var(--gutter)] pb-28 pt-1 sm:pb-12">
            <Ridge on={5} seed={25} height={34} trees={14} treeHeight={26} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-1.5">
              <h2 className="text-[1.45rem] font-semibold tracking-[-0.02em] text-ink-50">
                Still with you <span className="text-[15px] font-normal tracking-normal text-ink-300">{lateCount}</span>
              </h2>
              {/* Not while searching: this is about all of them. */}
              {!search && (
                <Button type="button" variant="outline" className="h-9" onClick={bringToToday}>
                  Bring to today
                </Button>
              )}
            </div>
            {rows(list.shown.filter((task) => isOverdue(task, todayStart)))}
            {marker}
          </section>
        )}
      </div>

      <DayColumn rows={onTheClock} done={doneToday} onOpen={handleEdit} />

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

      <OverdueDialog
        open={showReview}
        onOpenChange={setShowReview}
        overdueTasks={overdueTasks}
        priorities={priorities}
        onMoveToToday={(ids) => {
          const today = new Date();
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
          ids.forEach((id) => updateTask(id, { due_date: todayStr }));
        }}
      />

      <TaskForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) setEditingTask(null); }}
        task={editingTask}
        existingSubtasks={editingTask ? (subtaskMap[editingTask.id] || []) : []}
        onToggleSubtask={handleToggleDone}
        onDeleteSubtask={(sub) => deleteWithUndo(sub, { isSubtask: true })}
        onEditSubtask={(sub) => { setShowForm(false); setEditingSubtask(sub); setShowSubtaskForm(true); }}
        onDelete={handleDelete}
        onSubmit={async (data, subtaskTitles = [], existingId = null) => {
          // Upsert for autosave (editing reset lives in onOpenChange).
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
          // Returned so TaskForm can flush queued attachments
          // against the newly-created task id.
          return created;
        }}
      />
    </div>
  );
}
