/** @file Under "Clear skies": the next few things, each with its day, and a way to do it now. */
import React from "react";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/dates";
import { compareDueDateTime } from "@/lib/sort-helpers";

export default function NextUp({ tasks, todayStart, onOpen, onBring }) {
  const next = tasks
    .filter((task) => task.due_date && new Date(`${task.due_date}T00:00:00`) > todayStart)
    .sort((a, b) => compareDueDateTime(a, b))
    .slice(0, 3);
  if (!next.length) return null;
  return (
    <ul aria-label="Next up" className="max-w-lg pb-2">
      {next.map((task) => (
        <li key={task.id} className="flex items-center gap-2">
          <button type="button" onClick={() => onOpen(task)} className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded text-left">
            <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-ink-50 underline-offset-4 group-hover:underline group-focus-visible:underline">{task.title}</span>
            <span className="shrink-0 text-[13px] tabular-nums text-ink-300">{dayLabel(task.due_date)}</span>
          </button>
          <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 border-ink-300/50 bg-transparent px-2.5 text-xs [@media(pointer:coarse)]:h-11" aria-label={`Bring to today: ${task.title}`} onClick={() => onBring(task)}>
            Bring to today
          </Button>
        </li>
      ))}
    </ul>
  );
}
