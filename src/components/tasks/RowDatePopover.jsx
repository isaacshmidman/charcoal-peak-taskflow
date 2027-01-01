/**
 * @file Changing a date from a row: the month where the task is, the quick
 * days, and "Clear date". Picking the day it is already on only closes it.
 */
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import QuickDays from "@/components/tasks/QuickDays";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { useWeekStart } from "@/lib/device-prefs";

/**
 * @param {{
 *   value?: string,
 *   onChange: (day: string) => void,      // "" clears the date
 *   align?: "start" | "center" | "end",
 *   children: import("react").ReactNode,  // the button that opens it
 * }} props
 */
export default function RowDatePopover({ value = "", onChange, align = "end", children }) {
  const [open, setOpen] = useState(false);
  const weekStart = useWeekStart();
  const pick = (day) => {
    setOpen(false);
    if (day !== value) onChange(day);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      {/* A press in here is not a press on the row behind. */}
      <PopoverContent className="w-auto p-0" align={align} onClick={(e) => e.stopPropagation()}>
        <Calendar
          mode="single"
          weekStartsOn={weekStart}
          selected={value ? fromDateStr(value) : undefined}
          defaultMonth={value ? fromDateStr(value) : undefined}
          // Nothing comes back for the day already picked.
          onSelect={(date) => pick(date ? toDateStr(date) : value)}
          showOutsideDays
          fixedWeeks
        />
        <div className="border-t border-border-hairline p-2">
          <QuickDays value={value} onPick={pick} />
          {value && (
            <Button type="button" variant="ghost" size="sm" className="mt-1 h-8 w-full text-xs text-ink-500 dark:text-ink-400" onClick={() => pick("")}>
              Clear date
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
