// @ts-nocheck
import { useMemo } from "react";
import { useDroppable } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { endOfMonth } from "date-fns/endOfMonth";
import { endOfWeek } from "date-fns/endOfWeek";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { isSameMonth } from "date-fns/isSameMonth";
import { startOfDay } from "date-fns/startOfDay";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfWeek } from "date-fns/startOfWeek";
import Company from "@/components/company/Company";
import { useIsMobile } from "@/hooks/use-mobile";
import { Ridge } from "@/components/sky/Scene";
import { cn } from "@/lib/utils";
import { fromDateStr, toDateStr } from "@/lib/dates";
import MiniMiniTaskCard from "./MiniMiniTaskCard";

/**
 * How many rows a day shows. A day with more shows one fewer and a
 * "N more" row that opens the day, so nothing is ever out of sight
 * without a word saying so (the cell used to scroll inside itself).
 */
const MOST_ROWS = 4;

function DayCell({
  date,
  currentMonth,
  today,
  tasks,
  priorities,
  onTaskClick,
  onToggleDone,
  onDayEmptyClick,
  onOpenDay,
}) {
  const dateStr = toDateStr(date);
  const { setNodeRef, isOver } = useDroppable({
    id: `day-${dateStr}`,
    data: { kind: "day", dateStr },
  });

  const inMonth = isSameMonth(date, currentMonth);
  // Bleed-in cells from adjacent months stay greyed out — never highlighted
  // as today, even when their date matches the real today.
  const isToday = inMonth && isSameDay(date, today);

  // Calendar.jsx already runs the multi-sort over `filteredTasks` and
  // bucketing by date is order-preserving — so the ordering the user
  // picked (priority, calendar order, all-day-first/last, etc.) is
  // already baked into the input. We MUST NOT re-sort by time here,
  // because that would override e.g. "All-Day First" by always pushing
  // all-day items to the bottom of each day's stack. Calendar.jsx
  // appends `compareTaskTime(...)` as the final tiebreaker after the
  // multi-sort comparators, so timed tasks within a day still come out
  // chronologically by default — we just trust that order.
  const sortedTasks = tasks.length > MOST_ROWS ? tasks.slice(0, MOST_ROWS - 1) : tasks;
  const hiddenCount = tasks.length - sortedTasks.length;

  const handleEmptyClick = (e) => {
    if (e.target !== e.currentTarget) return;
    onDayEmptyClick?.(dateStr);
  };

  return (
    <div
      ref={setNodeRef}
      onClick={handleEmptyClick}
      className={cn(
        // No lines between days: a week is one hill, and the days stand on it.
        "relative flex min-h-[5.75rem] cursor-pointer flex-col px-1 pb-4 pt-0.5 transition-colors sm:px-1.5",
        !inMonth && "opacity-55",
        isOver && "rounded-lg bg-sun-300/30 dark:bg-sun-400/25"
      )}
    >
      <div
        className="mb-1 flex items-center"
        onClick={handleEmptyClick}
      >
        {/* The date opens that day; the empty space around it adds a task. */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onOpenDay?.(dateStr); }}
          aria-label={`Open ${format(date, "EEEE, MMMM d")}`}
          title="Open this day"
          data-testid={`month-day-${dateStr}`}
          className={cn(
            "flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[15px] font-semibold tabular-nums leading-none outline-none transition-colors sm:text-[17px]",
            isToday
              ? "bg-sun-400 text-ink-900 shadow-[0_0_0_5px_rgb(255_200_74/0.28)] hover:bg-sun-300 focus-visible:bg-sun-300"
              : inMonth
              ? "text-ink-900 hover:bg-selected focus-visible:bg-selected dark:text-ink-50"
              : "font-medium text-ink-800 hover:bg-selected focus-visible:bg-selected dark:text-ink-200"
          )}
        >
          {format(date, "d")}
        </button>
      </div>
      <div
        onClick={handleEmptyClick}
        className="flex-1 space-y-0.5"
      >
        {sortedTasks.map((task) => (
          <MiniMiniTaskCard
            key={task.id}
            task={task}
            priorities={priorities}
            onClick={onTaskClick}
            onToggleDone={onToggleDone}
          />
        ))}
        {hiddenCount > 0 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onOpenDay?.(dateStr); }}
            data-testid={`month-more-${dateStr}`}
            title={`Open this day to see ${hiddenCount} more`}
            className="block h-5 w-full truncate rounded px-1.5 text-left text-[10px] font-semibold leading-5 text-ink-600 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:bg-selected dark:text-ink-300 dark:hover:text-ink-100"
          >
            {hiddenCount} more
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Month calendar grid. Controlled: parent owns anchorDate + DndContext.
 * Always renders 6 rows × 7 cols for stable height.
 *
 * @param {{
 *   anchorDate: Date,
 *   tasks: Array<any>,
 *   priorities: Array<any>,
 *   onTaskClick: (task: any) => void,
 *   onToggleDone?: (task: any) => void,
 *   onDayEmptyClick?: (dateStr: string) => void,
 *   onOpenDay?: (dateStr: string) => void,
 * }} props
 */
export default function MonthCalendar({
  anchorDate,
  tasks,
  priorities,
  onTaskClick,
  onToggleDone,
  onDayEmptyClick,
  onOpenDay,
}) {
  const currentMonth = useMemo(() => startOfMonth(anchorDate), [anchorDate]);
  const today = useMemo(() => startOfDay(new Date()), []);

  // Render only as many rows as the month actually spans (4–6) so February
  // and other short months don't show a fully-empty trailing row. Leading
  // bleed-in days from the prior month and trailing bleed-in days from the
  // next month stay greyed out. Range: startOfWeek(startOfMonth) →
  // endOfWeek(endOfMonth).
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });
    const out = [];
    let d = start;
    while (d <= end) {
      out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }, [currentMonth]);

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const t of tasks) {
      if (!t.due_date || t.parent_id) continue;
      if (!map.has(t.due_date)) map.set(t.due_date, []);
      map.get(t.due_date).push(t);
    }
    return map;
  }, [tasks]);

  // The weeks, each a hill: this week the nearest and darkest, the others
  // paler the farther they are from it, either way.
  const weeks = useMemo(() => {
    const thisWeek = startOfWeek(today, { weekStartsOn: 0 });
    return Array.from({ length: days.length / 7 }, (_, i) => {
      const week = days.slice(i * 7, i * 7 + 7);
      const away = Math.abs(Math.round((week[0].getTime() - thisWeek.getTime()) / (7 * 24 * 60 * 60 * 1000)));
      return { days: week, land: away === 0 ? 4 : away === 1 ? 3 : away === 2 ? 1 : 0 };
    });
  }, [days, today]);

  const phone = useIsMobile();
  // The climber stands on this week, at today, or as near to it as the week
  // before has a day with nothing on it for them to stand up into.
  const standing = useMemo(() => {
    const at = weeks.findIndex((week) => week.land === 4);
    const over = weeks[at - 1]?.days;
    return [0, 1, 2, 3, 4, 5, 6]
      .filter((day) => !over || !tasksByDate.get(toDateStr(over[day]))?.length)
      .sort((a, b) => Math.abs(a - today.getDay()) - Math.abs(b - today.getDay()))[0];
  }, [weeks, tasksByDate, today]);

  const weekDayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="on-sky -mx-[var(--gutter)] flex flex-1 flex-col">
      <div className="relative z-10 grid grid-cols-7 px-[calc(var(--gutter)-0.375rem)] text-[13px] font-medium text-ink-700 dark:text-ink-200">
        {weekDayLabels.map((l) => (
          <div key={l} className="px-2 py-1">
            {l}
          </div>
        ))}
      </div>
      <div className="mt-12 flex flex-1 flex-col sm:mt-16">
        {weeks.map((week, index) => (
          <div
            key={toDateStr(week.days[0])}
            className={cn(
              "land relative grid grid-cols-7 px-[calc(var(--gutter)-0.375rem)] pt-1",
              `land-${week.land}`,
              week.land >= 2 && "dark",
              // The last hill is the foreground: it runs to the bottom of the screen.
              index === weeks.length - 1 && "flex-1 content-start pb-6 max-sm:pb-24",
            )}
          >
            <Ridge on={week.land} seed={5 + index * 7} height={30} trees={week.land === 4 ? 30 : week.land === 3 ? 14 : 0} treeHeight={20} />
            {week.land === 4 && standing != null && <Company doing="lookout" on={4} seed={5 + index * 7} height={30} spot={0.03 + ((standing + (phone ? 0.45 : 0.62)) / 7) * 0.94} size={phone ? 0.5 : 0.62} pressable={false} />}
            {week.days.map((d) => {
          const ds = toDateStr(d);
          const dayTasks = tasksByDate.get(ds) || [];
          return (
            <DayCell
              key={ds}
              date={d}
              currentMonth={currentMonth}
              today={today}
              tasks={dayTasks}
              priorities={priorities}
              onTaskClick={onTaskClick}
              onToggleDone={onToggleDone}
              onDayEmptyClick={onDayEmptyClick}
              onOpenDay={onOpenDay}
            />
          );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
