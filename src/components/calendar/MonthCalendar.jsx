// @ts-nocheck
import { useContext, useMemo } from "react";
import { useDroppable } from "@dnd-kit/core";
import { addDays } from "date-fns/addDays";
import { endOfMonth } from "date-fns/endOfMonth";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { isSameMonth } from "date-fns/isSameMonth";
import { isWeekend } from "date-fns/isWeekend";
import { startOfDay } from "date-fns/startOfDay";
import { startOfMonth } from "date-fns/startOfMonth";
import { Plus } from "lucide-react";
import Company from "@/components/company/Company";
import { useIsMobile } from "@/hooks/use-mobile";
import { Ridge } from "@/components/sky/Scene";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";
import { colorDot } from "@/lib/colors";
import { usePref, useWeekStart } from "@/lib/device-prefs";
import { weekColumn, weekNumber, weekdayOrder, weekRange } from "@/lib/week";
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import DayList from "./DayList";
import { ChipPress } from "./ChipActions";

/**
 * How many rows a day shows. A day with more shows one fewer and a
 * "N more" row that opens the day, so nothing is ever out of sight
 * without a word saying so (the cell used to scroll inside itself).
 */
const MOST_ROWS = 4;
/** A phone has no room for words: this many small bars, then a count. */
const MOST_BARS = 3;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
  onNewOn,
  phone,
  chosen,
  onChoose,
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
  const found = useContext(ChipPress)?.found;
  let sortedTasks = tasks.length > MOST_ROWS ? tasks.slice(0, MOST_ROWS - 1) : tasks;
  // What a search is on is never one of the "more".
  const match = tasks.find((task) => task.id === found);
  if (match && !sortedTasks.includes(match)) sortedTasks = [...sortedTasks.slice(0, -1), match];
  const hiddenCount = tasks.length - sortedTasks.length;

  const handleEmptyClick = (e) => {
    if (e.target !== e.currentTarget) return;
    onDayEmptyClick?.(dateStr);
  };

  // Saturday and Sunday are a shade quieter than the other days.
  const weekend = isWeekend(date);
  const numberClass = cn(
    "flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[15px] font-semibold tabular-nums leading-none outline-none transition-colors sm:text-[17px]",
    isToday
      ? "bg-sun-400 text-ink-900 shadow-[0_0_0_5px_rgb(255_200_74/0.28)]"
      : inMonth
      ? weekend ? "font-medium text-ink-700 dark:text-ink-300" : "text-ink-900 dark:text-ink-50"
      : "font-medium text-ink-800 dark:text-ink-200"
  );

  // On a phone the whole day is one button, with a bar for each thing on it,
  // and a press lists the day under the month.
  if (phone) {
    const bars = tasks.slice(0, MOST_BARS);
    return (
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => onChoose?.(dateStr)}
        data-testid={`month-day-${dateStr}`}
        data-print-cell=""
        aria-pressed={chosen}
        aria-label={[format(date, "EEEE, MMMM d"), isToday && "today", tasks.length > 0 && `${tasks.length} on it`].filter(Boolean).join(", ")}
        // Above the next week's ridge and trees, so nothing is drawn over it.
        className={cn("relative z-[1] flex min-w-0 flex-col items-center gap-0.5 rounded-lg px-1 pb-1.5 pt-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40", !inMonth && "opacity-55", chosen && "ring-2 ring-inset ring-ink-900/70 dark:ring-ink-50/80")}
      >
        <span className={numberClass} data-today-number={isToday ? "" : undefined}>{format(date, "d")}</span>
        {bars.map((task) => {
          const color = priorities.find((p) => p.id === task.priority_id)?.color || "slate";
          return (
            <span
              key={task.id}
              data-testid="month-bar"
              data-print-mark=""
              aria-hidden="true"
              className={cn("h-1.5 w-full max-w-8 rounded-full", !task.source_color_hex && (colorDot[color] || colorDot.slate), task.status === "done" && "opacity-40")}
              style={task.source_color_hex ? { backgroundColor: task.source_color_hex } : undefined}
            />
          );
        })}
        {tasks.length > MOST_BARS && <span aria-hidden="true" className="rounded-full bg-surface-card px-1.5 py-0.5 text-[10px] font-semibold leading-none">+{tasks.length - MOST_BARS}</span>}
      </button>
    );
  }

  return (
    <div
      ref={setNodeRef}
      data-print-cell=""
      onClick={handleEmptyClick}
      className={cn(
        // No lines between days: a week is one hill, and the days stand on it.
        // Above the next week's ridge and trees, so nothing is drawn over it.
        "group/day relative z-[1] flex min-h-[5.75rem] cursor-pointer flex-col px-1 pb-4 pt-0.5 transition-colors sm:px-1.5",
        !inMonth && "opacity-55",
        isOver && "rounded-lg bg-sun-300/30 ring-2 ring-inset ring-ink-900 dark:bg-sun-400/25 dark:ring-ink-50"
      )}
    >
      <div
        className="mb-1 flex items-center"
        onClick={handleEmptyClick}
      >
        {/* The date and the empty space open that day; the plus adds a task to it. */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onOpenDay?.(dateStr); }}
          aria-label={`Open ${format(date, "EEEE, MMMM d")}`}
          title="Open this day"
          data-testid={`month-day-${dateStr}`}
          data-today-number={isToday ? "" : undefined}
          className={cn(numberClass, isToday ? "hover:bg-sun-300 focus-visible:bg-sun-300" : "hover:bg-selected focus-visible:bg-selected")}
        >
          {format(date, "d")}
        </button>
        {/* Out of sight until the pointer or the keyboard is on the day. A
            screen with no pointer to hover with opens the day instead. */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onNewOn?.(dateStr); }}
          aria-label={`New task on ${format(date, "EEEE, MMMM d")}`}
          title="New task on this day"
          data-testid={`month-add-${dateStr}`}
          data-print-hide=""
          className="ml-auto flex h-6 w-6 items-center justify-center rounded-full text-ink-700 opacity-0 outline-none hover:bg-selected focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ink-900/25 group-hover/day:opacity-100 dark:text-ink-200 dark:focus-visible:ring-sun-400/40 [@media(hover:none)]:hidden"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="block h-5 w-fit max-w-full truncate rounded-full bg-surface-card px-1.5 text-left text-[10px] font-semibold leading-5 text-ink-600 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:bg-selected dark:text-ink-300 dark:hover:text-ink-100"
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
 *   onNewOn?: (dateStr: string) => void,
 *   onChoose?: (dateStr: string) => void,
 *   listFoot?: import("react").ReactNode,
 * }} props   onChoose, listFoot: a phone, where the day at `anchorDate` is
 *   listed under the month and ends with `listFoot`
 */
export default function MonthCalendar({
  anchorDate,
  tasks,
  priorities,
  onTaskClick,
  onToggleDone,
  onDayEmptyClick,
  onOpenDay,
  onNewOn,
  onChoose,
  listFoot = null,
}) {
  const weekStartsOn = useWeekStart();
  const weekNumbers = usePref("weekNumbers") === "on";
  const currentMonth = useMemo(() => startOfMonth(anchorDate), [anchorDate]);
  const today = useMemo(() => startOfDay(new Date()), []);

  // Render only as many rows as the month actually spans (4–6) so February
  // and other short months don't show a fully-empty trailing row. Leading
  // bleed-in days from the prior month and trailing bleed-in days from the
  // next month stay greyed out. Range: startOfWeek(startOfMonth) →
  // endOfWeek(endOfMonth).
  const days = useMemo(() => {
    const { start } = weekRange(startOfMonth(currentMonth), weekStartsOn);
    const { end } = weekRange(endOfMonth(currentMonth), weekStartsOn);
    const out = [];
    let d = start;
    while (d <= end) {
      out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }, [currentMonth, weekStartsOn]);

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
    const thisWeek = weekRange(today, weekStartsOn).start;
    return Array.from({ length: days.length / 7 }, (_, i) => {
      const week = days.slice(i * 7, i * 7 + 7);
      const away = Math.abs(Math.round((week[0].getTime() - thisWeek.getTime()) / (7 * 24 * 60 * 60 * 1000)));
      return { days: week, land: away === 0 ? 4 : away === 1 ? 3 : away === 2 ? 1 : 0 };
    });
  }, [days, today, weekStartsOn]);

  const phone = useIsMobile();
  const chosenStr = toDateStr(anchorDate);
  // The climber stands on this week, at today, or as near to it as the week
  // before has a day with nothing on it for them to stand up into.
  const standing = useMemo(() => {
    const at = weeks.findIndex((week) => week.land === 4);
    const over = weeks[at - 1]?.days;
    return [0, 1, 2, 3, 4, 5, 6]
      .filter((day) => !over || !tasksByDate.get(toDateStr(over[day]))?.length)
      .sort((a, b) => Math.abs(a - weekColumn(today, weekStartsOn)) - Math.abs(b - weekColumn(today, weekStartsOn)))[0];
  }, [weeks, tasksByDate, today, weekStartsOn]);

  return (
    <div className="on-sky -mx-[var(--gutter)] flex flex-1 flex-col">
      <div className="relative z-10 grid grid-cols-7 px-[calc(var(--gutter)-0.375rem)] text-[13px] font-medium text-ink-700 dark:text-ink-200">
        {weekdayOrder(weekStartsOn).map((day) => (
          <div key={day} className={cn("px-2 py-1 max-md:px-0 max-md:text-center", (day === 0 || day === 6) && "opacity-70")}>
            {WEEKDAYS[day]}
          </div>
        ))}
      </div>
      <div
        className={cn("mt-12 flex flex-col sm:mt-16", !phone && "flex-1")}
        // A phone's weeks share the screen above the list, and keep their
        // height whatever is listed, so nothing moves under the finger.
        style={phone ? /** @type {import("react").CSSProperties} */ ({ "--week": `max(4.25rem, calc((100dvh - 31rem) / ${weeks.length}))` }) : undefined}
      >
        {weeks.map((week, index) => (
          <div
            key={toDateStr(week.days[0])}
            className={cn(
              "land relative grid grid-cols-7 px-[calc(var(--gutter)-0.375rem)] pt-1",
              `land-${week.land}`,
              week.land >= 2 && "dark",
              // The last hill is the foreground: it runs to the bottom of the screen.
              index === weeks.length - 1 && !phone && "flex-1 content-start pb-6 max-sm:pb-24",
              phone && "min-h-[var(--week)] grid-rows-1",
            )}
          >
            {weekNumbers && (
              <span data-testid="calendar-week-number" className="absolute left-0 top-1.5 z-[1] flex h-7 w-[calc(var(--gutter)-0.375rem)] items-center justify-center text-[10px] font-medium tabular-nums text-ink-700 dark:text-ink-300">
                <span className="sr-only">Week </span>{weekNumber(week.days[0], weekStartsOn)}
              </span>
            )}
            <Ridge on={week.land} seed={5 + index * 7} height={30} trees={week.land === 4 ? 30 : week.land === 3 ? 14 : 0} treeHeight={20} />
            {/* A phone's weeks are too low for anyone to stand in without covering a number. */}
            {!phone && week.land === 4 && standing != null && <Company doing="lookout" on={4} seed={5 + index * 7} height={30} spot={0.03 + ((standing + 0.62) / 7) * 0.94} size={0.62} pressable={false} />}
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
              onNewOn={onNewOn}
              phone={phone}
              chosen={ds === chosenStr}
              onChoose={onChoose}
            />
          );
            })}
          </div>
        ))}
      </div>
      {phone && (
        <DayList
          dateStr={chosenStr}
          tasks={tasksByDate.get(chosenStr) || []}
          priorities={priorities}
          onTaskClick={onTaskClick}
          onToggleDone={onToggleDone}
          onOpenDay={onOpenDay}
          foot={listFoot}
        />
      )}
    </div>
  );
}
