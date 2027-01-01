// @ts-check
/**
 * @file The menu a right-press (or the Menu key) opens on a task or on one of
 * its parts. Every line of it is also somewhere else; this is the short way.
 * Mounted on first use, so a long list pays nothing for it.
 */
import React from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { format } from "date-fns/format";
import { ArrowUpRight, Calendar, CalendarOff, CalendarPlus, Check, ClipboardCopy, Copy, ListChecks, MountainSnow, SquareArrowOutUpRight, Trash2, Undo2 } from "lucide-react";
import PointMenu from "@/components/PointMenu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useTaskActions } from "@/hooks/useTaskActions";
import { climbShown } from "@/lib/climb/shown";
import { climbPath } from "@/lib/world/parts";
import { fromDateStr } from "@/lib/dates";
import { quickDays } from "@/lib/quick-days";
import { isReadOnlyTask } from "@/lib/task-filters";

/**
 * @typedef {Record<string, any>} Task
 * @param {{
 *   menu: ReturnType<typeof import("@/components/PointMenu").usePointMenu>,
 *   task: Task,
 *   done: boolean,
 *   onOpen: (task: Task) => void,
 *   onToggle: () => void,
 *   onUpdate?: (task: Task, changes: Task) => void,
 *   onDelete?: (task: Task) => void,
 *   onChoose?: (task: Task) => void,
 * }} props
 */
export default function RowMenu({ menu, task, done, onOpen, onToggle, onUpdate, onDelete, onChoose }) {
  const actions = useTaskActions();
  const routed = useInRouterContext();
  const readOnly = isReadOnlyTask(task);
  const part = !!task.parent_id;
  const change = onUpdate || actions.update;
  const drop = onDelete || actions.remove;
  const climb = routed && !part && !done && !readOnly && task.external_kind !== "event" && climbShown();
  const icon = "h-4 w-4 text-ink-500 dark:text-ink-400";

  return (
    <>
      <PointMenu menu={menu} label={task.title || "Task"}>
        <DropdownMenuItem onSelect={() => onOpen(task)}><ArrowUpRight className={icon} />Open</DropdownMenuItem>
        {!readOnly && task.source_kind !== "event" && (
          <DropdownMenuItem onSelect={onToggle}>
            {done ? <><Undo2 className={icon} />Not done</> : <><Check className={icon} />Done</>}
          </DropdownMenuItem>
        )}
        {part && !readOnly && (
          <DropdownMenuItem onSelect={() => actions.makeOwn(task)}><SquareArrowOutUpRight className={icon} />Make it its own task</DropdownMenuItem>
        )}
        {!done && !readOnly && !part && (
          <>
            <DropdownMenuSeparator />
            {quickDays().map((day) => (
              <DropdownMenuItem key={day.id} className="justify-between gap-6" onSelect={() => change(task, { due_date: day.date })}>
                <span className="flex items-center gap-2"><Calendar className={icon} />{day.label}</span>
                <span className="text-xs tabular-nums text-ink-500 dark:text-ink-400">{format(fromDateStr(day.date), "EEE d")}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem disabled={!task.due_date} onSelect={() => change(task, { due_date: "" })}><CalendarOff className={icon} />No date</DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        {!part && <DropdownMenuItem onSelect={() => actions.copy(task)}><Copy className={icon} />Make a copy</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => actions.copyText(task)}><ClipboardCopy className={icon} />Copy as text</DropdownMenuItem>
        {!part && !readOnly && task.external_kind !== "event" && (
          <DropdownMenuItem onSelect={() => actions.followUp(task)}><CalendarPlus className={icon} />Follow up in a week</DropdownMenuItem>
        )}
        {climb && (
          <DropdownMenuItem asChild>
            <Link to={climbPath(task.id)}><MountainSnow className={icon} />Climb it</Link>
          </DropdownMenuItem>
        )}
        {onChoose && <DropdownMenuItem onSelect={() => onChoose(task)}><ListChecks className={icon} />Choose several</DropdownMenuItem>}
        {!readOnly && (
          <DropdownMenuItem className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-300" onSelect={() => drop(task)}>
            <Trash2 className="h-4 w-4" />Delete
          </DropdownMenuItem>
        )}
      </PointMenu>
      {actions.dialogs}
    </>
  );
}
