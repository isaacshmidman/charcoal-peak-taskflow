// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { cn } from "@/lib/utils";
import { CALENDAR_PANEL_HEIGHT } from "./panel";
import Ground from "./Ground";
import { parseTaskTime, compareTaskTime } from "@/lib/sort-helpers";
import { layoutTimedTasks, runsOvernight } from "@/lib/calendar-layout";
import { toDateStr } from "@/lib/dates";
import { useWeekStart } from "@/lib/device-prefs";
import { weekRange } from "@/lib/week";
import { addDaysTo } from "../../../backend/lib/task-times.js";
import { useEmptySlotClick } from "./useEmptySlotClick";
import SlotGhost from "./SlotGhost";
import NowLine from "./NowLine";
import { gridLine, useHourSky } from "./useHourSky";
import TimedEventBlock from "./TimedEventBlock";

const HOUR_HEIGHT = 44;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAY_HEADER_HEIGHT = 48;
const NONE = [];
const COLLAPSE_KEY = "calendar_week_allday_collapsed";

const formatHour = (h) => {
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  if (h < 12) return `${h} AM`;
  return `${h - 12} PM`;
};

function TimedColumn({ date, timedTasks, fromNightBefore, priorities, onTaskClick, onToggleDone, onCreate, onDraw, dropPreview, onResizeEnd, widenTo }) {
  const dateStr = toDateStr(date);
  const slot = useEmptySlotClick({ onCreate, onDraw, hourHeight: HOUR_HEIGHT });
  const { setNodeRef, isOver } = useDroppable({
    id: `timed-${dateStr}`,
    data: { kind: "timed", dateStr, hourHeight: HOUR_HEIGHT },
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
        // Today stands in its own light.
        isToday && "bg-white/25 dark:bg-white/[0.05]",
        isOver && "bg-sun-200/40 dark:bg-sun-400/15"
      )}
      style={{ height: HOURS.length * HOUR_HEIGHT }}
    >
      {HOURS.map((h) => (
        <div
          key={h}
          className={cn("absolute left-0 right-0 border-t", gridLine)}
          style={{ top: h * HOUR_HEIGHT, height: HOUR_HEIGHT }}
        />
      ))}

      <SlotGhost minutes={slot.hoverMinutes} hourHeight={HOUR_HEIGHT} />
      {slot.drawn && <SlotGhost variant="draw" minutes={slot.drawn.start} endMinutes={slot.drawn.end} hourHeight={HOUR_HEIGHT} />}
      {dropPreview?.dateStr === dateStr && (
        <SlotGhost variant="drop" minutes={dropPreview.start} endMinutes={dropPreview.end} hourHeight={HOUR_HEIGHT} />
      )}

      {isToday && <NowLine hourHeight={HOUR_HEIGHT} className="left-0 right-0" />}

      {laidOut.map((layout) => (
        <TimedEventBlock
          key={layout.began ? `${layout.task.id}-rest` : layout.task.id}
          layout={layout}
          hourHeight={HOUR_HEIGHT}
          minHeight={22}
          priorities={priorities}
          onTaskClick={onTaskClick}
          onToggleDone={onToggleDone}
          onResize={onResizeEnd}
          widenTo={widenTo}
        />
      ))}
    </div>
  );
}

function DayHeader({ date, onClick }) {
  const isToday = isSameDay(date, new Date());
  const dateStr = toDateStr(date);
  return (
    <button
      type="button"
      onClick={() => onClick?.(dateStr)}
      className="flex min-w-0 flex-1 flex-col items-center justify-center gap-x-2 text-ink-900 transition-colors hover:bg-selected dark:text-ink-50 sm:flex-row"
    >
      <span className="text-[11px] leading-tight text-ink-700 dark:text-ink-300 sm:text-[15px]">{format(date, "EEE")}</span>
      <span
        data-today-number={isToday ? "" : undefined}
        className={cn(
          "flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[15px] font-semibold tabular-nums leading-none sm:h-9 sm:min-w-9 sm:text-xl",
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
 * a day with more on it at no particular time.
 */
export default function WeekView({
  anchorDate,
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
}) {
  const scrollRef = useRef(null);
  const weekStartsOn = useWeekStart();
  // The middle of the week stands for all of it: the sun moves a minute or two a day.
  const weekStart = useMemo(
    () => weekRange(anchorDate, weekStartsOn).start,
    [anchorDate, weekStartsOn]
  );
  const sky = useHourSky(addDays(weekStart, 3));
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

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

  const dateKey = toDateStr(weekStart);
  // If today is in the visible week, auto-scroll so the red now-line sits
  // near the vertical center of the scroll area. Otherwise fall back to 7 AM.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const now = new Date();
    const nowInWeek = days.some((d) => isSameDay(d, now));
    if (nowInWeek) {
      const mins = now.getHours() * 60 + now.getMinutes();
      const target = (mins / 60) * HOUR_HEIGHT - el.clientHeight / 2;
      el.scrollTop = Math.max(0, target);
    } else {
      el.scrollTop = 7 * HOUR_HEIGHT;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey]);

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
            <div className="w-12 shrink-0" />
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
          <div className="w-12 shrink-0 relative" style={{ height: HOURS.length * HOUR_HEIGHT }}>
            {/* Centred on the hour line rather than sitting under it, and
                right-aligned so the gap to the grid is identical for
                "1 AM" and "12 PM". Matches DayView. */}
            {HOURS.map((h) => (
              <div
                key={h}
                className={cn("absolute left-0 right-0 -translate-y-1/2 whitespace-nowrap pr-2 text-right text-[11px]", sky.label(h))}
                style={{ top: h * HOUR_HEIGHT }}
              >
                {formatHour(h)}
              </div>
            ))}
          </div>
          {days.map((d, column) => {
            const bucket = byDay.get(toDateStr(d));
            return (
              <TimedColumn
                key={toDateStr(d)}
                date={d}
                timedTasks={bucket?.timed || NONE}
                fromNightBefore={bucket?.nightBefore || NONE}
                priorities={priorities}
                onTaskClick={onTaskClick}
                onToggleDone={onToggleDone}
                onCreate={onCreateAt ? (minutes) => onCreateAt(toDateStr(d), minutes) : undefined}
                onDraw={onDrawAt ? (start, end) => onDrawAt(toDateStr(d), start, end) : undefined}
                // Toward the middle of the week, where there is room to grow.
                widenTo={column > 3 ? "left" : "right"}
                dropPreview={dropPreview}
                onResizeEnd={onResizeEnd}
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
