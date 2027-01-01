// @ts-check
/**
 * @file The month's name, which opens a small picker of months and years,
 * to go further than one step at a time.
 */
import { useState } from "react";
import { format } from "date-fns/format";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const arrow = "flex h-8 w-8 items-center justify-center rounded-full outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40";

/** @param {{ value: Date, onPick: (month: Date) => void, className?: string }} props */
export default function MonthPicker({ value, onPick, className }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(value.getFullYear());
  const now = new Date();
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setYear(value.getFullYear());
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Choose a month"
          className={cn("flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40", className)}
        >
          <span className="truncate" data-testid="calendar-range">{format(value, "MMMM yyyy")}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2" data-testid="month-picker">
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
                onClick={() => {
                  setOpen(false);
                  onPick(date);
                }}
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
      </PopoverContent>
    </Popover>
  );
}
