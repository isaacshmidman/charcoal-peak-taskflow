// @ts-check
/**
 * @file "Added Dec 10, finished Dec 15" on a finished task's form. The finish,
 * pressed, opens the month, for the thing done yesterday and ticked today.
 */
import { useState } from "react";
import { format } from "date-fns/format";
import { subDays } from "date-fns/subDays";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * The same hour on another day, and never later than now.
 * @param {string} stamp  ISO
 * @param {Date} day
 * @param {Date} [now]
 */
export function finishedOn(stamp, day, now = new Date()) {
  const was = new Date(stamp);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate(), was.getHours(), was.getMinutes(), was.getSeconds());
  return (next > now ? now : next).toISOString();
}

/**
 * @param {{ value: string, onChange: (stamp: string) => void, added?: string }} props
 *   `value`: when it was finished, ISO. `added`: "Dec 10", said first when known.
 */
export default function FinishedOn({ value, onChange, added = "" }) {
  const [open, setOpen] = useState(false);
  const date = new Date(value);
  const today = new Date();
  const said = format(date, date.getFullYear() === today.getFullYear() ? "MMM d" : "MMM d, yyyy");
  const pick = (/** @type {Date} */ day) => {
    // The day it has already is no change.
    if (day.toDateString() !== date.toDateString()) onChange(finishedOn(value, day));
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
      {added && `Added ${added}, `}
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Choose another day"
          className="relative rounded underline decoration-ink-300 underline-offset-2 after:absolute after:-inset-2 hover:text-ink-800 dark:text-ink-400 dark:decoration-ink-600 dark:hover:text-ink-100"
        >
          {added ? "finished" : "Finished"} {said}
        </button>
      </PopoverTrigger>
      </p>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          disabled={{ after: today }}
          onSelect={(/** @type {Date | undefined} */ day) => { if (day) pick(day); }}
          showOutsideDays
          fixedWeeks
        />
        <div className="grid grid-cols-2 gap-1 border-t border-border-hairline p-2">
          {[["Yesterday", subDays(today, 1)], ["Today", today]].map(([label, day]) => (
            <Button key={String(label)} type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => pick(/** @type {Date} */ (day))}>
              {String(label)}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
