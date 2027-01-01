// @ts-nocheck
/**
 * @file Calendar page shell. Owns queries (tasks + priorities), top-
 * level state (view, anchorDate, sorts, form open/edit state),
 * navigation helpers (prev / next / today), and composes:
 *   - CalendarToolbar (header + view switcher + nav arrows)
 *   - useCalendarFilters (visibility + search + sort)
 *   - useCalendarDnd (DragOverlay + drop handlers)
 *   - The four view components (Day / Week / Month / Year)
 *   - TaskForm + RecurringDeleteDialog modals
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useTaskActions } from "@/hooks/useTaskActions";
import { useDeleteWithUndo, formatDeleteLabel } from "@/hooks/useDeleteWithUndo";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { cantMoveMessage, describeMove, moveChanges, nudgePatch } from "@/lib/calendar-move";
import RecurringDeleteDialog from "@/components/tasks/RecurringDeleteDialog";
import { DndContext, DragOverlay, pointerWithin } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { addWeeks } from "date-fns/addWeeks";
import { addYears } from "date-fns/addYears";
import { format } from "date-fns/format";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { isSameDay } from "date-fns/isSameDay";
import { isSameMonth } from "date-fns/isSameMonth";
import { isSameYear } from "date-fns/isSameYear";
import { isWithinInterval } from "date-fns/isWithinInterval";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfYear } from "date-fns/startOfYear";
import TaskForm from "@/components/tasks/TaskForm";
import { formatSlotTime, timeRangeLabel } from "@/components/calendar/useEmptySlotClick";
import MonthCalendar from "@/components/calendar/MonthCalendar";
import DayView from "@/components/calendar/DayView";
import WeekView from "@/components/calendar/WeekView";
import YearView from "@/components/calendar/YearView";
import MiniMiniTaskCard from "@/components/calendar/MiniMiniTaskCard";
import MonthPicker from "@/components/calendar/MonthPicker";
import { ChipActions } from "@/components/calendar/ChipActions";
import { useSwipe } from "@/components/calendar/useSwipe";
import { minutesToTaskTime, nextQuarterHour } from "@/lib/sort-helpers";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { useWeekStart } from "@/lib/device-prefs";
import { weekRange } from "@/lib/week";
import { timedOnDay } from "@/lib/calendar-layout";
import { isReadOnlyTask } from "@/lib/task-filters";
import { integrationNotices, providerLabel } from "@/lib/integrationNotices";
import { settingsPath } from "@/lib/settings-sections";
import { useTodayStart } from "@/hooks/useTodayStart";
import { useIntegrationsConnected, useIntegrations } from "@/hooks/useIntegrations";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import CalendarToolbar from "./CalendarToolbar.jsx";
import { useCalendarFilters } from "./useCalendarFilters.js";
import { useCalendarDnd } from "./useCalendarDnd.js";
import "./print.css";

const VIEWS = ["day", "week", "month", "year"];
const TIMEZONE_KEY = "calendar_timezone";
const GONE = "That task isn’t here any more";

/** A day from the address, or null when it isn't a real one. */
function parseDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = fromDateStr(value);
  return toDateStr(date) === value ? date : null;
}

/** The view chosen in Settings, "month" when none is. */
function usualView() {
  try {
    const configured = localStorage.getItem("defaultCalendarView");
    return VIEWS.includes(configured) ? configured : "month";
  } catch {
    return "month";
  }
}

/** The zone this was last looked at in, if it is another than now: its city. */
function newPlace(timezone) {
  try {
    const last = localStorage.getItem(TIMEZONE_KEY);
    return last && timezone && last !== timezone ? timezone.split("/").pop().replaceAll("_", " ") : "";
  } catch {
    return "";
  }
}

export default function Calendar() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const online = useOnlineStatus();
  const todayStart = useTodayStart();
  const weekStartsOn = useWeekStart();
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formDefaultDueDate, setFormDefaultDueDate] = useState(null);
  const [formDefaultTimeStart, setFormDefaultTimeStart] = useState(null);
  const [formDefaultTimeEnd, setFormDefaultTimeEnd] = useState(null);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  // The view and the day live in the address, so reload, a shared link and
  // Back keep them. No day there means today. `date` is what older links say.
  const view = VIEWS.includes(params.get("view")) ? params.get("view") : usualView();
  const dayParam = params.get("day") || params.get("date");
  const anchorDate = useMemo(() => parseDay(dayParam) || todayStart, [dayParam, todayStart]);

  // Going deeper (a day of a month, a month of the year) is a step that Back
  // returns from (`push`); looking around takes the current step's place.
  const show = useCallback((nextView, date, { push = false } = {}) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("view", nextView);
      next.delete("date");
      next.delete("task");
      if (date && !isSameDay(date, new Date())) next.set("day", toDateStr(date));
      else next.delete("day");
      return next;
    }, { replace: !push });
  }, [setParams]);

  const [sorts, setSorts] = useState(() => {
    try {
      const saved = localStorage.getItem("sorts_calendar");
      const parsed = saved ? JSON.parse(saved).filter(Boolean) : null;
      return parsed?.length ? parsed : ["uncompleted_first", "priority_asc"];
    } catch {
      return ["uncompleted_first", "priority_asc"];
    }
  });
  const handleSortsChange = (next) => {
    setSorts(next);
    localStorage.setItem("sorts_calendar", JSON.stringify(next));
  };

  const handleViewChange = (v) => show(v, anchorDate);

  const { createTask, updateTask, deleteTask, skipRecurringTask } = useOfflineMutation();
  const deleteWithUndo = useDeleteWithUndo(deleteTask, createTask);
  // Calendar-page-local "are you sure (and which scope)?" prompt for
  // recurring deletes. Mirrors Today/Active/Groupings — without it, hitting
  // the trash on a recurring task in the Calendar nav skipped the dialog
  // and just deleted the entire series silently.
  const [recurringDeleteTask, setRecurringDeleteTask] = useState(null);
  const handleDelete = (task) => {
    if (task.task_type === "recurring" && !task.parent_id) {
      setRecurringDeleteTask(task);
    } else {
      deleteWithUndo(task, { isSubtask: !!task.parent_id });
    }
  };

  const { data: tasks = [], isSuccess: tasksLoaded, refetch: refetchTasks } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });
  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  // A link to one task (`?task=`, from a reminder or from Files) opens it
  // over the calendar, then leaves the address so a reload doesn't again.
  const linked = params.get("task");
  useEffect(() => {
    if (!linked) return undefined;
    let gone = false;
    const settle = (task) => {
      if (task) {
        setEditingTask(task);
        setFormDefaultDueDate(null);
        setFormDefaultTimeStart(null);
        setShowForm(true);
      } else {
        showDeleteToast({
          label: GONE,
          action: { label: "Recently deleted", run: () => navigate("/RecentlyDeleted") },
          hideUndo: true,
          duration: 8000,
        });
      }
      setParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("task");
        return next;
      }, { replace: true });
    };
    const find = (list) => list?.find((task) => String(task.id) === linked);
    const here = find(tasks);
    if (here) {
      settle(here);
      return undefined;
    }
    // Not among what was kept: only the server can say it is gone.
    refetchTasks().then(({ data, isError }) => {
      if (!gone && !isError && (find(data) || navigator.onLine)) settle(find(data));
    });
    return () => { gone = true; };
  }, [linked, tasks, refetchTasks, navigate, setParams]);

  const subtaskMap = useMemo(() => {
    const map = {};
    for (const task of tasks) {
      if (!task.parent_id) continue;
      if (!map[task.parent_id]) map[task.parent_id] = [];
      map[task.parent_id].push(task);
    }
    Object.values(map).forEach((items) => {
      items.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    });
    return map;
  }, [tasks]);

  const priorityOrderMap = useMemo(() => {
    const map = {};
    priorities.forEach((p) => { map[p.id] = p.order; });
    return map;
  }, [priorities]);

  // The same tick as everywhere: it says so, and can be taken back.
  const { toggleDone: handleToggleDone } = useTaskActions();

  const handleTaskClick = (task) => {
    setEditingTask(task);
    setFormDefaultDueDate(null);
    setShowForm(true);
  };

  // Every drag, drop and resize lands here. Only fields that actually
  // change are written, and the toast's Undo (or `z`) puts exactly those
  // back — a move is one click from reversed, like a delete.
  const moveTask = (task, patch) => {
    const { before, after } = moveChanges(task, patch);
    if (!Object.keys(after).length) return false;
    updateTask(task.id, after);
    showDeleteToast({
      label: describeMove(task, after),
      onUndo: () => updateTask(task.id, before),
    });
    return true;
  };

  const {
    hiddenCalendars,
    setHiddenCalendars,
    calendarsList,
    filteredTasks,
    scopedCount,
    scopedEvents,
  } = useCalendarFilters({ tasks, view, anchorDate, search, sorts, priorityOrderMap, weekStartsOn });

  const {
    sensors,
    activeTask,
    overlayWidth,
    dropPreview,
    handleDragStart,
    handleDragOver,
    handleDragMove,
    handleDragEnd,
    handleDragCancel,
  } = useCalendarDnd({ onMove: moveTask });

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return "";
    }
  }, []);
  // Said once: the zone is kept as soon as it has been seen.
  const [movedTo] = useState(() => newPlace(timezone));
  useEffect(() => {
    try {
      if (timezone) localStorage.setItem(TIMEZONE_KEY, timezone);
    } catch { /* storage refused: nothing to compare with next time */ }
  }, [timezone]);

  const week = weekRange(anchorDate, weekStartsOn);
  const step = (dir) => {
    const by = { day: addDays, week: addWeeks, month: addMonths, year: addYears }[view];
    show(view, by(anchorDate, dir));
  };
  const goPrev = () => step(-1);
  const goNext = () => step(1);
  const sameAs = (date) => {
    if (view === "day") return isSameDay(date, anchorDate);
    if (view === "week") return isWithinInterval(date, week);
    if (view === "month") return isSameMonth(date, anchorDate);
    return isSameYear(date, anchorDate);
  };
  const todayInView = sameAs(todayStart);
  const bodyRef = useRef(null);
  const goToday = () => {
    if (!todayInView) {
      show(view, todayStart);
      return;
    }
    // Already there: point at it, once.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const marks = view === "day"
      ? document.querySelectorAll('[data-testid="calendar-range"]')
      : bodyRef.current?.querySelectorAll("[data-today-number]");
    marks?.forEach((mark) => mark.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 500 }));
  };
  const swipe = useSwipe((dir) => { if (!activeTask) step(dir); });

  const rangeText = () => {
    if (view === "day") return format(anchorDate, isSameYear(anchorDate, todayStart) ? "EEEE, MMMM d" : "EEEE, MMMM d, yyyy");
    if (view === "week") return `${format(week.start, "MMM d")} – ${format(week.end, "MMM d, yyyy")}`;
    return format(anchorDate, "yyyy");
  };
  const rangeLabel = view === "month"
    ? <MonthPicker value={anchorDate} onPick={(month) => show("month", month)} />
    : <span className="truncate" data-testid="calendar-range">{rangeText()}</span>;

  const integrationsConnected = useIntegrationsConnected();
  const { integrations, sync, syncing, refetch: refetchIntegrations } = useIntegrations();
  // Show sync UI for the most recent active integration (almost always 1 today).
  const activeIntegration = useMemo(
    () => (integrations || []).find((i) => i.status === "active") || null,
    [integrations]
  );
  const lastSyncedLabel = useMemo(() => {
    if (!activeIntegration?.last_synced_at) return "Never synced";
    try {
      return `Synced ${formatDistanceToNow(new Date(activeIntegration.last_synced_at), { addSuffix: true })}`;
    } catch {
      return "Synced recently";
    }
  }, [activeIntegration?.last_synced_at]);
  const handleSyncNow = async () => {
    if (!activeIntegration || !online) return;
    let failed = false;
    try {
      await sync(activeIntegration.id);
    } catch {
      failed = true;
    }
    // The server says a sync went through even when one of its calendars
    // didn't, so ask what it wrote down.
    const { data } = (await refetchIntegrations()) || {};
    const after = data?.find((i) => i.id === activeIntegration.id);
    const problem = after && integrationNotices(after).find((notice) => notice.kind !== "held");
    showDeleteToast({
      label: problem?.text
        || (failed ? "The sync didn’t go through. Try again in a minute." : "Your calendars are up to date"),
      hideUndo: true,
      duration: problem || failed ? 8000 : 4000,
    });
  };
  const broken = (integrations || []).find((i) => integrationNotices(i).some((notice) => notice.kind === "reconnect"));
  const reconnect = broken && {
    name: providerLabel(broken.provider),
    to: settingsPath("calendars"),
  };

  const openDay = (dateStr) => show("day", fromDateStr(dateStr), { push: true });

  // Clicking empty time (or an all-day area) in Day/Week: a new task on
  // that day, at that time — or all-day when minutes is null. A stretch
  // drawn by dragging brings its end too.
  const openNewTaskAt = (dateStr, minutes, endMinutes = null) => {
    setEditingTask(null);
    setFormDefaultDueDate(dateStr);
    setFormDefaultTimeStart(minutes == null ? null : formatSlotTime(minutes));
    setFormDefaultTimeEnd(endMinutes == null ? null : minutesToTaskTime(endMinutes));
    setShowForm(true);
  };

  // Dragging an event's bottom edge in Day/Week: a new end time.
  const handleResizeEnd = (task, endMinutes) => {
    moveTask(task, { task_end_time: minutesToTaskTime(endMinutes) });
  };

  // Alt and an arrow on a chip: the same move, message and Undo as a drag.
  const nudge = (task, by) => {
    if (isReadOnlyTask(task)) {
      showDeleteToast({ label: cantMoveMessage(task), hideUndo: true });
      return;
    }
    const patch = nudgePatch(task, by);
    if (!moveTask(task, patch)) return;
    // Follow it off the page it was on, and keep hold of it.
    if (patch.due_date && view !== "year" && !sameAs(fromDateStr(patch.due_date))) show(view, fromDateStr(patch.due_date));
    setTimeout(() => document.querySelector(`[data-chip="${task.id}"]`)?.focus(), 60);
  };

  const openNewTask = () => {
    const today = todayStart;
    let defaultDate;
    if (view === "day") {
      defaultDate = anchorDate;
    } else if (view === "week") {
      defaultDate = todayInView ? today : week.start;
    } else if (view === "month") {
      defaultDate = todayInView ? today : startOfMonth(anchorDate);
    } else {
      defaultDate = todayInView ? today : startOfYear(anchorDate);
    }
    setEditingTask(null);
    setFormDefaultDueDate(toDateStr(defaultDate));
    setFormDefaultTimeEnd(null);
    if (view === "day" || view === "week") {
      setFormDefaultTimeStart(nextQuarterHour());
    } else {
      setFormDefaultTimeStart(null);
    }
    setShowForm(true);
  };

  // Only once the answer is in, and only when nothing at all is on the day.
  const free = useMemo(() => {
    if (view !== "day" || !tasksLoaded) return false;
    const day = toDateStr(anchorDate);
    return !tasks.some((t) => !t.parent_id && t.due_date === day) && !timedOnDay(tasks, day).fromNightBefore.length;
  }, [view, tasksLoaded, tasks, anchorDate]);

  // Keyboard shortcuts (parsed centrally in useGlobalShortcuts; the
  // calendar-* events only fire while this route is active).
  useShortcutEvent(SHORTCUT_EVENTS.newTask, openNewTask);
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));
  useShortcutEvent(SHORTCUT_EVENTS.calendarView, (v) => handleViewChange(v));
  useShortcutEvent(SHORTCUT_EVENTS.calendarToday, goToday);
  useShortcutEvent(SHORTCUT_EVENTS.calendarStep, (dir) => (dir === -1 ? goPrev() : goNext()));
  useShortcutEvent(SHORTCUT_EVENTS.calendarSync, handleSyncNow);

  // The DndContext takes in the header too: a task can be held over its arrows.
  return (
    <div className="flex flex-1 flex-col" data-calendar-page="">
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
      <CalendarToolbar
        view={view}
        onViewChange={handleViewChange}
        rangeLabel={rangeLabel}
        todayInView={todayInView}
        reconnect={reconnect}
        scopedCount={scopedCount}
        scopedEvents={scopedEvents}
        search={search}
        setSearch={setSearch}
        showSearch={showSearch}
        setShowSearch={setShowSearch}
        sorts={sorts}
        onSortsChange={handleSortsChange}
        calendarsList={calendarsList}
        hiddenCalendars={hiddenCalendars}
        onHiddenCalendarsChange={setHiddenCalendars}
        activeIntegration={activeIntegration}
        online={online}
        syncing={syncing}
        lastSyncedLabel={lastSyncedLabel}
        onSyncNow={handleSyncNow}
        onPrev={goPrev}
        onNext={goNext}
        onToday={goToday}
      />

      <h2 className="hidden pb-2 text-xl font-semibold print:block">
        {view === "month" ? format(anchorDate, "MMMM yyyy") : rangeText()}
      </h2>

      {/* View body. Dropping on an hour column sets the day and time; on an
          all-day strip, makes it all-day; on a month cell, moves the date. */}
      <ChipActions.Provider value={nudge}>
      <div ref={bodyRef} {...swipe} className="flex flex-1 flex-col [touch-action:pan-y_pinch-zoom]">
        {view === "day" && (
          <DayView
            anchorDate={anchorDate}
            tasks={filteredTasks}
            priorities={priorities}
            onTaskClick={handleTaskClick}
            onToggleDone={handleToggleDone}
            onCreateAt={openNewTaskAt}
            dropPreview={dropPreview}
            onResizeEnd={handleResizeEnd}
            onDrawAt={openNewTaskAt}
            free={free}
          />
        )}
        {view === "week" && (
          <WeekView
            anchorDate={anchorDate}
            tasks={filteredTasks}
            priorities={priorities}
            onTaskClick={handleTaskClick}
            onToggleDone={handleToggleDone}
            onDayClick={openDay}
            onCreateAt={openNewTaskAt}
            onDrawAt={openNewTaskAt}
            dropPreview={dropPreview}
            onResizeEnd={handleResizeEnd}
          />
        )}
        {view === "month" && (
          <MonthCalendar
            anchorDate={anchorDate}
            tasks={filteredTasks}
            priorities={priorities}
            onTaskClick={handleTaskClick}
            onToggleDone={handleToggleDone}
            onDayEmptyClick={openDay}
            onOpenDay={openDay}
            onNewOn={(dateStr) => openNewTaskAt(dateStr, null)}
          />
        )}
        {view === "year" && (
          <YearView
            anchorDate={anchorDate}
            tasks={filteredTasks}
            onDayClick={openDay}
            onMonthClick={(month) => show("month", month, { push: true })}
          />
        )}
      </div>
      </ChipActions.Provider>

        {/* Portalled to <body>. Rendered in place, the overlay's fixed-position
            wrapper was a child of this page's space-y-4 container and picked
            up its margin-top: 16px — so every dragged card floated 16px
            below the pointer, and a Day/Week drop landed ~20 minutes later
            than where it was picked up relative to. */}
        {createPortal(
        <DragOverlay>
          {activeTask ? (
            <div
              className="relative ring-2 ring-ink-900 dark:ring-ink-100 bg-surface-card shadow-lg rounded-md transition-[width] duration-150 ease-out origin-center"
              style={overlayWidth ? { width: overlayWidth } : undefined}
            >
              {/* Over an hour column: the time it will land at, riding on
                  the card so it's never hidden (the grid outline shows the
                  slot and duration). */}
              {dropPreview && (
                <div
                  data-testid="calendar-drop-time"
                  className="pointer-events-none absolute bottom-full left-0 mb-1 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow"
                >
                  {timeRangeLabel(dropPreview.start, dropPreview.end)}
                </div>
              )}
              <MiniMiniTaskCard
                task={activeTask}
                priorities={priorities}
                onClick={() => {}}
              />
            </div>
          ) : null}
        </DragOverlay>,
        document.body
        )}
      </DndContext>

      {/* Under the calendar, out of the way: the time zone, and — until a
          calendar is connected — where to connect one. That used to sit in
          the header, where it pushed the buttons around as it came and went. */}
      <div data-print-hide="" className="mt-auto flex justify-center pt-3 max-sm:pb-[5.25rem] sm:pb-3">
      <p className="max-w-full truncate rounded-full px-3 py-0.5 text-xs text-ink-700 [background:color-mix(in_srgb,var(--surface-page)_82%,transparent)] dark:text-ink-300">
        {movedTo ? <span role="status">Now in {movedTo} time. Tasks keep their hours.</span> : timezone && <>Time zone: {timezone}</>}
        {timezone && !integrationsConnected && " · "}
        {!integrationsConnected && (
          <Link
            to={settingsPath("calendars")}
            className="underline underline-offset-2 hover:text-ink-600 dark:hover:text-ink-300"
          >
            Connect <span className="max-sm:hidden">Google or Apple Calendar</span><span className="sm:hidden">a calendar</span>
          </Link>
        )}
      </p>
      </div>

      <TaskForm
        open={showForm}
        onOpenChange={(o) => {
          setShowForm(o);
          if (!o) {
            setEditingTask(null);
            setFormDefaultDueDate(null);
            setFormDefaultTimeStart(null);
            setFormDefaultTimeEnd(null);
          }
        }}
        task={editingTask}
        defaultDueDate={formDefaultDueDate}
        defaultTaskTime={formDefaultTimeStart}
        // A drawn stretch ends where it was let go, not an hour on.
        initialDraft={formDefaultTimeEnd ? { task_end_time: formDefaultTimeEnd } : undefined}
        existingSubtasks={editingTask ? (subtaskMap[editingTask.id] || []) : []}
        onToggleSubtask={handleToggleDone}
        onDeleteSubtask={(sub) => deleteWithUndo(sub, { isSubtask: true })}
        onDelete={handleDelete}
        onSubmit={async (data, subtaskTitles = [], existingId = null) => {
          // Upsert for autosave (editing reset lives in onOpenChange).
          const id = editingTask?.id ?? existingId;
          if (id) {
            await updateTask(id, data);
            const existingSubCount = (subtaskMap[id] || []).length;
            for (let i = 0; i < subtaskTitles.length; i++) {
              await createTask({
                title: subtaskTitles[i],
                status: "todo",
                task_type: "one_time",
                parent_id: id,
                order: existingSubCount + i,
              });
            }
            return { id };
          }
          const created = await createTask(data);
          for (let i = 0; i < subtaskTitles.length; i++) {
            await createTask({
              title: subtaskTitles[i],
              status: "todo",
              task_type: "one_time",
              parent_id: created.id,
              order: i,
            });
          }
          return created;
        }}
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
