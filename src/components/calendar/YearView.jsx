// @ts-check
/**
 * @file The year as a mountain range: a peak for each month, as high as
 * what was finished in it, a dashed one for each month ahead with something
 * planned, and the months themselves on the ground below. A month's name
 * opens that month and a day opens in the day view; on a phone, where a day
 * is too small to press, the whole month is one button.
 */
import { useMemo } from "react";
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { format } from "date-fns/format";
import { isSameMonth } from "date-fns/isSameMonth";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfYear } from "date-fns/startOfYear";
import { Hills, Peak } from "@/components/sky/Scene";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTodayStart } from "@/hooks/useTodayStart";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";
import { yearShape } from "@/lib/year";
import { useWeekStart } from "@/lib/device-prefs";
import { weekdayOrder, weekRange } from "@/lib/week";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const W = 1440;
const H = 300;

/** @type {import("@/components/sky/Scene").Hill[]} */
const FAR = [{ on: 0, y: 190, amp: 90, seed: 14 }];
/** @type {import("@/components/sky/Scene").Hill[]} */
const FOOT = [{ on: 5, y: 284, amp: 14, seed: 8, trees: 44, treeHeight: 30 }];

/**
 * @param {{ months: number[], ahead: number[], now: number }} props  `ahead`: what is
 *   planned in each month still to come, 0 elsewhere. `now`: this month, or -1 in another year
 */
function Range({ months, ahead, now }) {
  const phone = useIsMobile();
  const most = Math.max(1, ...months, ...ahead);
  // The lower ones in front, so none is lost behind its neighbour.
  const order = months.map((count, month) => ({ count, month })).sort((a, b) => b.count - a.count);
  const width = phone ? 620 : W;
  const step = width / 12.6;
  const heightOf = (/** @type {number} */ count) => 44 + (count / most) * 206;
  const widthOf = (/** @type {number} */ count) => step * (0.72 + (count / most) * 0.35);
  return (
    <svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="year-range" className="absolute inset-0 h-full w-full">
      {ahead.map((count, month) => count > 0 && (
        <path
          key={month}
          data-testid="year-ahead"
          d={`M${(month + 0.8) * step - widthOf(count)} ${H}L${(month + 0.8) * step} ${H - heightOf(count)}L${(month + 0.8) * step + widthOf(count)} ${H}`}
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="5 6"
          vectorEffect="non-scaling-stroke"
          className="stroke-ink-700/50 dark:stroke-ink-200/50"
        />
      ))}
      {order.map(({ count, month }) => count > 0 && (
        <Peak
          key={month}
          x={(month + 0.8) * step}
          base={H}
          width={widthOf(count)}
          height={heightOf(count)}
          snow={count / most > 0.6}
          lit={`var(--edge-${month === now ? 4 : [2, 3][month % 2]})`}
          shade={`var(--hill-${month === now ? 4 : [2, 3][month % 2]})`}
        />
      ))}
    </svg>
  );
}

/**
 * @param {{ month: Date, today: string, finished: number, planned: number, finishedOn: Set<string>, dueOn: Set<string>,
 *   onDayClick?: (dateStr: string) => void, onMonthClick?: (month: Date) => void }} props
 */
function MiniMonth({ month, today, finished, planned, finishedOn, dueOn, onDayClick, onMonthClick }) {
  const phone = useIsMobile();
  const weekStartsOn = useWeekStart();
  const days = useMemo(() => {
    const { start } = weekRange(startOfMonth(month), weekStartsOn);
    // Always 42 cells (6 rows of 7), so every month is the same height.
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month, weekStartsOn]);
  const name = format(month, "MMMM");
  const count = finished > 0 ? finished : planned > 0 ? `${planned} planned` : null;
  const title = (
    <>
      {name} {count && <span className="text-[15px] font-normal tracking-normal tabular-nums text-ink-300">{count}</span>}
    </>
  );
  const heading = "pb-1 text-[1.2rem] font-semibold tracking-[-0.02em] text-ink-50";
  const grid = (
    <>
      <span className="mb-0.5 grid grid-cols-7 gap-0.5 text-center text-[11px] text-ink-300" aria-hidden="true">
        {weekdayOrder(weekStartsOn).map((day) => <span key={day}>{WEEKDAY_LETTERS[day]}</span>)}
      </span>
      <span className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const key = toDateStr(day);
          // Another month's days only fill the week out.
          if (!isSameMonth(day, month)) return <span key={key} aria-hidden="true" className="aspect-square" />;
          const done = finishedOn.has(key);
          const due = dueOn.has(key);
          const look = cn(
            "flex aspect-square max-h-10 items-center justify-center rounded-full text-[13px] tabular-nums text-ink-200",
            done && "bg-[var(--edge-5)] font-medium text-ink-50",
            due && "font-medium text-ink-50 ring-[1.5px] ring-inset ring-ink-300",
            key === today && "bg-sun-400 font-semibold text-ink-900 ring-0",
          );
          const marks = { "data-today-number": key === today ? "" : undefined, "data-print-mark": done || due ? "" : undefined };
          if (phone) return <span key={key} className={look} {...marks}>{format(day, "d")}</span>;
          return (
            <button
              type="button"
              key={key}
              onClick={() => onDayClick?.(key)}
              aria-label={[format(day, "EEEE, MMMM d"), key === today && "today", done && "something finished", due && "something due"].filter(Boolean).join(", ")}
              className={cn(
                look,
                "outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sun-400",
                key === today ? "hover:bg-sun-300" : "hover:bg-[var(--edge-3)] hover:text-ink-50",
              )}
              {...marks}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </span>
    </>
  );

  if (phone) {
    return (
      <button
        type="button"
        onClick={() => onMonthClick?.(month)}
        aria-label={[`Open ${name}`, finished > 0 && `${finished} finished`, planned > 0 && `${planned} planned`].filter(Boolean).join(", ")}
        className="block w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-sun-400"
      >
        <span className={cn("block", heading)}>{title}</span>
        {grid}
      </button>
    );
  }
  return (
    <section aria-label={name}>
      <h3 className={heading}>
        <button type="button" onClick={() => onMonthClick?.(month)} title={`Open ${name}`} className="-mx-1.5 rounded-full px-1.5 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-sun-400">
          {title}
        </button>
      </h3>
      {grid}
    </section>
  );
}

/**
 * @param {{ anchorDate: Date, tasks: Array<Record<string, any>>, onDayClick?: (dateStr: string) => void, onMonthClick?: (month: Date) => void }} props
 */
export default function YearView({ anchorDate, tasks, onDayClick, onMonthClick }) {
  const year = anchorDate.getFullYear();
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonths(startOfYear(new Date(year, 0, 1)), i)), [year]);
  const shape = useMemo(() => yearShape(tasks, year), [tasks, year]);
  const todayStart = useTodayStart();
  const today = toDateStr(todayStart);
  const now = todayStart.getFullYear() === year ? todayStart.getMonth() : -1;
  const most = Math.max(...shape.months);
  const highest = shape.months.indexOf(most);
  const isAhead = (/** @type {number} */ month) => year > todayStart.getFullYear() || (now >= 0 && month > now);
  const ahead = shape.planned.map((count, month) => (isAhead(month) ? count : 0));
  return (
    <div className="relative -mx-[var(--gutter)] flex flex-1 flex-col">
      <p className="on-sky relative z-10 min-h-[2.6rem] max-w-xl px-[var(--gutter)] pt-2 text-[15px] text-ink-800 dark:text-ink-200 sm:text-[17px]">
        Each peak is as tall as what you finished in it.
        {most > 0 && ` ${format(months[highest], "MMMM")} ${highest === now ? "is" : "was"} the highest: ${most}.`}
        {ahead.some(Boolean) && " A dashed one is what is planned."}
      </p>
      <div data-print-range="" className="relative -mt-3 h-[9.5rem] shrink-0 sm:h-[17rem]">
        <Hills hills={FAR} height={H} />
        <Range months={shape.months} ahead={ahead} now={now} />
        <Hills hills={FOOT} height={H} />
      </div>
      <div className="land land-5 dark relative -mt-px grid flex-1 content-start gap-x-10 gap-y-8 px-[var(--gutter)] pb-28 pt-4 sm:grid-cols-2 sm:pb-12 md:grid-cols-3 xl:grid-cols-4">
        {months.map((month, i) => (
          <MiniMonth
            key={format(month, "yyyy-MM")}
            month={month}
            today={today}
            finished={shape.months[i]}
            planned={ahead[i]}
            finishedOn={shape.finishedOn}
            dueOn={shape.dueOn}
            onDayClick={onDayClick}
            onMonthClick={onMonthClick}
          />
        ))}
      </div>
    </div>
  );
}
