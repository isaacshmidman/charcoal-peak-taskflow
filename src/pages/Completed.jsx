// @ts-nocheck
/**
 * @file Completed: what was finished, a hill for each week with a window lit
 * for everything on it. This week and last are divided by day, what is older
 * by month, and each row says when it was finished.
 */
import { useMemo, useState } from "react";
import { RowPresence } from "@/components/ui/row-presence";
import { useQuery } from "@tanstack/react-query";
import { useGrowingList } from "@/hooks/useGrowingList";
import { Copy, Trash2 } from "lucide-react";
import { format } from "date-fns/format";
import { apiClient } from "@/api/apiClient";
import { formatDeleteLabel, restoreDeletionSnapshots } from "@/hooks/useDeleteWithUndo";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { useTaskActions } from "@/hooks/useTaskActions";
import { buildCompletedItems, completedAsText, weeksOfCompleted } from "@/lib/completedItems";
import ConfirmDialog from "@/components/ConfirmDialog";
import { SearchEverything, SearchWords } from "@/components/search/Found";
import { usePageSearch } from "@/hooks/usePageSearch";
import { useWeekStart } from "@/lib/device-prefs";
import { count, keptFor } from "@/lib/retention";
import { Button } from "@/components/ui/button";
import PageHeader, { PageSearch } from "@/components/PageHeader";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import TaskCard from "@/components/tasks/TaskCard";
import { cn } from "@/lib/utils";
import TaskForm from "@/components/tasks/TaskForm";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import { excludeExternalEvents } from "@/lib/task-filters";
import { useNavigate } from "react-router-dom";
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

/** The row's date: the day it was finished, with the time and the due date on hover. */
function finishedOn(item) {
  const when = new Date(item.completedAt);
  if (Number.isNaN(when.getTime())) return { label: "", title: "" };
  const day = (date) => format(date, date.getFullYear() === new Date().getFullYear() ? "EEE, MMM d" : "EEE, MMM d, yyyy");
  const due = item.dueDate ? `. It was due ${day(new Date(`${item.dueDate}T00:00:00`))}` : "";
  return { label: day(when), title: `Finished ${day(when)} at ${format(when, "h:mm a")}${due}` };
}

export default function Completed() {
  const navigate = useNavigate();
  // Narrowed to one tag when the navigation's tag link brought us here.
  const tag = useTagFilter();
  const [editingTask, setEditingTask] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
  const [search, setSearch] = usePageSearch();
  const [showSearch, setShowSearch] = useState(false);

  // Keyboard shortcut: "/" opens search (no New task on this page).
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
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

  const actions = useTaskActions();
  const { updateTask, deleteTasks, createTask } = actions;
  const { permanentlyDelete } = useDeletedTasks();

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

  const completedItems = useMemo(() => {
    const items = buildCompletedItems({
      tasks, search, sorts, priorityOrderMap,
      hiddenCalendars, calendarIndexByKey,
    });
    return tag ? items.filter((item) => hasTag(item.task, tag)) : items;
  }, [priorityOrderMap, search, sorts, tasks, hiddenCalendars, calendarIndexByKey, tag]);
  // How many there are with no search on.
  const all = useMemo(() => {
    const items = buildCompletedItems({ tasks, hiddenCalendars });
    return tag ? items.filter((item) => hasTag(item.task, tag)).length : items.length;
  }, [tasks, hiddenCalendars, tag]);

  // By the week each was finished in, by day or month within it, and in the
  // chosen order within that.
  const isPhone = useIsMobile();
  const todayStart = useTodayStart();
  const weekStartsOn = useWeekStart();
  const weeks = useMemo(
    () => weeksOfCompleted(completedItems, { today: todayStart, weekStartsOn, oldestFirst: sorts[0] === "date_asc" }),
    [completedItems, todayStart, weekStartsOn, sorts],
  );
  const inOrder = useMemo(() => [...weeks.this, ...weeks.last, ...weeks.before].flatMap((group) => group.items), [weeks]);
  // Drawn a couple of screens at a time; the rest as the page is scrolled.
  const list = useGrowingList(inOrder);
  const drawn = useMemo(() => new Set(list.shown.map((item) => item.id)), [list.shown]);
  const shownWeeks = WEEKS.filter(({ key }) => weeks[key].some((group) => group.items.some((item) => drawn.has(item.id))));

  // The same tick as everywhere, but here taking it off is what's asked.
  const handleToggleDone = (task) => actions.toggleDone(task);

  const copy = async (groups) => {
    try {
      await navigator.clipboard.writeText(completedAsText(groups));
      showDeleteToast({ label: "Copied" });
    } catch {
      showDeleteToast({ label: "That couldn't be copied" });
    }
  };

  const deleteAll = async () => {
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
        sub={isLoading ? NO_COUNT_YET : search.trim() ? `${completedItems.length} of ${count(all, "task")}` : <>{completedItems.length} completed{tag ? " with this tag" : ""}{completedItems.length && !tag ? ", each a light left on" : ""}</>}
        back={tag ? () => navigate("/Completed") : undefined}
        backLabel="All completed tasks"
        below={<div className="mt-3 flex"><TasksViewSwitch className="flex-1 sm:flex-none" /></div>}
      >
        <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} placeholder="Search finished tasks" />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="completed" />
        {completedItems.length > 0 && !tag && (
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
        )}
      </PageHeader>

      <ConfirmDialog
        open={showDeleteAllDialog}
        onOpenChange={setShowDeleteAllDialog}
        title="Delete all completed tasks?"
        confirm="Delete all"
        danger
        onConfirm={deleteAll}
      >
        {search.trim()
          ? `${count(completedItems.length, "task")}, only what your search found.`
          : `${count(completedItems.length, "finished task")}.`}{" "}
        {completedItems.length === 1 ? "It waits" : "They wait"} in Recently deleted for {keptFor()}.
      </ConfirmDialog>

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
            <SearchEverything words={search} />
          </HillSection>
        ) : (
          <SearchWords words={search}>
            {shownWeeks.map(({ key, title, on, seed }, i) => {
              const lit = weeks[key].reduce((n, group) => n + group.items.length, 0);
              return (
                <HillSection
                  key={key}
                  title={title}
                  count={lit}
                  on={on}
                  seed={seed}
                  homes={homesFor(lit)}
                  lights={lit}
                  trees={12}
                  doing={i === 0 ? "stroll" : undefined}
                  last={i === shownWeeks.length - 1}
                  data-testid={`finished-${key}`}
                  aside={(
                    <Button type="button" variant="outline" size="sm" className="h-8" aria-label={`Copy ${title.toLowerCase()} as text`} onClick={() => copy(weeks[key])}>
                      <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Copy as text
                    </Button>
                  )}
                >
                  {weeks[key].filter((group) => group.items.some((item) => drawn.has(item.id))).map((group, index) => (
                    <div key={group.key}>
                      <h3 className={cn("pb-0.5 text-[13px] font-medium text-ink-600 dark:text-ink-300", index > 0 && "pt-3")}>{group.title}</h3>
                      <div className="ds-list max-w-5xl">
                        <RowPresence mode="popLayout">
                          {group.items.filter((item) => drawn.has(item.id)).map((item) => (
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
                              onDelete={actions.remove}
                              finished={finishedOn(item)}
                              settled
                              hideMenu
                            />
                          ))}
                        </RowPresence>
                      </div>
                    </div>
                  ))}
                  {list.more && i === shownWeeks.length - 1 && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
                </HillSection>
              );
            })}
          </SearchWords>
        )}
      </div>

      {actions.dialogs}
      <TaskForm
        open={showForm}
        onOpenChange={(open) => {
          setShowForm(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        existingSubtasks={editingTask ? subtaskMap[editingTask.id] || [] : []}
        onToggleSubtask={actions.toggleDone}
        onDeleteSubtask={(subtask) => actions.deleteWithUndo(subtask, { isSubtask: true })}
        onDelete={(task) => {
          actions.remove(task);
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
