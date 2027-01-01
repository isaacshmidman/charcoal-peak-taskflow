// @ts-nocheck
/**
 * @file "Still with you": what was left behind on earlier days, and one
 * thing to do about it. Every late task is here in the page's own order,
 * ticked; the ticked ones come along to today, or lose their date. With more
 * than ten (back after a while) none start ticked: taking a few is easier
 * than leaving most. What was ticked or unticked is remembered while the
 * page is open. Not now always closes.
 */
import React, { useState } from "react";
import { format } from "date-fns/format";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FlaggedTitle } from "@/components/tasks/Flag";
import { Hills, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { fromDateStr, lateLabel } from "@/lib/dates";

/** More late than this and they start unticked. */
const MANY = 10;

/** @type {import("@/components/sky/Scene").Hill[]} */
const FAR = [
  { on: 0, y: 92, amp: 60, seed: 31 },
  { on: 1, y: 118, amp: 36, seed: 8 },
];

/** "From Monday, 2 days late"; the date itself once a weekday no longer says which. */
function leftBehind(dateStr) {
  const late = lateLabel(dateStr);
  if (!late.endsWith("late")) return `From ${format(fromDateStr(dateStr), "MMM d, yyyy")}`;
  return `From ${format(fromDateStr(dateStr), parseInt(late, 10) < 7 ? "EEEE" : "MMM d")}, ${late}`;
}

export default function OverdueDialog({ open, onOpenChange, overdueTasks = [], priorities = [], onMoveToToday, onClearDate }) {
  // Kept is what was pressed, so anything newly late arrives as the rest did.
  const [pressed, setPressed] = useState(() => new Map());
  const n = overdueTasks.length;
  const isTicked = (id) => pressed.get(id) ?? n <= MANY;
  const checked = overdueTasks.filter((task) => isTicked(task.id)).map((task) => task.id);

  const toggle = (id) => setPressed((prev) => new Map(prev).set(id, !(prev.get(id) ?? n <= MANY)));
  const tickAll = (on) => setPressed(new Map(overdueTasks.map((task) => [task.id, on])));

  const act = (run) => {
    run(checked);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-0 p-0 sm:max-w-lg" aria-describedby={undefined} data-testid="overdue-dialog">
        <div className="on-sky relative h-52 shrink-0 px-6 pt-5" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 60%, var(--sky-low))" }}>
          <Stars />
          <Journey size={44} top={38} bottom={70} from={74} to={92} />
          <Hills hills={FAR} height={150} width={620} />
          <DialogTitle className="relative text-[2rem] font-semibold leading-none tracking-[-0.035em] text-ink-900 dark:text-ink-50">
            Still with you
          </DialogTitle>
          <p className="relative mt-1.5 text-[15px] text-ink-800 dark:text-ink-200" data-testid="overdue-count">
            {n > MANY ? "It’s been a while. Start from here." : `${n} left behind. Pick what comes with you today.`}
          </p>
        </div>

        <div className="dark land land-4 relative flex min-h-0 flex-col">
          <Ridge on={4} seed={13} width={620} height={56} trees={18} treeHeight={38} />
          {n > 1 && (
            <div className="flex shrink-0 gap-1 px-4">
              <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => tickAll(false)} disabled={checked.length === 0}>Tick none</Button>
              <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => tickAll(true)} disabled={checked.length === n}>Tick all</Button>
            </div>
          )}
          <div className="min-h-0 overflow-y-auto px-3 pt-1">
            {overdueTasks.map((task) => (
              <label key={task.id} className="flex cursor-pointer items-start gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-white/[0.07]">
                <Checkbox className="mt-1" checked={isTicked(task.id)} onCheckedChange={() => toggle(task.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-medium leading-6 text-ink-50 [overflow-wrap:anywhere]">
                    <FlaggedTitle title={task.title} priority={priorities.find((p) => p.id === task.priority_id)} />
                  </span>
                  <span className="block text-[13px] text-sun-300">{leftBehind(task.due_date)}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 px-6 pb-6 pt-4">
            <Button onClick={() => act(onMoveToToday)} disabled={checked.length === 0} data-testid="overdue-move-today">
              Bring {checked.length > 0 ? `${checked.length} ` : ""}to today
            </Button>
            {onClearDate && (
              <Button variant="outline" className="border-ink-300 bg-transparent" onClick={() => act(onClearDate)} disabled={checked.length === 0}>
                Clear date
              </Button>
            )}
            <Button variant="outline" className="border-ink-300 bg-transparent" onClick={() => onOpenChange(false)}>
              Not now
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
