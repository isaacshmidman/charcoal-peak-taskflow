/**
 * @file Changing a date from a row: the quick days, each with the day it
 * means, then the month where the task is, and "Clear date". A pop-up beside
 * the row; on a phone a sheet at the foot. Picking the day it is already on
 * only closes it.
 */
import React, { useState } from "react";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { useWeekStart } from "@/lib/device-prefs";
import { quickDays } from "@/lib/quick-days";
import { cn } from "@/lib/utils";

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
  const phone = useIsMobile();
  const pick = (day) => {
    setOpen(false);
    if (day !== value) onChange(day);
  };

  const choices = () => (
    <>
      <div className="flex flex-col p-2">
        {quickDays().map((day) => {
          const means = format(fromDateStr(day.date), "EEE d");
          return (
            <Button
              key={day.id}
              type="button"
              variant="ghost"
              aria-label={`${day.label}, ${means}`}
              aria-pressed={value === day.date}
              className={cn("w-full justify-between gap-6 px-3 font-medium", phone ? "h-12 text-base" : "h-9 text-sm", value === day.date && "bg-selected")}
              onClick={() => pick(day.date)}
            >
              <span>{day.label}</span>
              <span className="font-normal tabular-nums text-ink-500 dark:text-ink-400">{means}</span>
            </Button>
          );
        })}
      </div>
      <div className="flex justify-center border-t border-border-hairline">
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
      </div>
      {value && (
        <div className="border-t border-border-hairline p-2">
          <Button type="button" variant="ghost" className={cn("w-full text-ink-500 dark:text-ink-400", phone ? "h-12 text-base" : "h-8 text-xs")} onClick={() => pick("")}>
            Clear date
          </Button>
        </div>
      )}
    </>
  );

  // A press in either is not a press on the row behind.
  const stay = (e) => e.stopPropagation();

  if (phone) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          onClick={stay}
          className="bottom-0 left-0 top-auto block max-h-[90dvh] max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-3xl p-0 pb-[env(safe-area-inset-bottom)] data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-left-0 data-[state=open]:slide-in-from-top-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
        >
          <DialogTitle className="px-5 pt-4 text-base">Date</DialogTitle>
          {choices()}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="max-h-[var(--radix-popover-content-available-height)] w-auto overflow-y-auto p-0" align={align} onClick={stay}>
        {choices()}
      </PopoverContent>
    </Popover>
  );
}
