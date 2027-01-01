// @ts-check
/**
 * @file The bar at the foot while rows are picked (hooks/useChoosing.js):
 * how many, "All", what can be done with them, and a way out. Each act ends
 * the choosing and offers one Undo for all of them.
 *
 * A list of open tasks gives `actions` (hooks/useTaskActions) and gets Done,
 * Date, Tag, "An hour later" (with several that have times) and Delete. Any
 * other list says its own:
 *
 *   <ChooseBar picked={picked} buttons={[{ label: "Open again", icon: RotateCcw, run: openAgain }]} />
 *
 * On a phone the buttons stand on a line of their own, a word under each.
 */
import React from "react";
import { CalendarDays, Check, Clock, Tag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import RowDatePopover from "@/components/tasks/RowDatePopover";
import ChooseTag from "@/components/tasks/ChooseTag";
import { parseTaskTime } from "@/lib/sort-helpers";
import { cn } from "@/lib/utils";

/**
 * @typedef {{
 *   label: string,
 *   short?: string,           // under the picture on a phone, when the label is long
 *   icon: React.ComponentType<any>,
 *   run?: (chosen: any[]) => void,
 *   ask?: (act: (run: (chosen: any[]) => void) => void, button: React.ReactElement) => React.ReactNode,
 *   danger?: boolean,
 * }} ChooseButton
 *   `ask` wraps the button in a pop-up that finds out more first, and calls `act`.
 */

/**
 * What a list of open tasks offers.
 * @param {any} actions  from useTaskActions
 * @param {any[]} chosen
 * @returns {ChooseButton[]}
 */
function taskButtons(actions, chosen) {
  const timed = chosen.filter((task) => parseTaskTime(task.task_time) != null).length;
  return [
    { label: "Done", icon: Check, run: actions.many.done },
    {
      label: "Date",
      icon: CalendarDays,
      ask: (act, button) => <RowDatePopover align="center" onChange={(day) => act((tasks) => actions.many.date(tasks, day))}>{button}</RowDatePopover>,
    },
    {
      label: "Tag",
      icon: Tag,
      ask: (act, button) => <ChooseTag onPick={(tag) => act((tasks) => actions.many.tag(tasks, tag))}>{button}</ChooseTag>,
    },
    ...(timed > 1 ? [{ label: "An hour later", short: "1 hr later", icon: Clock, run: actions.many.later }] : []),
    { label: "Delete", icon: Trash2, run: actions.many.remove, danger: true },
  ];
}

/**
 * @param {{
 *   picked: { chosen: any[], active: boolean, everything: boolean, clear: () => void, all: () => void },
 *   actions?: any,
 *   buttons?: ChooseButton[],
 *   label?: string,        // what the bar is of, for a screen reader
 * }} props
 */
export default function ChooseBar({ picked, actions, buttons, label = "Chosen tasks" }) {
  const { chosen, active, everything, clear, all } = picked;
  if (!active) return null;
  const act = (/** @type {(chosen: any[]) => void} */ run) => { run(chosen); clear(); };
  const shown = buttons ?? taskButtons(actions, chosen);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 lg:bottom-6 lg:left-[var(--picture,0px)]">
      <div role="toolbar" aria-label={label} data-testid="choose-bar" className="pointer-events-auto flex w-full max-w-sm flex-wrap items-center gap-1 rounded-3xl border border-border-hairline bg-popover p-1.5 text-popover-foreground shadow-pop sm:w-auto sm:max-w-none sm:flex-nowrap sm:rounded-full">
        <span className="whitespace-nowrap pl-2.5 pr-1 text-sm font-medium tabular-nums" aria-live="polite">{chosen.length ? `${chosen.length} chosen` : "None chosen"}</span>
        <Button type="button" variant="ghost" className="h-10 px-3" title="Choose all (Ctrl or Cmd A)" disabled={everything} onClick={all}>
          All
        </Button>
        <div className="order-last grid w-full auto-cols-fr grid-flow-col gap-1 sm:order-none sm:flex sm:w-auto">
          {shown.map(({ label: name, short, icon: Icon, run, ask, danger }) => {
            const button = (
              <Button
                type="button"
                variant="ghost"
                aria-label={name}
                disabled={!chosen.length}
                className={cn("h-auto min-h-12 min-w-0 flex-col gap-1 px-1 py-1.5 text-[11px] sm:h-10 sm:min-h-0 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-sm", danger && "hover:text-red-600 dark:hover:text-red-400")}
                onClick={run ? () => act(run) : undefined}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="max-w-full truncate sm:hidden">{short ?? name}</span>
                <span className="hidden sm:inline">{name}</span>
              </Button>
            );
            return <React.Fragment key={name}>{ask ? ask(act, button) : button}</React.Fragment>;
          })}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Stop choosing" title="Stop choosing" className="ml-auto h-10 w-10 shrink-0 sm:ml-0" onClick={clear}>
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
