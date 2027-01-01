/**
 * @file Today, Tomorrow, Next week (the coming Monday), as buttons. The list
 * itself is lib/quick-days.js.
 */
import React from "react";
import { Button } from "@/components/ui/button";
import { quickDays, sayDay } from "@/lib/quick-days";
import { cn } from "@/lib/utils";

/** @param {{ value?: string, onPick: (day: string) => void, className?: string }} props */
export default function QuickDays({ value, onPick, className }) {
  return (
    <div className={cn("flex items-center justify-between gap-1", className)}>
      {quickDays().map((day) => (
        <Button
          key={day.id}
          type="button"
          variant="ghost"
          size="sm"
          title={sayDay(day.date)}
          aria-pressed={value === day.date}
          className={cn("h-8 flex-1 px-2 text-xs", value === day.date && "bg-selected")}
          onClick={() => onPick(day.date)}
        >
          {day.label}
        </Button>
      ))}
    </div>
  );
}
