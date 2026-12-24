// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { RowPresence } from "@/components/ui/row-presence";
import { useQuery } from "@tanstack/react-query";
import { useGrowingList } from "@/hooks/useGrowingList";
import { Trash2 } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { formatDeleteLabel, restoreDeletionSnapshots, useDeleteWithUndo } from "@/hooks/useDeleteWithUndo";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { buildCompletedItems, buildCompletedTaskItem, sortCompletedItems } from "@/lib/completedItems";
import { Button } from "@/components/ui/button";
import PageHeader, { PageSearch } from "@/components/PageHeader";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import TaskCard from "@/components/tasks/TaskCard";
import TaskForm from "@/components/tasks/TaskForm";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import { excludeExternalEvents } from "@/lib/task-filters";
import { useNavigate } from "react-router-dom";
import { startOfWeek } from "date-fns/startOfWeek";
import { subWeeks } from "date-fns/subWeeks";
import HillSection from "@/components/sky/HillSection";
import { Ridge } from "@/components/sky/Scene";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTodayStart } from "@/hooks/useTodayStart";
import TasksViewSwitch from "@/components/tasks/TasksViewSwitch";
import { useTagFilter } from "@/hooks/useTagFilter";
import { hasTag } from "@/lib/task-views";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import { TaskRowsPlaceholder } from "@/components/ui/placeholders";

/** The weeks behind you, the latest on the farthest hill, and what each is called. */
const WEEKS = [
  { key: "this", title: "This week", on: 2, seed: 24 },
  { key: "last", title: "Last week", on: 4, seed: 37 },
  { key: "before", title: "Before that", on: 5, seed: 13 },
];

/** Houses on a week's ridge: enough for its lights, with a few still dark. */
const homesFor = (lights) => Math.min(26, Math.max(9, lights + 4));

export default function Completed() {
  const navigate = useNavigate();
  // Narrowed to one tag when the navigation's tag link brought us here.
  const tag = useTagFilter();
  const [editingTask, setEditingTask] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  // Keyboard shortcut: "/" opens search (no New task on this page).
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
  const [undoingItems, setUndoingItems] = useState([]);
  const undoingTimersRef = useRef(new Map());
  const [sorts, setSorts] = useState(() => {
    try {
      const saved = localStorage.getItem("sorts_completed");
      const parsed = saved ? JSON.parse(saved).filter(Boolean) : null;
      return parsed?.length ? parsed : ["date_desc"];
    } catch {
      return ["date_desc"];
    }
  });

  const handleSortsChange = (newSorts) => {
    setSorts(newSorts);
    localStorage.setItem("sorts_completed", JSON.stringify(newSorts));
  };

  const { updateTask, deleteTask, deleteTasks, createTask } = useOfflineMutation();
  const { permanentlyDelete, permanentlyDeleteMany } = useDeletedTasks();
  const deleteWithUndo = useDeleteWithUndo(deleteTask, createTask);

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    // Asked for exactly as every other page asks, so they all share one
    // answer; this page puts its own order on it below.
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    // Calendar-imported events live only on /Calendar.
    select: excludeExternalEvents,
  });
  const { data: tasks = [] } = tasksQuery;
  const isLoading = awaitingFirstAnswer(tasksQuery);

  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  const priorityOrderMap = useMemo(() => {
    const map = {};
    priorities.forEach((priority) => {
      map[priority.id] = priority.order;
    });
    return map;
  }, [priorities]);

  // Calendar visibility + order from Settings.
  const { hidden: hiddenCalendars, indexByKey: calendarIndexByKey } = useCalendarOrderState();

  const subtaskMap = useMemo(() => {
    const map = {};
    tasks.filter((task) => task.parent_id).forEach((task) => {
      if (!map[task.parent_id]) map[task.parent_id] = [];
      map[task.parent_id].push(task);
    });
    Object.values(map).forEach((items) => items.sort((a, b) => (a.order ?? 999) - (b.order ?? 999)));
    return map;
  }, [tasks]);

  useEffect(() => {
    return () => {
      undoingTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      undoingTimersRef.current.clear();
    };
  }, []);

  const completedItems = useMemo(() => {
    const liveItems = buildCompletedItems({
      tasks, search, sorts, priorityOrderMap,
      hiddenCalendars, calendarIndexByKey,
    });
    const liveIds = new Set(liveItems.map((item) => item.id));
    const visibleUndoingItems = undoingItems.filter((item) => !liveIds.has(item.id));
    const all = [...liveItems, ...visibleUndoingItems];
    return sortCompletedItems(
      tag ? all.filter((item) => item.task && hasTag(item.task, tag)) : all,
      sorts,
      priorityOrderMap,
      calendarIndexByKey
    );
  }, [priorityOrderMap, search, sorts, tasks, undoingItems, hiddenCalendars, calendarIndexByKey, tag]);
  // By the week each was finished in, and in the chosen order within it.
  const isPhone = useIsMobile();
  const todayStart = useTodayStart();
  const weeks = useMemo(() => {
    const thisWeek = startOfWeek(todayStart, { weekStartsOn: 0 });
    const lastWeek = subWeeks(thisWeek, 1);
    const byWeek = { this: [], last: [], before: [] };
    completedItems.forEach((item) => {
      const when = new Date(item.completedAt || 0);
      byWeek[when >= thisWeek ? "this" : when >= lastWeek ? "last" : "before"].push(item);
    });
    return byWeek;
  }, [completedItems, todayStart]);
  const inOrder = useMemo(() => [...weeks.this, ...weeks.last, ...weeks.before], [weeks]);
  // Drawn a couple of screens at a time; the rest as the page is scrolled.
  const list = useGrowingList(inOrder);
  const drawn = useMemo(() => new Set(list.shown.map((item) => item.id)), [list.shown]);
  const shownWeeks = WEEKS.filter(({ key }) => weeks[key].some((item) => drawn.has(item.id)));

  const handleToggleDone = (task) => {
    // Subtask: toggle its status independently — do not touch parent.
    if (task.parent_id) {
      const next = task.status === "done" ? "todo" : "done";
      updateTask(task.id, {
        status: next,
        completed_at: next === "done" ? new Date().toISOString() : "",
      });
      return;
    }

    const itemId = `task:${task.id}`;
    const undoingTask = {
      ...task,
      status: "todo",
      completed_at: "",
    };

    setUndoingItems((current) => {
      const next = current.filter((item) => item.id !== itemId);
      // Still where it was while it fades: in the week it was finished.
      next.push({ ...buildCompletedTaskItem(undoingTask), completedAt: task.completed_at || "" });
      return next;
    });

    const existingTimer = undoingTimersRef.current.get(itemId);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }

    const timerId = window.setTimeout(() => {
      setUndoingItems((current) => current.filter((item) => item.id !== itemId));
      undoingTimersRef.current.delete(itemId);
    }, 140);

    undoingTimersRef.current.set(itemId, timerId);
    updateTask(task.id, { status: "todo", completed_at: "" });
  };

  const deleteAll = async () => {
    setShowDeleteAllDialog(false);

    const liveTaskItems = completedItems.filter((item) => item.kind === "task");
    const taskDeletions = await deleteTasks(liveTaskItems.map((item) => item.task.id));

    if (completedItems.length > 0) {
      showDeleteToast({
        label: formatDeleteLabel({ scenario: "task_bulk", count: completedItems.length }),
        onUndo: async () => {
          await restoreDeletionSnapshots(taskDeletions, { createTask, permanentlyDelete });
        },
      });
    }
  };

  return (
    <div className="-mx-[var(--gutter)] flex flex-1 flex-col overflow-x-clip px-[var(--gutter)]">
      <PageHeader
        title={tag || "Tasks"}
        sub={isLoading ? NO_COUNT_YET : <>{completedItems.length} completed{tag ? " with this tag" : ""}{completedItems.length && !tag && !search ? ", each a light left on" : ""}</>}
        back={tag ? () => navigate("/Completed") : undefined}
        backLabel="All completed tasks"
        below={<div className="mt-3 flex"><TasksViewSwitch className="flex-1 sm:flex-none" /></div>}
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="completed" />
        {completedItems.length > 0 && !tag && (
          <Dialog open={showDeleteAllDialog} onOpenChange={setShowDeleteAllDialog}>
            <Button aria-label="Delete all completed"
              variant="ghost"
              size="icon"
              // Quiet until it is reached for: red is for trouble, not for a button at rest.
              className="h-9 w-9 text-ink-500 hover:bg-red-50 hover:text-red-600 dark:text-ink-400 dark:hover:bg-night-danger dark:hover:text-red-300"
              title="Delete all completed"
              onClick={() => setShowDeleteAllDialog(true)}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Delete all completed tasks?</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { deleteAll(); setShowDeleteAllDialog(false); }}
                  className="w-full h-12 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium shadow-sm transition-colors"
                >
                  Delete all
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteAllDialog(false)}
                  className="w-full h-12 rounded-xl bg-ink-100 dark:bg-night-raised hover:bg-ink-200 dark:hover:bg-night-high text-ink-700 dark:text-ink-200 text-sm font-medium shadow-sm transition-colors"
                >
                  Cancel
                </button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </PageHeader>

      {/* The valley: a hill for each week, with a window lit on it for
          everything finished then. */}
      <div className="relative -mx-[var(--gutter)] mt-28 flex flex-1 flex-col sm:mt-40">
        <Ridge behind on={0} seed={11} height={isPhone ? 70 : 130} />
        <Ridge behind on={1} seed={17} height={isPhone ? 52 : 92} />
        {isLoading ? (
          <HillSection title="This week" on={2} seed={24} homes={9} last>
            <TaskRowsPlaceholder />
          </HillSection>
        ) : completedItems.length === 0 ? (
          <HillSection title={search ? "No light by that name" : tag ? "Nothing finished with this tag" : "The village is waiting"} on={4} seed={24} homes={9} trees={16} last>
            <p className="max-w-md text-[17px] text-ink-200">
              {search ? "Try another word, or clear the search." : "Everything you finish leaves a light on here."}
            </p>
          </HillSection>
        ) : (
          shownWeeks.map(({ key, title, on, seed }, i) => (
            <HillSection
              key={key}
              title={title}
              count={weeks[key].length}
              on={on}
              seed={seed}
              homes={homesFor(weeks[key].length)}
              lights={weeks[key].length}
              trees={12}
              doing={i === 0 ? "stroll" : undefined}
              last={i === shownWeeks.length - 1}
              data-testid={`finished-${key}`}
            >
              <div className="ds-list max-w-5xl">
                <RowPresence mode="popLayout">
                  {weeks[key].filter((item) => drawn.has(item.id)).map((item) => (
                    <TaskCard
                      key={item.id}
                      task={item.task}
                      priorities={priorities}
                      subtasks={subtaskMap[item.task.id] || []}
                      onToggleDone={handleToggleDone}
                      onEdit={(task) => {
                        setEditingTask(task);
                        setShowForm(true);
                      }}
                      onDelete={(task) => deleteWithUndo(task, { isSubtask: !!task.parent_id })}
                      settled
                      hideMenu
                    />
                  ))}
                </RowPresence>
              </div>
              {list.more && i === shownWeeks.length - 1 && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
            </HillSection>
          ))
        )}
      </div>

      <TaskForm
        open={showForm}
        onOpenChange={(open) => {
          setShowForm(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        existingSubtasks={editingTask ? subtaskMap[editingTask.id] || [] : []}
        onToggleSubtask={(subtask) =>
          updateTask(subtask.id, {
            status: subtask.status === "done" ? "todo" : "done",
            completed_at: subtask.status === "done" ? "" : new Date().toISOString(),
          })
        }
        onDeleteSubtask={(subtask) => deleteWithUndo(subtask, { isSubtask: true })}
        onDelete={(task) => {
          deleteWithUndo(task);
          setEditingTask(null);
        }}
        onSubmit={async (data, subtaskTitles = [], existingId = null) => {
          // Completed only edits existing tasks (autosave upserts by id;
          // editing reset lives in onOpenChange).
          const id = editingTask?.id ?? existingId;
          await updateTask(id, data);
          const existingSubCount = (subtaskMap[id] || []).length;
          for (let index = 0; index < subtaskTitles.length; index += 1) {
            await createTask({ title: subtaskTitles[index], status: "todo", task_type: "one_time", parent_id: id, order: existingSubCount + index });
          }
          return { id };
        }}
      />
    </div>
  );
}
