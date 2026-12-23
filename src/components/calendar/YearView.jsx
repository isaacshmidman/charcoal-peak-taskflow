// @ts-check
/**
 * @file The year as a mountain range: a peak for each month, as high as
 * what was finished in it, and the months themselves on the ground below.
 * Any day opens in the day view.
 */
import { useMemo } from "react";
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { format } from "date-fns/format";
import { isSameMonth } from "date-fns/isSameMonth";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfWeek } from "date-fns/startOfWeek";
import { startOfYear } from "date-fns/startOfYear";
import { Hills, Peak } from "@/components/sky/Scene";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTodayStart } from "@/hooks/useTodayStart";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";
import { yearShape } from "@/lib/year";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const W = 1440;
const H = 300;

/** @type {import("@/components/sky/Scene").Hill[]} */
const FAR = [{ on: 0, y: 190, amp: 90, seed: 14 }];
/** @type {import("@/components/sky/Scene").Hill[]} */
const FOOT = [{ on: 5, y: 284, amp: 14, seed: 8, trees: 44, treeHeight: 30 }];

/** @param {{ months: number[], now: number }} props  `now`: this month, or -1 in another year */
function Range({ months, now }) {
  const phone = useIsMobile();
  const most = Math.max(1, ...months);
  // The lower ones in front, so none is lost behind its neighbour.
  const order = months.map((count, month) => ({ count, month })).sort((a, b) => b.count - a.count);
  const width = phone ? 620 : W;
  const step = width / 12.6;
  return (
    <svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="year-range" className="absolute inset-0 h-full w-full">
      {order.map(({ count, month }) => count > 0 && (
        <Peak
          key={month}
          x={(month + 0.8) * step}
          base={H}
          width={step * (0.72 + (count / most) * 0.35)}
          height={44 + (count / most) * 206}
          snow={count / most > 0.6}
          lit={`var(--edge-${month === now ? 4 : [2, 3][month % 2]})`}
          shade={`var(--hill-${month === now ? 4 : [2, 3][month % 2]})`}
        />
      ))}
    </svg>
  );
}

/**
 * @param {{ month: Date, today: string, finished: number, finishedOn: Set<string>, dueOn: Set<string>, onDayClick?: (dateStr: string) => void }} props
 */
function MiniMonth({ month, today, finished, finishedOn, dueOn, onDayClick }) {
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
    // Always 42 cells (6 rows of 7), so every month is the same height.
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);
  return (
    <section aria-label={format(month, "MMMM")}>
      <h3 className="pb-1 text-[1.2rem] font-semibold tracking-[-0.02em] text-ink-50">
        {format(month, "MMMM")} {finished > 0 && <span className="text-[15px] font-normal tracking-normal tabular-nums text-ink-300">{finished}</span>}
      </h3>
      <div className="mb-0.5 grid grid-cols-7 gap-0.5 text-center text-[11px] text-ink-300" aria-hidden="true">
        {WEEKDAY_LETTERS.map((letter, i) => <div key={i}>{letter}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const key = toDateStr(day);
          // Another month's days only fill the week out.
          if (!isSameMonth(day, month)) return <span key={key} aria-hidden="true" className="aspect-square" />;
          const done = finishedOn.has(key);
          const due = dueOn.has(key);
          return (
            <button
              type="button"
              key={key}
              onClick={() => onDayClick?.(key)}
              aria-label={[format(day, "EEEE, MMMM d"), key === today && "today", done && "something finished", due && "something due"].filter(Boolean).join(", ")}
              className={cn(
                "flex aspect-square max-h-10 items-center justify-center rounded-full text-[13px] tabular-nums text-ink-200 outline-none transition-colors hover:bg-[var(--edge-3)] hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400",
                done && "bg-[var(--edge-5)] font-medium text-ink-50",
                due && "font-medium text-ink-50 ring-[1.5px] ring-inset ring-ink-300",
                key === today && "bg-sun-400 font-semibold text-ink-900 ring-0 hover:bg-sun-300 hover:text-ink-900",
              )}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * @param {{ anchorDate: Date, tasks: Array<Record<string, any>>, onDayClick?: (dateStr: string) => void }} props
 */
export default function YearView({ anchorDate, tasks, onDayClick }) {
  const year = anchorDate.getFullYear();
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonths(startOfYear(new Date(year, 0, 1)), i)), [year]);
  const shape = useMemo(() => yearShape(tasks, year), [tasks, year]);
  const todayStart = useTodayStart();
  const today = toDateStr(todayStart);
  const now = todayStart.getFullYear() === year ? todayStart.getMonth() : -1;
  const most = Math.max(...shape.months);
  const highest = shape.months.indexOf(most);
  return (
    <div className="relative -mx-[var(--gutter)] flex flex-1 flex-col">
      <p className="on-sky relative z-10 min-h-[2.6rem] max-w-xl px-[var(--gutter)] pt-2 text-[15px] text-ink-800 dark:text-ink-200 sm:text-[17px]">
        {most > 0
          ? `Each peak is what you finished that month. ${format(months[highest], "MMMM")} ${highest === now ? "is" : "was"} the highest: ${most}.`
          : "A peak rises here for each month you finish something in."}
      </p>
      <div className="relative -mt-3 h-[9.5rem] shrink-0 sm:h-[17rem]">
        <Hills hills={FAR} height={H} />
        <Range months={shape.months} now={now} />
        <Hills hills={FOOT} height={H} />
      </div>
      <div className="land land-5 dark relative -mt-px grid flex-1 content-start gap-x-10 gap-y-8 px-[var(--gutter)] pb-28 pt-4 sm:grid-cols-2 sm:pb-12 md:grid-cols-3 xl:grid-cols-4">
        {months.map((month, i) => (
          <MiniMonth
            key={format(month, "yyyy-MM")}
            month={month}
            today={today}
            finished={shape.months[i]}
            finishedOn={shape.finishedOn}
            dueOn={shape.dueOn}
            onDayClick={onDayClick}
          />
        ))}
      </div>
    </div>
  );
}
