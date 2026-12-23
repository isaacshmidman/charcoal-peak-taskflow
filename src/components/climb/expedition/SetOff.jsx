// @ts-nocheck
/**
 * @file Setting off: what it is called, the day to be at the top, and the
 * steps, one on a line, on a page of the journal. The mountain beside it
 * grows with every line.
 */
import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays } from "lucide-react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DatePopover } from "@/components/tasks/TaskForm/parts";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useExpeditionChanges } from "@/hooks/useExpeditions";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { inMetres, MOUNTAINS } from "@/lib/climb/metres";
import { campsAt, linesOf, mountainFor, spread, stepsOf } from "@/lib/climb/expedition";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import MiniMountain from "./MiniMountain";
import "@/components/notes/journal/journal.css";

const field = "w-full border-b-2 border-border-strong bg-transparent text-ink-900 outline-none placeholder:text-ink-400 focus:border-sun-500 dark:text-ink-50 dark:focus:border-sun-400";
const label = "text-[15px] font-medium text-ink-600 dark:text-ink-300";

function Form({ start, tags, tasks, today, ui, onDone }) {
  const still = useReducedMotion();
  const { setOff } = useExpeditionChanges();
  const [name, setName] = useState(start || "");
  const [by, setBy] = useState("");
  const [lines, setLines] = useState("");
  const [days, setDays] = useState(true);
  const [busy, setBusy] = useState(false);
  const clean = name.trim().replace(/\s+/g, " ");
  // A tag that is there already, however it was typed.
  const known = useMemo(() => {
    const used = new Set([...tags.map((t) => t.name), ...tasks.flatMap((t) => t.tags || [])]);
    return [...used].find((tag) => tag.toLowerCase() === clean.toLowerCase()) || "";
  }, [tags, tasks, clean]);
  const already = Boolean(tags.find((t) => t.name === known)?.expedition_json);
  const there = useMemo(() => (known ? stepsOf(known, tasks) : []), [known, tasks]);
  const steps = linesOf(lines);
  const total = there.length + steps.length;
  const at = there.filter((t) => t.status === "done").length;
  const camps = campsAt(total);
  const index = mountainFor(Math.max(1, total));
  const way = { index, total, at, camps, camp: camps.filter((n) => at >= n).length, atTop: false };
  const open = there.filter((t) => t.status !== "done");

  const go = async (e) => {
    e.preventDefault();
    if (!clean || already || busy) return;
    setBusy(true);
    const tag = known || clean;
    try {
      await setOff(tag, { by, started: today });
      // The ones there without a day come first, then the new ones, in order.
      const loose = open.filter((t) => !t.due_date);
      const on = days && by ? spread(loose.length + steps.length, { from: today, by }) : [];
      if (on.length) loose.forEach((task, i) => ui.update(task, { due_date: on[i] }));
      for (let i = 0; i < steps.length; i += 1) {
        await ui.createTask({ title: steps[i], status: "todo", task_type: "one_time", tags: [tag], order: there.length + i, due_date: on[loose.length + i] || "" });
      }
      sound.top();
      onDone(tag);
    } catch {
      showDeleteToast({ label: "That couldn't all be saved. Check your connection and try again.", hideUndo: true });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={go} className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_17rem] md:grid-rows-1">
      <div className="sky relative order-first flex h-36 items-end justify-center gap-4 overflow-hidden px-4 md:order-last md:h-auto md:flex-col md:items-center md:justify-end md:gap-0 md:px-0" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 60%, var(--sky-low))" }}>
        <motion.div key={index} className="w-32 shrink-0 md:w-[13.5rem]" initial={still ? false : { scaleY: 0.86, scaleX: 1.05 }} animate={{ scaleY: 1, scaleX: 1 }} style={{ originY: 1 }} transition={{ type: "spring", stiffness: 260, damping: 13 }}>
          <MiniMountain way={way} className="w-full" />
        </motion.div>
        <div className="land dark land-5 flex w-full flex-col px-4 py-3 max-md:mb-3 max-md:rounded-xl" aria-live="polite">
          <p className="text-[17px] font-semibold leading-tight text-ink-50">{total ? MOUNTAINS[index].name : "How high is it?"}</p>
          <p className="text-sm leading-snug text-ink-200">{total ? `${inMetres(MOUNTAINS[index].height)}, ${total} step${total === 1 ? "" : "s"}${camps.length ? `, ${camps.length} camp${camps.length === 1 ? "" : "s"}` : ""}` : "It grows with every step you write."}</p>
        </div>
      </div>
      <div className="journal-paper journal-dots min-h-0 overflow-y-auto px-5 pb-5 pt-4 md:px-7 md:pb-6 md:pt-6">
        <DialogTitle className="by-hand text-[27px] font-normal leading-tight text-ink-900 dark:text-ink-50">Plan an expedition</DialogTitle>
        <DialogDescription className="text-[15px] leading-snug text-ink-500 dark:text-ink-300">For something too big for one day.</DialogDescription>

        <label className={cn(label, "mt-4 block")} htmlFor="expedition-name">What&apos;s the summit?</label>
        <input id="expedition-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Run a marathon" autoComplete="off" list="expedition-tags" className={cn(field, "by-hand h-11 !text-[22px] [&::-webkit-calendar-picker-indicator]:!hidden")} />
        <datalist id="expedition-tags">{tags.filter((t) => !t.expedition_json).map((t) => <option key={t.id} value={t.name} />)}</datalist>
        {already ? <p className="mt-1.5 text-sm text-red-700 dark:text-red-300">You&apos;re already on that one.</p>
          : there.length > 0 && <p className="mt-1.5 text-sm text-ink-500 dark:text-ink-300">{there.length} step{there.length === 1 ? " is" : "s are"} there already: everything with the tag {known}.</p>}

        <p className={cn(label, "mt-4")}>When do you want to be up there?</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <DatePopover value={by} onChange={(next) => setBy(next)} clearLabel="No summit day" shortcuts={false}>
            <Button type="button" variant="outline" className="h-10 gap-2"><CalendarDays className="h-4 w-4" aria-hidden="true" />{by ? format(fromDateStr(by), "EEE, MMM d, yyyy") : "Pick a day"}</Button>
          </DatePopover>
          {[["2 weeks", 14], ["A month", 30], ["3 months", 91]].map(([says, n]) => {
            const day = toDateStr(addDays(fromDateStr(today), n));
            return <button key={n} type="button" aria-pressed={by === day} onClick={() => setBy(by === day ? "" : day)} className="h-9 rounded-full px-3 text-sm font-medium text-ink-600 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-selected aria-pressed:text-ink-900 dark:text-ink-300 dark:aria-pressed:text-ink-50">{says}</button>;
          })}
        </div>

        <label className={cn(label, "mt-4 block")} htmlFor="expedition-steps">{there.length ? "More steps, one on each line" : "The steps up, one on each line"}</label>
        <textarea id="expedition-steps" value={lines} onChange={(e) => setLines(e.target.value)} rows={6} placeholder={"Buy proper shoes\nRun 5 km without stopping\nSign up for the race"} className={cn(field, "by-hand mt-1 block resize-y rounded-t-md !text-[18px] leading-[28px]")} />

        <AnimatePresence initial={false}>
          {by && (
            <motion.label className="flex cursor-pointer items-center gap-2.5 overflow-hidden pt-3 text-[15px] text-ink-700 dark:text-ink-200" initial={still ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <input type="checkbox" checked={days} onChange={(e) => setDays(e.target.checked)} className="h-[18px] w-[18px] accent-[#e2521f]" />
              Give each step a day, spread out until then
            </motion.label>
          )}
        </AnimatePresence>
        <Button type="submit" className="mt-5 h-12 px-6 text-base" disabled={!clean || already || busy}>Set off</Button>
      </div>
    </form>
  );
}

/** @param {{ open: boolean, onOpenChange: (open: boolean) => void, start?: string, onDone: (name: string) => void } & Record<string, any>} props  `start`: the tag it begins with */
export default function SetOff({ open, onOpenChange, ...form }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="set-off" className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[46rem] grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border-0 p-0 sm:rounded-2xl">
        <Form key={form.start || "new"} {...form} />
      </DialogContent>
    </Dialog>
  );
}
