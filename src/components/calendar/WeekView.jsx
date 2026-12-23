// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { startOfWeek } from "date-fns/startOfWeek";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { CALENDAR_PANEL_HEIGHT } from "./panel";
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import { parseTaskTime, compareTaskTime } from "@/lib/sort-helpers";
import { layoutTimedTasks, runsOvernight } from "@/lib/calendar-layout";
import { toDateStr } from "@/lib/dates";
import { addDaysTo } from "../../../backend/lib/task-times.js";
import { useEmptySlotClick } from "./useEmptySlotClick";
import SlotGhost from "./SlotGhost";
import TimedEventBlock from "./TimedEventBlock";

const HOUR_HEIGHT = 44;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAY_HEADER_HEIGHT = 40; // day-of-week label + date number + py-1 padding
const NONE = [];
const COLLAPSE_KEY = "calendar_week_allday_collapsed";
import { COLLAPSED_ALLDAY_VISIBLE, canCollapseAllDay } from "@/lib/allday-collapse";

const formatHour = (h) => {
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  if (h < 12) return `${h} AM`;
  return `${h - 12} PM`;
};

function AllDayCell({ dateStr, tasks, priorities, onTaskClick, onToggleDone, collapsed, onExpand, onCreate }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `allday-${dateStr}`,
    data: { kind: "allday", dateStr },
  });
  const { handlers: createHandlers } = useEmptySlotClick({ onCreate });
  // Collapsing one row costs almost as much as it saves, so a cell that
  // small just shows everything — see lib/allday-collapse.
  const visibleLimit = collapsed && canCollapseAllDay(tasks.length) ? COLLAPSED_ALLDAY_VISIBLE : tasks.length;
  const visible = tasks.slice(0, visibleLimit);
  const hiddenCount = Math.max(0, tasks.length - visible.length);
  return (
    <div
      ref={setNodeRef}
      {...createHandlers}
      data-testid={`calendar-allday-${dateStr}`}
      className={cn(
        "flex-1 min-w-0 border-l border-ink-100 dark:border-night-line p-1 space-y-0.5",
        collapsed && "overflow-hidden",
        isOver && "bg-sun-100/60 dark:bg-sun-400/10"
      )}
    >
      {visible.map((task) => (
        <MiniMiniTaskCard
          key={task.id}
          task={task}
          priorities={priorities}
          onClick={onTaskClick}
          onToggleDone={onToggleDone}
        />
      ))}
      {collapsed && hiddenCount > 0 && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onExpand?.();
          }}
          className="h-5 w-full rounded border border-ink-200 dark:border-night-line-strong bg-ink-50 dark:bg-night-raised truncate px-1.5 text-left text-[10px] font-semibold leading-5 text-ink-700 dark:text-ink-200 hover:bg-ink-100 dark:hover:bg-night-high transition-colors"
          title={`Show ${hiddenCount} more all-day task${hiddenCount === 1 ? "" : "s"}`}
        >
          {hiddenCount} more
        </button>
      )}
    </div>
  );
}

function TimedColumn({ date, timedTasks, fromNightBefore, priorities, onTaskClick, onToggleDone, onCreate, dropPreview, onResizeEnd }) {
  const dateStr = toDateStr(date);
  const slot = useEmptySlotClick({ onCreate, hourHeight: HOUR_HEIGHT });
  const { setNodeRef, isOver } = useDroppable({
    id: `timed-${dateStr}`,
    data: { kind: "timed", dateStr, hourHeight: HOUR_HEIGHT },
  });
  const isToday = isSameDay(date, new Date());
  const nowMinutes = isToday
    ? new Date().getHours() * 60 + new Date().getMinutes()
    : null;

  const laidOut = useMemo(() => layoutTimedTasks(timedTasks, fromNightBefore), [timedTasks, fromNightBefore]);

  return (
    <div
      ref={setNodeRef}
      {...slot.handlers}
      data-testid={`calendar-timed-${dateStr}`}
      className={cn(
        "flex-1 min-w-0 border-l border-ink-100 dark:border-night-line relative",
        isOver && "bg-sun-100/60 dark:bg-sun-400/10"
      )}
      style={{ height: HOURS.length * HOUR_HEIGHT }}
    >
      {HOURS.map((h) => (
        <div
          key={h}
          className="absolute left-0 right-0 border-t border-ink-100 dark:border-night-line"
          style={{ top: h * HOUR_HEIGHT, height: HOUR_HEIGHT }}
        />
      ))}

      <SlotGhost minutes={slot.hoverMinutes} hourHeight={HOUR_HEIGHT} />
      {dropPreview?.dateStr === dateStr && (
        <SlotGhost variant="drop" minutes={dropPreview.start} endMinutes={dropPreview.end} hourHeight={HOUR_HEIGHT} />
      )}

      {nowMinutes != null && (
        <div
          className="absolute left-0 right-0 border-t-2 border-red-500 pointer-events-none z-10"
          style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
        >
          <span className="absolute -top-1.5 -left-1.5 w-3 h-3 rounded-full bg-red-500" />
        </div>
      )}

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
      className={cn(
        "flex-1 min-w-0 border-l border-ink-100 dark:border-night-line py-1 text-center hover:bg-ink-50 dark:hover:bg-night-raised",
        isToday && "bg-sun-100 dark:bg-sun-400/[0.12]"
      )}
    >
      <div className="text-[10px] text-ink-500 dark:text-ink-400 uppercase">{format(date, "EEE")}</div>
      <div
        className={cn(
          "text-sm font-semibold",
          "text-ink-900 dark:text-ink-100"
        )}
      >
        {format(date, "d")}
      </div>
    </button>
  );
}

/**
 * Week view — 7 day columns. All-day bar is a sticky overlay at the top with
 * a collapse toggle; the timed hour grid scrolls beneath it.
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
  // { dateStr, start, end } while a task is dragged over a timed column.
  dropPreview,
  // (task, endMinutes) — see DayView.
  onResizeEnd,
}) {
  const scrollRef = useRef(null);
  const weekStart = useMemo(
    () => startOfWeek(anchorDate, { weekStartsOn: 0 }),
    [anchorDate]
  );
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  // Default: all-day section starts COLLAPSED on first open (no stored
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
      className={cn("rounded-xl border border-border-hairline bg-surface-card overflow-auto", CALENDAR_PANEL_HEIGHT)}
    >
      <div className="min-w-full">
        {/* Sticky day-header row (on top) */}
        <div className="sticky top-0 z-40 bg-surface-card border-b border-ink-100 dark:border-night-line">
          <div className="flex" style={{ height: DAY_HEADER_HEIGHT }}>
            {/* No border-r: the day column beside it already draws a
                border-l, and the two together made this rule 2px thick —
                visibly heavier than the day view's. */}
            <div className="w-12 shrink-0 bg-surface-card" />
            {days.map((d) => (
              <DayHeader key={toDateStr(d)} date={d} onClick={onDayClick} />
            ))}
          </div>
        </div>

        {/* Sticky all-day bar (directly below day headers) */}
        <div
          className="sticky z-30 bg-surface-card border-b border-ink-100 dark:border-night-line"
          style={{ top: DAY_HEADER_HEIGHT }}
        >
          <div className="flex min-h-7">
            <div className="w-12 shrink-0 bg-surface-card flex items-start justify-center pt-1">
              {/* Only offer the toggle when some day actually has enough
                  all-day tasks for collapsing to hide anything. */}
              {days.some((d) => canCollapseAllDay((byDay.get(toDateStr(d))?.allDay || []).length)) && (
                <button
                  type="button"
                  onClick={() => setAllDayCollapsed((v) => !v)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 dark:text-ink-500 dark:hover:bg-night-high dark:hover:text-ink-200"
                  aria-label={allDayCollapsed ? "Expand all-day" : "Collapse all-day"}
                >
                  {allDayCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>
            {days.map((d) => {
              const ds = toDateStr(d);
              const bucket = byDay.get(ds);
              return (
                <AllDayCell
                  key={ds}
                  dateStr={ds}
                  tasks={bucket?.allDay || []}
                  priorities={priorities}
                  onTaskClick={onTaskClick}
                  onToggleDone={onToggleDone}
                  collapsed={allDayCollapsed}
                  onExpand={() => setAllDayCollapsed(false)}
                  onCreate={onCreateAt ? () => onCreateAt(ds, null) : undefined}
                />
              );
            })}
          </div>
        </div>

        {/* A little room above midnight, so the "12 AM" label — centred on
            its line like every other hour — isn't cut in half by the day
            headers. The cells carry the lines between days up to them. */}
        <div aria-hidden="true" className="flex h-2.5">
          <div className="w-12 shrink-0 bg-surface-card" />
          {days.map((d) => (
            <div key={toDateStr(d)} className="min-w-0 flex-1 border-l border-ink-100 dark:border-night-line" />
          ))}
        </div>

        {/* Timed grid */}
        <div className="flex">
          <div className="w-12 shrink-0 bg-surface-card relative" style={{ height: HOURS.length * HOUR_HEIGHT }}>
            {/* Centred on the hour line rather than sitting under it, and
                right-aligned so the gap to the grid is identical for
                "1 AM" and "12 PM". Matches DayView. */}
            {HOURS.map((h) => (
              <div
                key={h}
                className="absolute left-0 right-0 -translate-y-1/2 pr-2 text-right text-[10px] text-ink-400 dark:text-ink-500"
                style={{ top: h * HOUR_HEIGHT }}
              >
                {formatHour(h)}
              </div>
            ))}
          </div>
          {days.map((d) => {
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
                dropPreview={dropPreview}
                onResizeEnd={onResizeEnd}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
