// @ts-nocheck
/**
 * @file Calendar page filtering + visibility state hook. The page also says
 * which tags (and whether the untagged) are hidden, whether finished things
 * are, how many days Week shows and whether its weekends. Owns:
 *   - hiddenCalendars Set (persisted to localStorage)
 *   - calendarsList memo (derived from the task list)
 *   - viewRange memo (start/end Date for the active view)
 *   - filteredTasks memo (search + visibility + multi-sort + time
 *     tiebreaker)
 *   - scopedCount / scopedEvents memo (tasks and events within the active viewRange)
 */
import { useMemo, useState } from "react";
import {
  endOfMonth,
} from "date-fns/endOfMonth";
import { endOfWeek } from "date-fns/endOfWeek";
import { endOfYear } from "date-fns/endOfYear";
import { isWithinInterval } from "date-fns/isWithinInterval";
import { startOfDay } from "date-fns/startOfDay";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfWeek } from "date-fns/startOfWeek";
import { startOfYear } from "date-fns/startOfYear";
import { deriveCalendars } from "@/components/calendar/CalendarVisibilityDropdown";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { isExternalEvent, taskMatchesSearch } from "@/lib/task-filters";
import { compareTaskTime } from "@/lib/sort-helpers";
import { compareTasks } from "@/lib/task-sort";
import { mergeSameEvents } from "@/lib/calendar-dedupe";
import { isShownDay, shownDays } from "@/lib/week";

export function useCalendarFilters({ tasks, view, anchorDate, search, sorts, priorityOrderMap, weekStartsOn = 0, hiddenTags, hideDone = false, weekDays = 7, mergeSame = false, weekends = true, hideUntagged = false }) {
  const [hiddenCalendars, setHiddenCalendars] = useState(() => {
    try {
      const raw = localStorage.getItem("calendar_hidden_calendars");
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  });

  const handleHiddenCalendarsChange = (next) => {
    setHiddenCalendars(next);
    try {
      localStorage.setItem("calendar_hidden_calendars", JSON.stringify([...next]));
    } catch {}
  };

  const calendarsList = useMemo(() => deriveCalendars(tasks), [tasks]);

  const viewRange = useMemo(() => {
    if (view === "day") return { start: startOfDay(anchorDate), end: startOfDay(anchorDate) };
    if (view === "week" && weekDays < 7) {
      const days = shownDays(anchorDate, weekDays, weekends);
      return { start: startOfDay(days[0]), end: startOfDay(days[days.length - 1]) };
    }
    if (view === "week") {
      return {
        start: startOfWeek(anchorDate, { weekStartsOn }),
        end: endOfWeek(anchorDate, { weekStartsOn }),
      };
    }
    if (view === "month") {
      return { start: startOfMonth(anchorDate), end: endOfMonth(anchorDate) };
    }
    return { start: startOfYear(anchorDate), end: endOfYear(anchorDate) };
  }, [view, anchorDate, weekStartsOn, weekDays, weekends]);

  // Apply search + user sorts + time tiebreaker.
  // One comparator for every task list — see lib/task-sort.js.
  const compareFn = (a, b, sortValue) =>
    compareTasks(a, b, sortValue, { priorityOrderMap });

  const filteredTasks = useMemo(() => {
    const q = search.toLowerCase();
    const filtered = tasks.filter((t) => {
      if (t.parent_id) return false;
      // Hide tasks belonging to a calendar the user has un-checked in
      // the visibility dropdown.
      if (hiddenCalendars.size > 0 && hiddenCalendars.has(calendarKeyForTask(t))) {
        return false;
      }
      // A task with several tags stays while any one of them is shown.
      if (hiddenTags?.size && t.tags?.length && t.tags.every((tag) => hiddenTags.has(tag))) return false;
      if (hideUntagged && !t.tags?.length) return false;
      if (hideDone && t.status === "done") return false;
      return taskMatchesSearch(t, q);
    });
    // After the hiding, so a meeting still shows while one of its calendars does.
    const sorted = [...(mergeSame ? mergeSameEvents(filtered) : filtered)].sort((a, b) => {
      for (const sv of sorts) {
        const r = compareFn(a, b, sv);
        if (r !== 0) return r;
      }
      return compareTaskTime(a.task_time, b.task_time, "asc");
    });
    return sorted;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, search, sorts, priorityOrderMap, hiddenCalendars, hiddenTags, hideUntagged, hideDone, mergeSame]);

  // What the header says is in view: tasks, and events from connected
  // calendars, counted apart (an event is not a task).
  const { scopedCount, scopedEvents } = useMemo(() => {
    let tasksInView = 0;
    let eventsInView = 0;
    for (const t of filteredTasks || []) {
      if (!t.due_date) continue;
      const day = new Date(t.due_date + "T00:00:00");
      if (!isWithinInterval(day, viewRange) || (view === "week" && !isShownDay(day, weekends))) continue;
      if (isExternalEvent(t)) eventsInView += 1;
      else tasksInView += 1;
    }
    return { scopedCount: tasksInView, scopedEvents: eventsInView };
  }, [filteredTasks, viewRange, view, weekends]);

  return {
    hiddenCalendars,
    setHiddenCalendars: handleHiddenCalendarsChange,
    calendarsList,
    viewRange,
    filteredTasks,
    scopedCount,
    scopedEvents,
  };
}
