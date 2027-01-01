// @ts-nocheck
/**
 * @file Calendar page shell. Owns queries (tasks + priorities), top-
 * level state (view, anchorDate, sorts, form open/edit state),
 * navigation helpers (prev / next / today), and composes:
 *   - CalendarToolbar (header + view switcher + nav arrows)
 *   - useCalendarFilters (visibility + search + sort)
 *   - useCalendarDnd (DragOverlay + drop handlers) and useEdgeTurn
 *   - The four view components (Day / Week / Month / Year)
 *   - TaskForm + RecurringDeleteDialog modals
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useTaskActions } from "@/hooks/useTaskActions";
import { useDeleteWithUndo, formatDeleteLabel } from "@/hooks/useDeleteWithUndo";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { sayGone } from "@/lib/gone-link";
import { copyFields, describeMove, friendlyDate, moveChanges, nudgePatch, quoted } from "@/lib/calendar-move";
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
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import TaskForm from "@/components/tasks/TaskForm";
import { formatSlotTime, timeRangeLabel } from "@/components/calendar/useEmptySlotClick";
import MonthCalendar from "@/components/calendar/MonthCalendar";
import DayView from "@/components/calendar/DayView";
import WeekView from "@/components/calendar/WeekView";
import YearView from "@/components/calendar/YearView";
import MiniMiniTaskCard from "@/components/calendar/MiniMiniTaskCard";
import MonthPicker from "@/components/calendar/MonthPicker";
import { ChipActions, ChipPress, ChosenBlock } from "@/components/calendar/ChipActions";
import ChipCard from "@/components/calendar/ChipCard";
import QuickLine from "@/components/tasks/QuickLine";
import RowMenu from "@/components/tasks/TaskCard/RowMenu";
import { useRowMenu } from "@/components/tasks/TaskCard/useRowMenu";
import { refuseMove } from "@/components/calendar/refuseMove";
import { zoomHours } from "@/components/calendar/hours";
import { useMedia } from "@/hooks/useMedia";
import { useSwipe } from "@/components/calendar/useSwipe";
import { minutesToTaskTime, nextQuarterHour } from "@/lib/sort-helpers";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { readPref, usePref, useWeekStart } from "@/lib/device-prefs";
import { sayMinutes } from "@/lib/clock";
import { isShownDay, shownDays, stepShownDays, weekRange } from "@/lib/week";
import { useIsMobile } from "@/hooks/use-mobile";
import { timedOnDay } from "@/lib/calendar-layout";
import { isReadOnlyTask } from "@/lib/task-filters";
import { integrationNotices, providerLabel } from "@/lib/integrationNotices";
import { settingsPath } from "@/lib/settings-sections";
import { useTodayStart } from "@/hooks/useTodayStart";
import { useIntegrationsConnected, useIntegrations } from "@/hooks/useIntegrations";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS, isModalOpen, isTypingTarget } from "@/lib/shortcuts";
import CalendarToolbar from "./CalendarToolbar.jsx";
import { useCalendarFilters } from "./useCalendarFilters.js";
import { useCalendarDnd } from "./useCalendarDnd.js";
import { useEdgeTurn } from "./useEdgeTurn.js";
import SearchMatches, { useSearchMatches } from "./SearchMatches.jsx";
import "./print.css";

const VIEWS = ["day", "week", "month", "year"];
const TIMEZONE_KEY = "calendar_timezone";
const HIDDEN_TAGS_KEY = "calendar_hidden_tags";
const HIDE_UNTAGGED_KEY = "calendar_hide_untagged";
/** How many days of a week a phone held upright has room to read. */
const PHONE_DAYS = 3;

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

/** The tags hidden from the calendar on this device. */
function readHiddenTags() {
  try {
    const kept = JSON.parse(localStorage.getItem(HIDDEN_TAGS_KEY) || "[]");
    return new Set(Array.isArray(kept) ? kept : []);
  } catch {
    return new Set();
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
  const [params, setParams] = useSearchParams();
  const online = useOnlineStatus();
  const todayStart = useTodayStart();
  const weekStartsOn = useWeekStart();
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formDefaultDueDate, setFormDefaultDueDate] = useState(null);
  const [formDefaultTimeStart, setFormDefaultTimeStart] = useState(null);
  const [formDefaultTimeEnd, setFormDefaultTimeEnd] = useState(null);
  // The calendars an event that was drawn once is on, for its details.
  const [editingCalendars, setEditingCalendars] = useState(null);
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

  const [hiddenTags, setHiddenTags] = useState(readHiddenTags);
  const handleHiddenTagsChange = (next) => {
    setHiddenTags(next);
    try {
      localStorage.setItem(HIDDEN_TAGS_KEY, JSON.stringify([...next]));
    } catch { /* storage refused: they stay hidden until the page closes */ }
  };
  // Set by "Only" on a tag, which the untagged are not.
  const [hideUntagged, setHideUntagged] = useState(() => {
    try {
      return localStorage.getItem(HIDE_UNTAGGED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const handleHideUntaggedChange = (next) => {
    setHideUntagged(next);
    try {
      if (next) localStorage.setItem(HIDE_UNTAGGED_KEY, "1");
      else localStorage.removeItem(HIDE_UNTAGGED_KEY);
    } catch { /* storage refused: it holds until the page closes */ }
  };
  // The year's peaks are made of what was finished, so there it always counts.
  const hideDone = usePref("calendarDone") === "hidden";
  // Hours are written by this choice (lib/clock.js); redraw when it changes.
  usePref("clock");
  const phoneUpright = useMedia("(max-width: 639px) and (orientation: portrait)");
  const weekDays = phoneUpright ? PHONE_DAYS : 7;
  const weekendPref = usePref("weekends") === "shown";
  const phone = useIsMobile();
  // The weekend a search has gone to is shown while it is there.
  const [foundWeekend, setFoundWeekend] = useState("");
  const weekends = weekendPref || Boolean(search.trim() && foundWeekend === toDateStr(anchorDate));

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
        sayGone("task", linked);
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
  }, [linked, tasks, refetchTasks, setParams]);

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

  const handleTaskClick = (drawn) => {
    // `also_in` is only for drawing; the form gets the task as it is kept.
    const { also_in: calendars, ...task } = drawn;
    setEditingCalendars(calendars || null);
    setEditingTask(task);
    setFormDefaultDueDate(null);
    setShowForm(true);
  };

  // Every drag, drop and resize lands here. Only fields that actually
  // change are written, and the toast's Undo (or `z`) puts exactly those
  // back — a move is one click from reversed, like a delete.
  const moveTask = (task, patch, say) => {
    const { before, after } = moveChanges(task, patch);
    if (!Object.keys(after).length) return false;
    updateTask(task.id, after);
    showDeleteToast({
      label: say ? say(after) : describeMove(task, after),
      undone: `“${task.title || "Untitled"}” is back where it was`,
      onUndo: () => updateTask(task.id, before),
      onRedo: () => updateTask(task.id, after),
    });
    return true;
  };

  // Dropped with Alt held: the first stays, and a copy (with its subtasks)
  // goes where it was let go. Undo takes the copy away again.
  const copyTask = async (task, patch) => {
    if (!Object.keys(moveChanges(task, patch).after).length) return;
    const made = [await createTask(copyFields(task, patch))];
    const parts = subtaskMap[task.id] || [];
    for (let order = 0; order < parts.length; order++) {
      made.push(await createTask(copyFields(parts[order], { parent_id: made[0].id, order })));
    }
    showDeleteToast({
      label: `Copied ${quoted(task)} to ${friendlyDate(patch.due_date || task.due_date)}`,
      undone: "The copy is gone",
      onUndo: () => Promise.all([...made].reverse().map((copy) => deleteTask(copy.id))),
    });
  };

  // A block a finger has chosen, which shows handles at its ends. Pressing
  // anywhere else, or Escape, lets it go.
  const [chosenBlock, setChosenBlock] = useState(null);
  const choice = useMemo(() => ({ id: chosenBlock, choose: setChosenBlock }), [chosenBlock]);
  useEffect(() => {
    if (!chosenBlock) return undefined;
    const elsewhere = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !e.target.closest?.("[data-chosen-block]")) setChosenBlock(null);
    };
    document.addEventListener("pointerdown", elsewhere, true);
    document.addEventListener("keydown", elsewhere);
    return () => {
      document.removeEventListener("pointerdown", elsewhere, true);
      document.removeEventListener("keydown", elsewhere);
    };
  }, [chosenBlock]);

  const {
    hiddenCalendars,
    setHiddenCalendars,
    calendarsList,
    filteredTasks,
    scopedCount,
    scopedEvents,
  } = useCalendarFilters({
    tasks, view, anchorDate, search, sorts, priorityOrderMap, weekStartsOn,
    hiddenTags, hideDone: hideDone && view !== "year", weekDays, mergeSame: true, weekends, hideUntagged,
  });

  // The tags on anything, and any still hidden, so it can be brought back.
  const tags = useMemo(() => {
    const all = new Set(hiddenTags);
    for (const task of tasks) if (!task.parent_id) for (const tag of task.tags || []) all.add(tag);
    return [...all].sort((a, b) => a.localeCompare(b));
  }, [tasks, hiddenTags]);

  const {
    sensors,
    activeTask,
    copying,
    overlayWidth,
    dropPreview,
    handleDragStart,
    handleDragOver,
    handleDragMove,
    handleDragEnd,
    handleDragCancel,
  } = useCalendarDnd({ onMove: (task, patch, how) => (how?.copy ? copyTask(task, patch) : moveTask(task, patch)) });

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

  // A whole week, or the few days from the one looked at that a phone shows.
  // `days` are the ones on screen; `week` is the stretch that counts as here.
  const week = weekDays < 7
    ? { start: anchorDate, end: shownDays(anchorDate, weekDays, weekends).at(-1) }
    : weekRange(anchorDate, weekStartsOn);
  const days = weekDays < 7
    ? shownDays(anchorDate, weekDays, weekends)
    : Array.from({ length: 7 }, (_, i) => addDays(week.start, i)).filter((day) => isShownDay(day, weekends));
  const stepDays = (by) => stepShownDays(days[0], by, weekends);
  const step = (dir) => {
    if (view === "week" && weekDays < 7) {
      show(view, stepDays(dir * weekDays));
      return;
    }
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
  // On a phone's week a swipe goes on by days: as many as the finger crossed.
  const swipe = useSwipe((dir, distance) => {
    if (activeTask) return;
    if (view !== "week" || weekDays === 7) {
      step(dir);
      return;
    }
    const column = (bodyRef.current?.clientWidth || window.innerWidth) / weekDays;
    show(view, stepDays(dir * Math.min(weekDays, Math.max(1, Math.round(distance / column)))));
  });
  const hours = view === "day" || view === "week";
  const edge = useEdgeTurn({
    active: Boolean(activeTask) && hours,
    area: () => bodyRef.current?.firstElementChild,
    // A week turns by a week, or by a day where only a few are on show.
    onTurn: (dir) => (view === "week" && weekDays < 7 ? show(view, stepDays(dir)) : step(dir)),
  });

  // + and - make the hours taller or shorter.
  useEffect(() => {
    if (!hours) return undefined;
    const zoom = (e) => {
      const by = { "+": 1, "=": 1, "-": -1, _: -1 }[e.key];
      if (!by || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
      if (readPref("singleKeys") === "off" || isTypingTarget(e.target) || isModalOpen()) return;
      e.preventDefault();
      zoomHours(by);
    };
    window.addEventListener("keydown", zoom);
    return () => window.removeEventListener("keydown", zoom);
  }, [hours]);

  const rangeText = () => {
    if (view === "day") return format(anchorDate, isSameYear(anchorDate, todayStart) ? "EEEE, MMMM d" : "EEEE, MMMM d, yyyy");
    if (view === "week") return `${format(days[0], "MMM d")} – ${format(days.at(-1), "MMM d, yyyy")}`;
    return format(anchorDate, "yyyy");
  };
  const rangeLabel = view === "month"
    ? <MonthPicker value={anchorDate} onPick={(month) => show("month", month)} />
    : <span className="truncate" data-testid="calendar-range">{rangeText()}</span>;

  // What the header's count is of.
  const otherYear = isSameYear(anchorDate, todayStart) ? "" : `, ${format(anchorDate, "yyyy")}`;
  const scopedWhen = () => {
    if (view === "day") return isSameDay(anchorDate, todayStart) ? "today" : `on ${format(anchorDate, "EEE, MMM d")}${otherYear}`;
    if (view === "week") {
      if (weekDays < 7) return `in these ${weekDays} days`;
      return todayInView ? "this week" : "that week";
    }
    if (view === "month") return `in ${format(anchorDate, "MMMM")}${otherYear.replace(",", "")}`;
    return `in ${format(anchorDate, "yyyy")}`;
  };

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

  // The handle at the top of a chosen block: a new start, the end kept.
  const handleResizeStart = (task, startMinutes, endMinutes) => {
    const end = task.task_end_time ? {} : { task_end_time: minutesToTaskTime(Math.min(24 * 60 - 1, endMinutes)) };
    moveTask(task, { task_time: minutesToTaskTime(startMinutes), ...end }, () => `${quoted(task)} now starts ${sayMinutes(startMinutes)}`);
  };

  // Alt and an arrow on a chip: the same move, message and Undo as a drag.
  const nudge = (task, by) => {
    if (isReadOnlyTask(task)) {
      refuseMove(task);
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
      defaultDate = todayInView && isShownDay(today, weekends) ? today : days[0];
    } else if (view === "month") {
      // A phone has a chosen day, listed under the month.
      if (phone) defaultDate = anchorDate;
      else defaultDate = todayInView ? today : startOfMonth(anchorDate);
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

  // The small card a mouse press shows, and the right-press menu. One of
  // each for the page: a view draws hundreds of chips.
  const [peeked, setPeeked] = useState(null);
  const rowMenu = useRowMenu({ held: true });
  const [menuTask, setMenuTask] = useState(null);
  const live = (drawn) => {
    const kept = tasks.find((task) => task.id === drawn?.id);
    return kept ? { ...drawn, ...kept } : null;
  };
  const shut = () => setPeeked(null);
  const chipPress = useRef(null);
  chipPress.current = {
    peek: (task, element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      setPeeked({ id: task.id, task, box: { left, top, width, height } });
    },
    menu: (task, event) => {
      shut();
      setMenuTask(task);
      rowMenu.onContextMenu(event);
    },
  };
  // Looking elsewhere, or picking something up, puts the card away.
  useEffect(() => { setPeeked(null); }, [view, dayParam, activeTask]);

  const openMatch = (task) => {
    const date = fromDateStr(task.due_date);
    setFoundWeekend(task.due_date && !isShownDay(date, false) ? task.due_date : "");
    show(view, date);
    // Once the view has drawn it and settled where its hours start.
    setTimeout(() => {
      const mark = bodyRef.current?.querySelector("[data-found]");
      mark?.scrollIntoView?.({ block: view === "day" || view === "week" ? "center" : "nearest", inline: "nearest" });
    }, 120);
  };
  const found = useSearchMatches({
    search,
    tasks: filteredTasks,
    from: view === "day" ? anchorDate : view === "week" ? days[0] : view === "month" ? startOfMonth(anchorDate) : startOfYear(anchorDate),
    onGo: openMatch,
  });
  const foundId = found.current?.id ?? null;
  const press = useMemo(() => ({
    peek: (task, element) => chipPress.current.peek(task, element),
    menu: (task, event) => chipPress.current.menu(task, event),
    shut: () => setPeeked(null),
    found: foundId,
  }), [foundId]);

  const addLine = (day) => <QuickLine key={day} day={day} priorities={priorities} actions={{ createTask, deleteTask }} />;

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
        scopedWhen={scopedWhen()}
        matches={<SearchMatches found={found} onOpen={handleTaskClick} />}
        hideUntagged={hideUntagged}
        onHideUntaggedChange={handleHideUntaggedChange}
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
        tags={tags}
        hiddenTags={hiddenTags}
        onHiddenTagsChange={handleHiddenTagsChange}
        hideDone={hideDone}
        connect={!integrationsConnected}
      />

      <h2 className="hidden pb-2 text-xl font-semibold print:block">
        {view === "month" ? format(anchorDate, "MMMM yyyy") : rangeText()}
      </h2>

      {/* View body. Dropping on an hour column sets the day and time; on an
          all-day strip, makes it all-day; on a month cell, moves the date. */}
      <ChipActions.Provider value={nudge}>
      <ChosenBlock.Provider value={choice}>
      <ChipPress.Provider value={press}>
      <div ref={bodyRef} {...swipe} className="relative flex flex-1 flex-col [touch-action:pan-y_pinch-zoom]">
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
            onResizeStart={handleResizeStart}
            ready={tasksLoaded}
            carrying={Boolean(activeTask)}
            free={free}
            addLine={addLine(toDateStr(anchorDate))}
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
            onResizeStart={handleResizeStart}
            count={weekDays}
            weekends={weekends}
            ready={tasksLoaded}
            carrying={Boolean(activeTask)}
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
            onChoose={(dateStr) => show("month", fromDateStr(dateStr))}
            listFoot={addLine(toDateStr(anchorDate))}
          />
        )}
        {view === "year" && (
          <YearView
            anchorDate={anchorDate}
            tasks={filteredTasks}
            onDayClick={openDay}
            onMonthClick={(month) => show("month", month, { push: true })}
            marked={found.current?.due_date}
          />
        )}
        {/* The edge a carried card is held at lights up before the page turns. */}
        {edge !== 0 && (
          <div
            aria-hidden="true"
            data-testid="calendar-edge"
            className={cn("pointer-events-none absolute inset-y-0 z-40 w-6 bg-sun-400/40", edge < 0 ? "-left-[var(--gutter)] rounded-r-xl" : "-right-[var(--gutter)] rounded-l-xl")}
          />
        )}
      </div>
      </ChipPress.Provider>
      </ChosenBlock.Provider>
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
              // A little see-through, so what it is held over can be seen.
              className="relative ring-2 ring-ink-900 dark:ring-ink-100 bg-surface-card opacity-80 shadow-lg rounded-md transition-[width] duration-150 ease-out origin-center"
              style={overlayWidth ? { width: overlayWidth } : undefined}
            >
              {copying && (
                <span data-testid="calendar-copying" className="pointer-events-none absolute -right-2 -top-2 z-10 flex items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
                  <Plus className="h-2.5 w-2.5" aria-hidden="true" />Copy
                </span>
              )}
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

      <ChipCard
        at={peeked && live(peeked.task) ? { task: live(peeked.task), box: peeked.box } : null}
        onClose={shut}
        onOpen={handleTaskClick}
      />
      {rowMenu.used && menuTask && (
        <RowMenu
          menu={rowMenu.menu}
          task={live(menuTask) || menuTask}
          done={(live(menuTask) || menuTask).status === "done"}
          onOpen={handleTaskClick}
          onToggle={() => handleToggleDone(live(menuTask) || menuTask)}
        />
      )}

      {/* Under the calendar, out of the way: the time zone, and — until a
          calendar is connected — where to connect one. That used to sit in
          the header, where it pushed the buttons around as it came and went. */}
      {/* On a phone it stands above the climber's path along the tab bar. */}
      <div data-print-hide="" className="mt-auto flex justify-center pt-3 max-sm:pb-[7.75rem] sm:pb-3">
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
            setEditingCalendars(null);
          }
        }}
        task={editingTask}
        calendarNames={editingCalendars}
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
