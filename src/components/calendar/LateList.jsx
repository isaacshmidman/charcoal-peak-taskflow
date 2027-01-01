// @ts-check
/**
 * @file "Still with you" on today's day: what is left from before, folded
 * under Any time until asked for. Each is a chip like any other, so it can be
 * dragged into an hour.
 */
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import MiniMiniTaskCard from "./MiniMiniTaskCard";

/**
 * @param {{ tasks: any[], priorities: any[], onTaskClick: (task: any) => void, onToggleDone?: (task: any) => void }} props
 */
export default function LateList({ tasks, priorities, onTaskClick, onToggleDone }) {
  const [open, setOpen] = useState(false);
  if (!tasks.length) return null;
  return (
    <div data-testid="calendar-still-here">
      <h3>
        <button type="button" aria-expanded={open} onClick={() => setOpen((was) => !was)} className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left text-[15px] font-semibold text-ink-50 outline-none focus-visible:ring-2 focus-visible:ring-sun-400">
          <ChevronRight className={cn("h-4 w-4 shrink-0", open && "rotate-90")} aria-hidden="true" />
          Still with you <span className="font-normal tabular-nums text-ink-300">{tasks.length}</span>
        </button>
      </h3>
      {open && (
        <div className="space-y-1 pb-1">
          {tasks.map((task) => (
            <MiniMiniTaskCard key={task.id} task={task} priorities={priorities} onClick={onTaskClick} onToggleDone={onToggleDone} />
          ))}
        </div>
      )}
    </div>
  );
}
