// @ts-nocheck
import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { useQuery } from "@tanstack/react-query";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { formatDeleteLabel, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import PageHeader, { PageSearch } from "@/components/PageHeader";
import { cn } from "@/lib/utils";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { isBefore } from "date-fns/isBefore";
import { isWithinInterval } from "date-fns/isWithinInterval";
import { startOfDay } from "date-fns/startOfDay";
import { subDays } from "date-fns/subDays";
import TaskForm from "@/components/tasks/TaskForm";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import TasksViewSwitch from "@/components/tasks/TasksViewSwitch";
import ExpeditionDoor from "@/components/climb/expedition/ExpeditionDoor";
import { useTagFilter } from "@/hooks/useTagFilter";
import { hasTag, isOverdue } from "@/lib/task-views";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import DateBoard from "@/components/board/DateBoard";
import TagBoard from "@/components/board/TagBoard";
import HillSection from "@/components/sky/HillSection";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { excludeExternalEvents, taskMatchesSearch } from "@/lib/task-filters";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";

/**
 * Sideways scrolling that always reaches the board.
 *
 * Left to the browser, a swipe belongs to whichever scrolling thing it
 * started on, and stays with it until the pointer moves or clicks. A
 * sideways swipe that began over a column's list (which scrolls up and
 * down), or just after scrolling one, went nowhere: the board only moved
 * after a click. So a wheel or trackpad movement that is more sideways
 * than up-and-down, anywhere on the page, is handed to the board here.
 * Up-and-down is left alone, so columns scroll as they always did.
 */
function useSidewaysScroll(pageRef, boardRef) {
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return undefined;
    const onWheel = (event) => {
      if (event.ctrlKey) return; // pinch to zoom
      const board = boardRef.current;
      if (!board || board.scrollWidth <= board.clientWidth) return;
      // A mouse wheel with Shift held means sideways; some browsers
      // report that as an up-and-down movement with the key down.
      const shifted = event.shiftKey && event.deltaX === 0;
      const sideways = shifted ? event.deltaY : event.deltaX;
      const upDown = shifted ? 0 : event.deltaY;
      if (Math.abs(sideways) <= Math.abs(upDown)) return;
      event.preventDefault();
      // deltaMode 1 counts lines, not pixels.
      board.scrollLeft += event.deltaMode === 1 ? sideways * 16 : sideways;
    };
    page.addEventListener("wheel", onWheel, { passive: false });
    return () => page.removeEventListener("wheel", onWheel);
  }, [pageRef, boardRef]);
}

/** One empty list, the same one every time, so nothing downstream sees "new tasks" on each draw. */
const NO_TASKS = [];

const VIEWS = [["date", "By date"], ["tag", "By tag"]];

export default function Groupings() {
  const navigate = useNavigate();
  // Narrowed to one tag when the navigation's tag link brought us here.
  const onlyTag = useTagFilter();
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [addSubtaskParent, setAddSubtaskParent] = useState(null);
  const [sorts, setSorts] = useState(() => {
    try {
      const saved = localStorage.getItem("sorts_groupings");
      const parsed = saved ? JSON.parse(saved).filter(Boolean) : null;
      return parsed?.length ? parsed : ["date_asc", "priority_asc"];
    } catch {
      return ["date_asc", "priority_asc"];
    }
  });
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [recurringDeleteTask, setRecurringDeleteTask] = useState(null);
  // One board at a time — by date or by tag — remembered between visits.
  const [savedView, setSavedView] = useState(() => {
    try { return localStorage.getItem("groupings_view") === "tag" ? "tag" : "date"; } catch { return "date"; }
  });
  // One tag's tasks are always laid out by date.
  const view = onlyTag ? "date" : savedView;
  const chooseView = (next) => {
    setSavedView(next);
    try { localStorage.setItem("groupings_view", next); } catch { /* private mode: just don't remember */ }
  };
  const scrollContainerRef = useRef(null);
  const pageRef = useRef(null);
  useSidewaysScroll(pageRef, scrollContainerRef);

  // Keyboard shortcuts (parsed centrally in useGlobalShortcuts).
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => {
    setEditingTask(null); setAddSubtaskParent(null); setShowForm(true);
  });
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
  // d and t switch the board (By date / By tag).
  useShortcutEvent(SHORTCUT_EVENTS.groupingsView, (next) => {
    if (next === "date" || next === "tag") chooseView(next);
  });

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

  const { data: savedTags = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });

  const priorityOrderMap = useMemo(() => {
    const map = {};
    priorities.forEach(p => { map[p.id] = p.order; });
    return map;
  }, [priorities]);

  // Calendar visibility + order from Settings.
  const { hidden: hiddenCalendars, indexByKey: calendarIndexByKey } = useCalendarOrderState();

  // Recurring-aware toggle — same logic as TaskCard
  const handleToggleDone = (task) => {
    const isDone = task.status === "done";
    if (!isDone && task.task_type === "recurring") {
      completeRecurringTask(task);
      return;
    }
    updateTask(task.id, { status: isDone ? "todo" : "done", completed_at: isDone ? "" : new Date().toISOString() });
  };

  const handleSortsChange = (newSorts) => {
    setSorts(newSorts);
    localStorage.setItem("sorts_groupings", JSON.stringify(newSorts));
  };

  const handleEdit = (task) => { setEditingTask(task); setAddSubtaskParent(null); setShowForm(true); };
  const handleDelete = (task) => {
    if (task.task_type === "recurring" && !task.parent_id) {
      setRecurringDeleteTask(task);
      return;
    }

    deleteWithUndo(task, { isSubtask: !!task.parent_id });
  };
  const handleUpdate = (task, changes) => updateTask(task.id, changes);

  const today = startOfDay(new Date());
  const yesterday = startOfDay(subDays(today, 1));
  const tomorrow = startOfDay(addDays(today, 1));
  const nextSevenDaysEnd = startOfDay(addDays(today, 8));

  const topLevel = useMemo(() => {
    return tasks.filter(t => {
      if (t.parent_id || t.status === "done") return false;
      // Hide tasks belonging to user-hidden calendars (Settings → Calendar order).
      if (hiddenCalendars.has(calendarKeyForTask(t))) return false;
      if (onlyTag && !hasTag(t, onlyTag)) return false;
      return taskMatchesSearch(t, search);
    });
  }, [tasks, search, hiddenCalendars, onlyTag]);
  const getDate = (t) => t.due_date ? new Date(t.due_date + "T00:00:00") : null;

  const groups = useMemo(() => {
    const past = [], yest = [], tod = [], tom = [], next7 = [], future = [], noDue = [];
    topLevel.forEach(t => {
      const d = getDate(t);
      if (!d) { noDue.push(t); return; }
      const ds = startOfDay(d);
      if (isBefore(ds, yesterday)) { past.push(t); }
      else if (ds.getTime() === yesterday.getTime()) { yest.push(t); }
      else if (ds.getTime() === today.getTime()) { tod.push(t); }
      else if (ds.getTime() === tomorrow.getTime()) { tom.push(t); }
      else if (isWithinInterval(ds, { start: addDays(tomorrow, 1), end: nextSevenDaysEnd })) { next7.push(t); }
      else { future.push(t); }
    });
    return { past, yest, tod, tom, next7, future, noDue };
  }, [topLevel]);

  // Tag-based groups: all unique tags from savedTags, sorted A→Z
  const tagGroups = useMemo(() => {
    const allTags = savedTags.map(t => t.name).sort((a, b) => a.localeCompare(b));
    // Also pick up tags used in tasks but not yet in savedTags
    const usedTags = new Set();
    tasks.filter(t => !t.parent_id && t.status !== "done").forEach(t => (t.tags || []).forEach(tag => usedTags.add(tag)));
    const allUniqueTags = [...new Set([...allTags, ...[...usedTags].sort()])].sort((a, b) => a.localeCompare(b));
    return allUniqueTags
      .map(tag => ({
        tag,
        tasks: topLevel.filter(t => t.tags?.includes(tag)),
        // Its height, by the same rule as on the mountain and the map.
        done: tasks.filter(t => !t.parent_id && t.status === "done" && t.tags?.includes(tag) && !hiddenCalendars.has(calendarKeyForTask(t))).length,
      }))
      .filter(g => g.tasks.length > 0);
  }, [savedTags, tasks, topLevel]);

  /** The day a task gets when it is set down on each hill. */
  const dayOf = {
    noDue: "",
    future: toDateStr(addDays(nextSevenDaysEnd, 1)),
    next7: toDateStr(addDays(tomorrow, 1)),
    tom: toDateStr(tomorrow),
    tod: toDateStr(today),
  };

  // From the farthest hill to the nearest. Past, Yesterday and the clouds
  // only appear when something is in them: an empty Past is the good state,
  // and not worth a hill. The four that look ahead are always there.
  const hills = [
    { key: "noDue", title: "No date", tasks: groups.noDue, land: "cloud", far: true, moveTo: true },
    { key: "future", title: "Later", subtitle: `After ${format(nextSevenDaysEnd, "MMM d")}`, tasks: groups.future, land: 0, seed: 3, far: true, moveTo: true },
    { key: "next7", title: "Next 7 days", subtitle: `${format(addDays(tomorrow, 1), "MMM d")} – ${format(nextSevenDaysEnd, "MMM d")}`, tasks: groups.next7, land: 1, seed: 17, far: true, moveTo: true },
    { key: "tom", title: "Tomorrow", subtitle: format(tomorrow, "EEE, MMM d"), tasks: groups.tom, meta: "time", land: 2, seed: 29, far: true, moveTo: true },
    { key: "tod", title: "Today", subtitle: format(today, "EEE, MMM d"), tasks: groups.tod, today: true, meta: "time", land: 4, seed: 6, moveTo: true },
    { key: "yest", title: "Yesterday", subtitle: format(yesterday, "EEE, MMM d"), tasks: groups.yest, late: true, optional: true, land: 5, seed: 25 },
    { key: "past", title: "Past", subtitle: `Before ${format(yesterday, "MMM d")}`, tasks: groups.past, late: true, optional: true, land: 5, seed: 12 },
  ].filter((group) => !group.optional || group.tasks.length > 0);

  /** A task set down on another hill takes that hill's date, with a way back. */
  const moveTo = (task, key) => {
    if (!(key in dayOf) || groups[key].some((t) => t.id === task.id)) return;
    const due = dayOf[key];
    if (!due && task.task_type === "recurring") {
      showDeleteToast({ label: "A repeating task needs a date.", hideUndo: true });
      return;
    }
    updateTask(task.id, { due_date: due });
    showDeleteToast({
      label: due ? `Moved to ${key === "tod" ? "today" : key === "tom" ? "tomorrow" : format(fromDateStr(due), "EEEE, MMMM d")}` : "Date taken away",
      onUndo: () => updateTask(task.id, { due_date: task.due_date || "" }),
      duration: 5000,
    });
  };

  /** Everything late on one hill, dated today, with a way back. */
  const bringToToday = (late) => {
    const before = late.map((task) => ({ id: task.id, due_date: task.due_date }));
    before.forEach(({ id }) => updateTask(id, { due_date: dayOf.tod }));
    showDeleteToast({
      label: `${before.length} task${before.length === 1 ? "" : "s"} moved to today`,
      onUndo: () => Promise.all(before.map(({ id, due_date }) => updateTask(id, { due_date }))),
    });
  };

  const sorting = useMemo(() => ({ sorts, priorityOrderMap, calendarIndexByKey }), [sorts, priorityOrderMap, calendarIndexByKey]);
  const cardProps = { priorities, onToggleDone: handleToggleDone, onEdit: handleEdit, onUpdate: handleUpdate };

  return (
    // By date the page is the land, as long as it is. By tag it is exactly
    // as tall as the screen: the header, then the range in what's left, and
    // nothing scrolls up and down but the columns. (Those heights are the
    // screen less the navigation: along the top, or on a phone along the
    // bottom. On a screen too short for that, a phone on its side, the page
    // keeps a usable height and scrolls instead.)
    <div
      ref={pageRef}
      data-testid="groupings-page"
      className={cn("-mx-[var(--gutter)] flex flex-col px-[var(--gutter)]", view === "date" ? "flex-1 overflow-x-clip" : "h-[calc(100dvh-73px)] min-h-[30rem] sm:h-[calc(100dvh-var(--header-height))]")}
    >
      <PageHeader
        title={onlyTag || "Tasks"}
        sub={isLoading ? NO_COUNT_YET : <>{topLevel.length} task{topLevel.length !== 1 ? "s" : ""}{onlyTag ? " with this tag" : ""}</>}
        back={onlyTag ? () => navigate("/Groupings") : undefined}
        backLabel="All tasks"
        below={
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <TasksViewSwitch className="flex-1 sm:flex-none" />
            {/* Columns by date or by tag. Within one tag there is only
                the one way to divide it, so the choice goes away. */}
            {onlyTag && <ExpeditionDoor tag={onlyTag} />}
            {!onlyTag && (
              <div className="ds-seg flex-1 sm:flex-none" role="group" aria-label="Columns">
                {VIEWS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => chooseView(key)}
                    aria-pressed={view === key}
                    className="ds-seg-item flex-1 px-3 py-1 text-xs sm:flex-none"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        }
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} placeholder="Search title or tag" />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="groupings" />
      </PageHeader>

      {view === "date" ? (
        <DateBoard groups={hills} sorting={sorting} onMove={moveTo} onBring={bringToToday} ready={!isLoading} {...cardProps} />
      ) : tagGroups.length > 0 ? (
        <TagBoard ref={scrollContainerRef} groups={tagGroups} sorting={sorting} isLate={(task) => isOverdue(task, today)} {...cardProps} />
      ) : isLoading ? null : (
        <div className="on-sky relative -mx-[var(--gutter)] mt-44 flex flex-1 flex-col" data-testid="groupings-no-tags">
          <HillSection title={search ? "No tagged tasks match your search" : "No tagged tasks yet"} on={4} seed={6} trees={18} last>
            <p className="max-w-md text-[17px] text-ink-200">
              {search ? "Try a different word, or clear the search." : "Add a tag to a task and a mountain rises here for it. The more you finish on it, the taller it stands."}
            </p>
          </HillSection>
        </div>
      )}

      <TaskForm
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) { setEditingTask(null); setAddSubtaskParent(null); } }}
        task={editingTask}
        parentId={addSubtaskParent?.id}
        existingSubtasks={editingTask ? (tasks.filter(t => t.parent_id === editingTask.id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999))) : []}
        onToggleSubtask={(sub) => updateTask(sub.id, { status: sub.status === "done" ? "todo" : "done", completed_at: sub.status === "done" ? "" : new Date().toISOString() })}
        onDeleteSubtask={(sub) => deleteWithUndo(sub, { isSubtask: true })}
        onDelete={handleDelete}
        onSubmit={async (data, subtaskTitles = [], existingId = null) => {
          // Upsert for autosave (editing reset lives in onOpenChange).
          const id = editingTask?.id ?? existingId;
          if (id) {
            await updateTask(id, data);
            const existingSubCount = tasks.filter(t => t.parent_id === id).length;
            for (let i = 0; i < subtaskTitles.length; i++) {
              await createTask({ title: subtaskTitles[i], status: "todo", task_type: "one_time", parent_id: id, order: existingSubCount + i });
            }
            return { id };
          }
          const created = await createTask(data);
          for (let i = 0; i < subtaskTitles.length; i++) {
            await createTask({ title: subtaskTitles[i], status: "todo", task_type: "one_time", parent_id: created.id, order: i });
          }
          return created;
        }}
      />

      <RecurringDeleteDialog
        open={!!recurringDeleteTask}
        onOpenChange={(open) => { if (!open) setRecurringDeleteTask(null); }}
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
        onDeleteAll={() => {
          deleteWithUndo(recurringDeleteTask, {});
          setRecurringDeleteTask(null);
        }}
      />
    </div>
  );
}
