// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { isWeekend } from "date-fns/isWeekend";
import { useDroppable } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { cn } from "@/lib/utils";
import { CALENDAR_PANEL_HEIGHT } from "./panel";
import Ground from "./Ground";
import { parseTaskTime, compareTaskTime } from "@/lib/sort-helpers";
import { gapAt, layoutTimedTasks, runsOvernight } from "@/lib/calendar-layout";
import { toDateStr } from "@/lib/dates";
import { sayHour } from "@/lib/clock";
import { usePref, useWeekStart } from "@/lib/device-prefs";
import { isShownDay, shownDays, weekNumber, weekRange } from "@/lib/week";
import { addDaysTo } from "../../../backend/lib/task-times.js";
import { useEmptySlotClick } from "./useEmptySlotClick";
import SlotGhost, { GapNote } from "./SlotGhost";
import { useHourHeight } from "./hours";
import { useHourScroll } from "./useHourScroll";
import NowLine from "./NowLine";
import { gridLine, useHourSky } from "./useHourSky";
import TimedEventBlock from "./TimedEventBlock";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAY_HEADER_HEIGHT = 48;
const NONE = [];
const COLLAPSE_KEY = "calendar_week_allday_collapsed";

function TimedColumn({ date, hourHeight, timedTasks, fromNightBefore, priorities, onTaskClick, onToggleDone, onCreate, onDraw, dropPreview, onResizeEnd, onResizeStart, widenTo }) {
  const dateStr = toDateStr(date);
  const slot = useEmptySlotClick({ onCreate, onDraw, hourHeight });
  const { setNodeRef, isOver } = useDroppable({
    id: `timed-${dateStr}`,
    data: { kind: "timed", dateStr, hourHeight },
  });
  const isToday = isSameDay(date, new Date());

  const laidOut = useMemo(() => layoutTimedTasks(timedTasks, fromNightBefore), [timedTasks, fromNightBefore]);

  return (
    <div
      ref={setNodeRef}
      {...slot.handlers}
      data-testid={`calendar-timed-${dateStr}`}
      className={cn(
        "relative min-w-0 flex-1 select-none border-l",
        gridLine,
        // The weekend is a shade quieter; today stands in its own light.
        isWeekend(date) && !isToday && "bg-ink-900/[0.05] dark:bg-black/[0.16]",
        isToday && "bg-white/25 dark:bg-white/[0.05]",
        isOver && "bg-sun-200/40 dark:bg-sun-400/15"
      )}
      style={{ height: HOURS.length * hourHeight }}
    >
      {HOURS.map((h) => (
        <div
          key={h}
          className={cn("absolute left-0 right-0 border-t", gridLine)}
          style={{ top: h * hourHeight, height: hourHeight }}
        />
      ))}

      <SlotGhost minutes={slot.hoverMinutes} hourHeight={hourHeight} />
      {slot.drawn && <SlotGhost variant="draw" minutes={slot.drawn.start} endMinutes={slot.drawn.end} hourHeight={hourHeight} />}
      {dropPreview?.dateStr === dateStr && (
        <SlotGhost variant="drop" minutes={dropPreview.start} endMinutes={dropPreview.end} hourHeight={hourHeight} />
      )}

      <GapNote gap={slot.hoverMinutes == null ? null : gapAt(laidOut, slot.hoverMinutes)} hourHeight={hourHeight} />

      {isToday && <NowLine hourHeight={hourHeight} className="left-0 right-0" />}

      {laidOut.map((layout) => (
        <TimedEventBlock
          key={layout.began ? `${layout.task.id}-rest` : layout.task.id}
          layout={layout}
          hourHeight={hourHeight}
          minHeight={22}
          priorities={priorities}
          onTaskClick={onTaskClick}
          onToggleDone={onToggleDone}
          onResize={onResizeEnd}
          onResizeStart={onResizeStart}
          widenTo={widenTo}
          compact
        />
      ))}
    </div>
  );
}

function DayHeader({ date, onClick }) {
  const isToday = isSameDay(date, new Date());
  const dateStr = toDateStr(date);
  const weekend = isWeekend(date);
  return (
    <button
      type="button"
      onClick={() => onClick?.(dateStr)}
      className="flex min-w-0 flex-1 flex-col items-center justify-center gap-x-2 text-ink-900 transition-colors hover:bg-selected dark:text-ink-50 sm:flex-row"
    >
      <span className={cn("text-[11px] leading-tight text-ink-700 dark:text-ink-300 sm:text-[15px]", weekend && "opacity-75")}>{format(date, "EEE")}</span>
      <span
        data-today-number={isToday ? "" : undefined}
        className={cn(
          "flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[15px] font-semibold tabular-nums leading-none sm:h-9 sm:min-w-9 sm:text-xl",
          weekend && !isToday && "font-medium text-ink-700 dark:text-ink-300",
          isToday && "bg-sun-400 text-ink-900 dark:text-ink-900"
        )}
      >
        {format(date, "d")}
      </span>
    </button>
  );
}

/**
 * Week view — 7 day columns of hours, on the sky they really have, over the
 * ground (Ground.jsx), which stays at the foot of the view and rises under
 * a day with more on it at no particular time. A phone held upright has room
 * for three of them (`count`), starting at the day looked at; with the
 * weekends put away (`weekends`), Monday to Friday only.
 */
export default function WeekView({
  anchorDate,
  // How many days to show: the whole week, or this many from `anchorDate`.
  count = 7,
  // Saturday and Sunday are among them.
  weekends = true,
  // The tasks are in, so where to scroll to can be settled.
  ready = true,
  // Something is being carried: a new week keeps the scroll where it is.
  carrying = false,
  tasks,
  priorities,
  onTaskClick,
  onToggleDone,
  onDayClick,
  // (dateStr, minutesAfterMidnight | null) — see DayView.
  onCreateAt,
  // (dateStr, start, end) — a stretch of empty hours drawn by dragging.
  onDrawAt,
  // { dateStr, start, end } while a task is dragged over a timed column.
  dropPreview,
  // (task, endMinutes) — see DayView.
  onResizeEnd,
  onResizeStart,
}) {
  const scrollRef = useRef(null);
  const hourHeight = useHourHeight("week");
  const weekNumbers = usePref("weekNumbers") === "on";
  const weekStartsOn = useWeekStart();
  const days = useMemo(() => {
    if (count < 7) return shownDays(anchorDate, count, weekends);
    const { start } = weekRange(anchorDate, weekStartsOn);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((day) => isShownDay(day, weekends));
  }, [anchorDate, weekStartsOn, count, weekends]);
  const first = days[0];
  // The middle day stands for all of them: the sun moves a minute or two a day.
  const sky = useHourSky(days[Math.floor(days.length / 2)]);

  // Default: the ground's all-day tasks start COLLAPSED on first open (no stored
  // preference yet). Once the user explicitly expands or collapses it the
  // preference persists across visits. This keeps the timed grid prominent
  // for users with long lists of all-day items they'd otherwise have to
  // scroll past every time they switched to Week view.
  const [allDayCollapsed, setAllDayCollapsed] = useState(() => {
    try {
      const stored = localStorage.getItem(COLLAPSE_KEY);
      if (stored === "1") return true;
      if (stored === "0") return false;
      return true; // default-collapsed for new users
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, allDayCollapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [allDayCollapsed]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const d of days) map.set(toDateStr(d), { timed: [], allDay: [], nightBefore: [] });
    for (const t of tasks) {
      if (t.parent_id) continue;
      // The rest of a night's task opens the day after it.
      if (t.due_date && runsOvernight(t)) map.get(addDaysTo(t.due_date, 1))?.nightBefore.push(t);
      const bucket = map.get(t.due_date);
      if (!bucket) continue;
      if (parseTaskTime(t.task_time) != null) bucket.timed.push(t);
      else bucket.allDay.push(t);
    }
    for (const b of map.values()) {
      b.timed.sort((a, b2) => compareTaskTime(a.task_time, b2.task_time, "asc"));
    }
    return map;
  }, [tasks, days]);

  const now = new Date();
  const starts = [...byDay.values()].flatMap((day) => day.timed.map((task) => parseTaskTime(task.task_time)));
  useHourScroll(scrollRef, {
    range: `${toDateStr(first)}+${days.length}`,
    ready,
    hold: carrying,
    now: days.some((d) => isSameDay(d, now)) ? now.getHours() * 60 + now.getMinutes() : null,
    first: starts.length ? Math.min(...starts) : null,
    hourHeight,
    header: DAY_HEADER_HEIGHT,
  });

  return (
    <div
      ref={scrollRef}
      data-print-scroll=""
      className={cn("-mx-[var(--gutter)] overflow-auto overscroll-contain", CALENDAR_PANEL_HEIGHT)}
    >
      <div className="min-w-full">
        {/* Sticky day-header row (on top) */}
        <div className="sticky top-0 z-40 bg-[var(--sky-top)]">
          <div className="flex" style={{ height: DAY_HEADER_HEIGHT }}>
            <div className="flex w-12 shrink-0 items-end justify-end pb-2 pr-2">
              {weekNumbers && (
                <span data-testid="calendar-week-number" className="text-[11px] font-medium tabular-nums leading-none text-ink-700 dark:text-ink-300">
                  <span aria-hidden="true">W</span><span className="sr-only">Week </span>{weekNumber(days[0], weekStartsOn)}
                </span>
              )}
            </div>
            {days.map((d) => (
              <DayHeader key={toDateStr(d)} date={d} onClick={onDayClick} />
            ))}
          </div>
        </div>

        {/* The hours, on the sky they really have: `pt-2.5` is a little
            room above midnight, so the "12 AM" label, centred on its line
            like every other hour, isn't cut in half by the headers. */}
        <div style={{ background: sky.background }} className="pt-2.5">
        {/* Timed grid */}
        <div className="flex">
          <div className="w-12 shrink-0 relative" style={{ height: HOURS.length * hourHeight }}>
            {/* Centred on the hour line rather than sitting under it, and
                right-aligned so the gap to the grid is identical for
                "1 AM" and "12 PM". Matches DayView. */}
            {HOURS.map((h) => (
              <div
                key={h}
                className={cn("absolute left-0 right-0 -translate-y-1/2 whitespace-nowrap pr-2 text-right text-[11px]", sky.label(h))}
                style={{ top: h * hourHeight }}
              >
                {sayHour(h)}
              </div>
            ))}
          </div>
          {days.map((d, column) => {
            const bucket = byDay.get(toDateStr(d));
            return (
              <TimedColumn
                key={toDateStr(d)}
                date={d}
                hourHeight={hourHeight}
                timedTasks={bucket?.timed || NONE}
                fromNightBefore={bucket?.nightBefore || NONE}
                priorities={priorities}
                onTaskClick={onTaskClick}
                onToggleDone={onToggleDone}
                onCreate={onCreateAt ? (minutes) => onCreateAt(toDateStr(d), minutes) : undefined}
                onDraw={onDrawAt ? (start, end) => onDrawAt(toDateStr(d), start, end) : undefined}
                // Toward the middle, where there is room to grow.
                widenTo={column > (days.length - 1) / 2 ? "left" : "right"}
                dropPreview={dropPreview}
                onResizeEnd={onResizeEnd}
                onResizeStart={onResizeStart}
              />
            );
          })}
        </div>
        </div>

        <Ground
          days={days.map((d) => ({ dateStr: toDateStr(d), tasks: byDay.get(toDateStr(d))?.allDay || NONE }))}
          collapsed={allDayCollapsed}
          onCollapsed={setAllDayCollapsed}
          onCreate={onCreateAt ? (ds) => onCreateAt(ds, null) : undefined}
          priorities={priorities}
          onTaskClick={onTaskClick}
          onToggleDone={onToggleDone}
        />
      </div>
    </div>
  );
}
