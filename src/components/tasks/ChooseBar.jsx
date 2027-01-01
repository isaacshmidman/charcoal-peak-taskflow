// @ts-check
/**
 * @file The bar at the foot while rows are picked (hooks/useChoosing.js):
 * how many, "All", what can be done with them, and a way out. Each act ends
 * the choosing and offers one Undo for all of them, and j goes on down the
 * list from where they were.
 *
 * A list of open tasks gives `actions` (hooks/useTaskActions) and gets Done,
 * Date (also a day or a week later, each from its own), Tag, More and Delete.
 * The same five however many are chosen, so none moves under the finger.
 * Any other list says its own:
 *
 *   <ChooseBar picked={picked} buttons={[{ label: "Open again", icon: RotateCcw, run: openAgain }]} />
 *
 * On a phone the buttons stand on a line of their own, a word under each.
 */
import React from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays, CalendarOff, Check, Clock, Copy, Ellipsis, MountainSnow, Tag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import RowDatePopover from "@/components/tasks/RowDatePopover";
import ChooseTag from "@/components/tasks/ChooseTag";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { climbShown } from "@/lib/climb/shown";
import { pushDays } from "@/lib/push-days";
import { parseTaskTime } from "@/lib/sort-helpers";
import { isReadOnlyTask } from "@/lib/task-filters";
import { openTask } from "@/lib/task-window";
import { climbPath } from "@/lib/world/parts";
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
 * The rest of what can be done: for one task what its right-press menu has,
 * which a phone has no way to; for several, what fits them all.
 * @param {{ chosen: any[], actions: any, act: (run: (chosen: any[]) => void) => void, children: React.ReactElement }} props
 */
function More({ chosen, actions, act, children }) {
  const routed = useInRouterContext();
  const one = chosen.length === 1 ? chosen[0] : null;
  const timed = chosen.filter((task) => parseTaskTime(task.task_time) != null).length;
  const climb = routed && one && !one.parent_id && one.status !== "done" && one.external_kind !== "event" && !isReadOnlyTask(one) && climbShown();
  const icon = "h-4 w-4 text-ink-500 dark:text-ink-400";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="center" side="top" className="min-w-[12rem]">
        {one && <DropdownMenuItem onSelect={() => act(() => openTask(one.id))}><ArrowUpRight className={icon} />Open</DropdownMenuItem>}
        {one && !one.parent_id && <DropdownMenuItem onSelect={() => act(() => actions.copy(one))}><Copy className={icon} />Make a copy</DropdownMenuItem>}
        {climb && (
          <DropdownMenuItem asChild>
            <Link to={climbPath(one.id)}><MountainSnow className={icon} />Climb it</Link>
          </DropdownMenuItem>
        )}
        {!one && timed > 1 && <DropdownMenuItem onSelect={() => act(actions.many.later)}><Clock className={icon} />An hour later</DropdownMenuItem>}
        <DropdownMenuItem
          disabled={!chosen.some((task) => task.due_date)}
          onSelect={() => act((tasks) => (tasks.length === 1 ? actions.moveDate(tasks[0], "") : actions.many.date(tasks, "")))}
        >
          <CalendarOff className={icon} />No date
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * What a list of open tasks offers.
 * @param {any} actions  from useTaskActions
 * @param {any[]} chosen
 * @param {(days: number) => void} push  on by some days, each from its own
 * @returns {ChooseButton[]}
 */
function taskButtons(actions, chosen, push) {
  const dateless = !chosen.some((task) => task.due_date);
  return [
    { label: "Done", icon: Check, run: actions.many.done },
    {
      label: "Date",
      icon: CalendarDays,
      ask: (act, button) => (
        <RowDatePopover
          align="center"
          onChange={(day) => act((tasks) => actions.many.date(tasks, day))}
          more={[
            { label: "A day later", disabled: dateless, run: () => push(1) },
            { label: "A week later", disabled: dateless, run: () => push(7) },
          ]}
        >
          {button}
        </RowDatePopover>
      ),
    },
    {
      label: "Tag",
      icon: Tag,
      ask: (act, button) => <ChooseTag onPick={(tag) => act((tasks) => actions.many.tag(tasks, tag))}>{button}</ChooseTag>,
    },
    { label: "More", icon: Ellipsis, ask: (act, button) => <More chosen={chosen} actions={actions} act={act}>{button}</More> },
    { label: "Delete", icon: Trash2, run: actions.many.remove, danger: true },
  ];
}

/**
 * Keep the keyboard's place when the chosen leave: focus the row before the
 * first of them, so j goes on to whatever now stands where they were. With
 * none before, j starts at the top, which is there.
 * @param {any[]} chosen
 */
function keepPlace(chosen) {
  const ids = new Set(chosen.map((task) => task.id));
  const rows = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-row-id]")]);
  const first = rows.findIndex((row) => ids.has(row.dataset.rowId || ""));
  const before = rows.slice(0, Math.max(0, first)).reverse().find((row) => !ids.has(row.dataset.rowId || ""));
  const id = before?.dataset.rowId;
  if (!id) return;
  // After what asked has closed and given the focus back to a button now gone.
  setTimeout(() => {
    const at = document.activeElement;
    if (at && at !== document.body && !at.closest("[data-testid='choose-bar']")) return;
    const row = [...document.querySelectorAll("[data-row-id]")].find((each) => /** @type {HTMLElement} */ (each).dataset.rowId === id);
    /** @type {HTMLElement | null | undefined} */ (row?.querySelector("[data-row-title]"))?.focus({ preventScroll: true });
  }, 250);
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
  const queryClient = useQueryClient();
  if (!active) return null;
  const act = (/** @type {(chosen: any[]) => void} */ run) => { keepPlace(chosen); run(chosen); clear(); };
  const push = (/** @type {number} */ days) => act((tasks) => {
    const every = /** @type {any[]} */ (queryClient.getQueryData(["tasks"]) || []);
    // As they are saved now, not as a row still shows them.
    pushDays(tasks.map((task) => every.find((each) => each.id === task.id) || task), every, days, actions.updateTask);
  });
  const shown = buttons ?? taskButtons(actions, chosen, push);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 lg:bottom-6 lg:left-[var(--picture,0px)]">
      <div role="toolbar" aria-label={label} data-testid="choose-bar" className="pointer-events-auto flex w-full max-w-sm flex-wrap items-center gap-1 rounded-3xl border border-border-hairline bg-popover p-1.5 text-popover-foreground shadow-pop sm:w-auto sm:max-w-none sm:flex-nowrap sm:rounded-full">
        <span className="min-w-[7rem] whitespace-nowrap pl-2.5 pr-1 text-sm font-medium tabular-nums" aria-live="polite">{chosen.length ? `${chosen.length} chosen` : "None chosen"}</span>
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
