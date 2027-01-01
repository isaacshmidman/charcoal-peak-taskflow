// @ts-check
/**
 * @file The month's name, which opens a small picker of months and years,
 * to go further than one step at a time.
 */
import { useState } from "react";
import { format } from "date-fns/format";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import MonthGrid from "./MonthGrid";

/** @param {{ value: Date, onPick: (month: Date) => void, className?: string }} props */
export default function MonthPicker({ value, onPick, className }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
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
        <MonthGrid value={value} onPick={(month) => { setOpen(false); onPick(month); }} />
      </PopoverContent>
    </Popover>
  );
}
