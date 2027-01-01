/**
 * @file The bar at the foot while rows are picked (hooks/useChoosing.js):
 * Done, Date and Delete, each with one Undo for them all.
 */
import React from "react";
import { CalendarDays, Check, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import RowDatePopover from "@/components/tasks/RowDatePopover";

export default function ChooseBar({ picked, actions }) {
  const { chosen, active, clear } = picked;
  if (!active) return null;
  const act = (run) => { run(chosen); clear(); };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 lg:bottom-6 lg:left-[var(--picture,0px)]">
      <div role="toolbar" aria-label="Chosen tasks" data-testid="choose-bar" className="pointer-events-auto flex items-center gap-1 rounded-full border border-border-hairline bg-popover py-1.5 pl-4 pr-1.5 text-popover-foreground shadow-pop">
        <span className="mr-1 whitespace-nowrap text-sm font-medium" aria-live="polite">{chosen.length} chosen</span>
        <Button type="button" variant="ghost" className="h-10 gap-1.5 px-3" onClick={() => act(actions.many.done)}>
          <Check className="h-4 w-4" aria-hidden="true" />Done
        </Button>
        <RowDatePopover align="center" onChange={(day) => act((tasks) => actions.many.date(tasks, day))}>
          <Button type="button" variant="ghost" className="h-10 gap-1.5 px-3">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />Date
          </Button>
        </RowDatePopover>
        <Button type="button" variant="ghost" className="h-10 gap-1.5 px-3 hover:text-red-600" onClick={() => act(actions.many.remove)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />Delete
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Stop choosing" title="Stop choosing" className="h-10 w-10" onClick={clear}>
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
