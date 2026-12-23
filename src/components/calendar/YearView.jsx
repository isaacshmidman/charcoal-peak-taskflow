import { useMemo } from "react";
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { isSameMonth } from "date-fns/isSameMonth";
import { startOfDay } from "date-fns/startOfDay";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfWeek } from "date-fns/startOfWeek";
import { startOfYear } from "date-fns/startOfYear";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * @param {{
 *   month: Date,
 *   onDayClick?: (dateStr: string) => void,
 * }} props
 */
function MiniMonth({ month, onDayClick }) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
    // Always render 42 cells (6 rows × 7 cols) for stable height.
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);

  return (
    <div className="rounded-2xl p-3 [background:color-mix(in_srgb,var(--surface-page)_88%,transparent)]">
      <div className="mb-1 text-[17px] font-semibold tracking-[-0.02em] text-ink-900 dark:text-ink-100">
        {format(month, "MMMM")}
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-[10px] text-ink-400 dark:text-ink-500 text-center mb-0.5">
        {WEEKDAY_LETTERS.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((d) => {
          const inMonth = isSameMonth(d, month);
          // Only highlight the today-cell on its OWN month — bleed-in cells
          // from adjacent months should stay greyed out, never red.
          const isToday = inMonth && isSameDay(d, today);
          return (
            <button
              type="button"
              key={toDateStr(d)}
              onClick={() => onDayClick?.(toDateStr(d))}
              className={cn(
                "text-[11px] tabular-nums aspect-square flex items-center justify-center rounded-full",
                !inMonth && "text-ink-300 dark:text-ink-600",
                inMonth && !isToday && "text-ink-600 dark:text-ink-300 hover:bg-ink-100 dark:hover:bg-night-high",
                isToday && "bg-sun-400 text-ink-900 font-semibold"
              )}
            >
              {format(d, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Year view — 4×3 grid of mini-month calendars.
 * Click any day → parent switches to DayView for that date.
 * @param {{
 *   anchorDate: Date,
 *   onDayClick?: (dateStr: string) => void,
 * }} props
 */
export default function YearView({ anchorDate, onDayClick }) {
  const year = useMemo(() => startOfYear(anchorDate), [anchorDate]);
  const months = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => addMonths(year, i));
  }, [year]);

  return (
    <div className="grid gap-3 pt-2 sm:grid-cols-3 lg:grid-cols-4">
      {months.map((m) => (
        <MiniMonth key={format(m, "yyyy-MM")} month={m} onDayClick={onDayClick} />
      ))}
    </div>
  );
}
