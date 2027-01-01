/**
 * @file Changing a date from a row: the quick days, each with the day it
 * means, then the month where the task is, and "Clear date". A pop-up beside
 * the row; on a phone a sheet at the foot. Picking the day it is already on
 * only closes it.
 *
 * With it open, typing a day's name, a number or "jan 5" lights that day and
 * Enter takes it. With too little room under the row it opens as the quick
 * days only, and "Another day" brings the month in the same place.
 */
import React, { useRef, useState } from "react";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { useWeekStart } from "@/lib/device-prefs";
import { quickDays } from "@/lib/quick-days";
import { typedDay } from "@/lib/typed-day";
import { cn } from "@/lib/utils";

/** The height the pop-up needs under a row to show its month too. */
const WHOLE = 530;

/**
 * @param {{
 *   value?: string,
 *   onChange: (day: string) => void,      // "" clears the date
 *   align?: "start" | "center" | "end",
 *   children: import("react").ReactNode,  // the button that opens it
 *   more?: { label: string, disabled?: boolean, run: () => void }[],  // under the quick days
 * }} props
 */
export default function RowDatePopover({ value = "", onChange, align = "end", children, more = [] }) {
  const [open, setOpen] = useState(false);
  const weekStart = useWeekStart();
  const phone = useIsMobile();
  const pick = (day) => {
    setOpen(false);
    if (day !== value) onChange(day);
  };
  const trigger = useRef(null);
  // No room below for the month: it waits behind "Another day".
  const [short, setShort] = useState(false);
  const [asked, setAsked] = useState(false);
  const [month, setMonth] = useState(/** @type {Date | undefined} */ (undefined));
  const [typed, setTyped] = useState("");
  const meant = typedDay(typed);

  const change = (next) => {
    if (next) {
      const under = window.innerHeight - (trigger.current?.getBoundingClientRect().bottom ?? 0);
      setShort(!phone && under < WHOLE);
      setAsked(false);
      setMonth(value ? fromDateStr(value) : new Date());
      setTyped("");
    }
    setOpen(next);
  };

  /** Letters and numbers say a day; Enter takes it. */
  const type = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") {
      // Not the press of whatever button has the focus.
      if (!typed) return;
      e.preventDefault();
      if (meant) pick(meant);
    } else if (e.key === "Backspace" && typed) {
      e.preventDefault();
      setTyped(typed.slice(0, -1));
    } else if (/^[a-z0-9 ]$/i.test(e.key) && (typed || e.key !== " ")) {
      e.preventDefault();
      setTyped(typed + e.key);
    }
  };
  /** Escape takes the words away first, then closes. */
  const escape = (e) => {
    if (!typed) return;
    e.preventDefault();
    setTyped("");
  };

  const grid = !short || asked || !!typed;
  const choices = () => (
    <>
      {/* Always here, so what comes into it is read out. */}
      <p aria-live="polite" className="max-w-[17rem] px-4 pt-3 text-xs text-ink-500 empty:hidden dark:text-ink-400">
        {!typed ? "" : meant ? <><span className="font-medium text-ink-900 dark:text-ink-100">{format(fromDateStr(meant), "EEE, MMM d, yyyy")}</span>. Enter takes it.</> : `No day for “${typed}” yet.`}
      </p>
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
              className={cn(
                "w-full justify-between gap-6 px-3 font-medium", phone ? "h-12 text-base" : "h-9 text-sm", value === day.date && "bg-selected",
                meant === day.date && "bg-selected ring-2 ring-inset ring-sun-500"
              )}
              onClick={() => pick(day.date)}
            >
              <span>{day.label}</span>
              <span className="font-normal tabular-nums text-ink-500 dark:text-ink-400">{means}</span>
            </Button>
          );
        })}
        {more.map(({ label, disabled, run }) => (
          <Button key={label} type="button" variant="ghost" disabled={disabled} className={cn("w-full justify-start px-3 font-medium", phone ? "h-12 text-base" : "h-9 text-sm")} onClick={() => { setOpen(false); run(); }}>
            {label}
          </Button>
        ))}
      </div>
      {grid ? (
        <div className="flex justify-center border-t border-border-hairline">
          <Calendar
            mode="single"
            weekStartsOn={weekStart}
            selected={value ? fromDateStr(value) : undefined}
            month={meant ? fromDateStr(meant) : month}
            onMonthChange={(next) => { setTyped(""); setMonth(next); }}
            modifiers={meant ? { typed: fromDateStr(meant) } : undefined}
            modifiersClassNames={{ typed: "bg-selected ring-2 ring-inset ring-sun-500" }}
            // Asked for in place, so the keyboard goes into it.
            initialFocus={asked}
            // Nothing comes back for the day already picked.
            onSelect={(date) => pick(date ? toDateStr(date) : value)}
            showOutsideDays
            fixedWeeks
          />
        </div>
      ) : (
        <div className="border-t border-border-hairline p-2">
          <Button type="button" variant="ghost" className="h-9 w-full justify-start px-3 text-sm font-medium" onClick={() => setAsked(true)}>
            Another day
          </Button>
        </div>
      )}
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
      <Dialog open={open} onOpenChange={change}>
        <DialogTrigger asChild>{children}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          onClick={stay}
          onKeyDown={type}
          onEscapeKeyDown={escape}
          className="bottom-0 left-0 top-auto block max-h-[90dvh] max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-3xl p-0 pb-[env(safe-area-inset-bottom)] data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-left-0 data-[state=open]:slide-in-from-top-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
        >
          <DialogTitle className="px-5 pt-4 text-base">Date</DialogTitle>
          {choices()}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild ref={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        className="max-h-[var(--radix-popover-content-available-height)] w-auto min-w-[15rem] overflow-y-auto p-0"
        align={align}
        // Never over the bar along the top.
        collisionPadding={{ top: 72, bottom: 8, left: 8, right: 8 }}
        onClick={stay}
        onKeyDown={type}
        onEscapeKeyDown={escape}
      >
        {choices()}
      </PopoverContent>
    </Popover>
  );
}
