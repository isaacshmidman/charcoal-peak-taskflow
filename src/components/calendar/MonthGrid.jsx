// @ts-check
/**
 * @file A year and its twelve months to choose one from, for the calendar's
 * own month name and the pop-up month's.
 */
import { useState } from "react";
import { format } from "date-fns/format";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const arrow = "flex h-8 w-8 items-center justify-center rounded-full outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40";

/** @param {{ value: Date, onPick: (month: Date) => void }} props  value: the month now looked at */
export default function MonthGrid({ value, onPick }) {
  const [year, setYear] = useState(value.getFullYear());
  const now = new Date();
  return (
    <>
      <div className="flex items-center justify-between pb-1">
        <button type="button" className={arrow} aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold tabular-nums" aria-live="polite">{year}</span>
        <button type="button" className={arrow} aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 12 }, (_, month) => {
          const date = new Date(year, month, 1);
          const chosen = year === value.getFullYear() && month === value.getMonth();
          const current = year === now.getFullYear() && month === now.getMonth();
          return (
            <button
              key={month}
              type="button"
              aria-label={format(date, "MMMM yyyy")}
              aria-current={chosen ? "date" : undefined}
              onClick={() => onPick(date)}
              className={cn(
                "rounded-lg py-2 text-sm outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40",
                current && "font-semibold underline decoration-sun-500 decoration-2 underline-offset-4",
                chosen && "bg-chosen font-semibold text-chosen-foreground hover:bg-chosen",
              )}
            >
              {format(date, "MMM")}
            </button>
          );
        })}
      </div>
    </>
  );
}
