// @ts-nocheck
/**
 * @file The plan of an expedition: a page torn from the journal, with where
 * it has got to, how long there is, and everything that changes it. At the
 * side on a wide screen; on a narrower one folded across the top, and
 * unfolded with a press.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ChevronDown, Ellipsis, Flag, ListTodo, LocateFixed, Plus, Tent } from "lucide-react";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DatePopover } from "@/components/tasks/TaskForm/parts";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { taskPagePath } from "@/hooks/useTagFilter";
import { fromDateStr } from "@/lib/dates";
import { inMetres } from "@/lib/climb/metres";
import { looseSteps, pace, spread, timeLeft, whereabouts } from "@/lib/climb/expedition";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import { BOARD_PATH } from "@/lib/world/parts";
import MiniMountain from "./MiniMountain";

const tool = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-500 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring dark:text-ink-300 dark:hover:text-ink-50";
const things = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;

export default function Plan({ way, today, ui, wide, canWrite, onWrite, onChange, onEnd, onPlant, onFind, children }) {
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState("");
  const [weekdays, setWeekdays] = useState(false);
  const { name, stored, total, at, left, atTop, mountain } = way;
  const loose = looseSteps(way, today);
  const shown = wide || open;
  const folded = useRef(null);

  // Escape folds it again.
  useEffect(() => {
    if (wide || !open) return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !e.defaultPrevented) { setOpen(false); folded.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wide, open]);

  const add = async (e) => {
    e.preventDefault();
    const title = adding.trim();
    if (!title) return;
    setAdding("");
    sound.clip();
    await ui.createTask({ title, status: "todo", task_type: "one_time", tags: [name], order: total });
  };

  /** The loose ones, over the days there are, with a way back. */
  const spreadOut = () => {
    const days = spread(loose.length, { from: today, by: stored.by, weekdays });
    const before = loose.map((task) => ({ task, due_date: task.due_date || "" }));
    loose.forEach((task, i) => ui.update(task, { due_date: days[i] }));
    sound.clip();
    showDeleteToast({
      label: `${things(loose.length, "step")} spread out, the last on ${format(fromDateStr(days[days.length - 1]), "EEE, MMM d")}`,
      onUndo: () => before.forEach(({ task, due_date }) => ui.update(task, { due_date })),
    });
  };

  const time = timeLeft(way);
  const going = pace(way, today);
  const hurry = way.daysLeft != null && way.daysLeft >= 0;

  return (
    <div className={cn("pointer-events-none absolute z-20", wide ? "bottom-6 left-[var(--gutter)] top-[calc(var(--header-height)+0.25rem)] w-[20.5rem]" : "inset-x-0 top-0 sm:top-[var(--header-height)] sm:px-[var(--gutter)]")}>
      <motion.section
        aria-label={`Plan for ${name}`}
        className={cn("journal-paper journal-dots pointer-events-auto flex max-h-full flex-col overflow-hidden shadow-pop", wide ? "tall-plan rounded-md" : "rounded-b-2xl sm:rounded-2xl")}
        initial={still ? false : wide ? { opacity: 0, x: -30, rotate: -4 } : { y: -60 }}
        animate={wide ? { opacity: 1, x: 0, rotate: -0.7 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 150, damping: 18, delay: 0.15 }}
        data-testid="expedition-plan"
      >
        <div className={cn("flex items-start gap-1", wide ? "px-4 pt-3" : "px-3 pb-2 pt-2.5")}>
          <Link to={BOARD_PATH} className={cn(tool, "-ml-1")} aria-label="All expeditions" title="All expeditions"><ArrowLeft className="h-[18px] w-[18px]" /></Link>
          <div className="min-w-0 flex-1 pt-0.5">
            <h1 className={cn("by-hand break-words text-ink-900 dark:text-ink-50", wide ? "text-[29px] leading-[1.06]" : "truncate text-[23px] leading-tight")}>{name}</h1>
            {!wide && <p className="truncate text-sm text-ink-500 dark:text-ink-300">{total ? `${at} of ${things(total, "step")}` : "No steps yet"}{time && `, ${time[0].toLowerCase()}${time.slice(1)}`}</p>}
          </div>
          <button type="button" className={tool} onClick={() => { setOpen(false); onFind(); }} aria-label="Back to the climber" title="Back to the climber"><LocateFixed className="h-[18px] w-[18px]" /></button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" className={tool} aria-label="More"><Ellipsis className="h-[18px] w-[18px]" /></button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem asChild><Link to={taskPagePath("/Active", name)}><ListTodo className="mr-2 h-4 w-4" />See its tasks as a list</Link></DropdownMenuItem>
              {stored.by && !stored.reached && <DropdownMenuItem onSelect={() => onChange({ by: "" })}><Flag className="mr-2 h-4 w-4" />No summit day</DropdownMenuItem>}
              <DropdownMenuItem onSelect={onEnd}><Tent className="mr-2 h-4 w-4" />Break camp (keeps the tasks)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {!wide && <button ref={folded} type="button" className={tool} aria-expanded={open} aria-label={open ? "Fold the plan" : "Unfold the plan"} onClick={() => setOpen(!open)}><ChevronDown className={cn("h-5 w-5 transition-transform", open && "rotate-180")} /></button>}
        </div>

        <AnimatePresence initial={false}>
          {shown && (
            <motion.div key="plan" className="min-h-0 overflow-y-auto" initial={still ? false : { height: 0 }} animate={{ height: "auto" }} exit={still ? undefined : { height: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }}>
              <div className="px-4 pb-4 pt-1.5">
                <MiniMountain way={way} className="mx-auto w-full max-w-[17rem]" />
                <p className="mt-1.5 text-[17px] font-medium leading-snug text-ink-900 dark:text-ink-50">
                  {atTop ? `The top. ${inMetres(way.height)}.` : at ? `${inMetres(way.up(at))} up. ${whereabouts(way)}.` : `${whereabouts(way)}.`}
                </p>
                <p className="text-[15px] leading-snug text-ink-500 dark:text-ink-300">
                  {total ? <>{things(total, "step")}, as high as {mountain.name} ({inMetres(way.height)})</> : "Write down the steps and the mountain grows."}
                </p>

                {!atTop && (
                  <div className="mt-3 border-t border-dashed border-border-strong pt-3">
                    <DatePopover value={stored.by} onChange={(by) => by && onChange({ by })} shortcuts={false}>
                      <button type="button" className="group -mx-1 flex w-[calc(100%+0.5rem)] items-baseline justify-between gap-3 rounded-md px-1 text-left outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="text-[17px] font-medium text-ink-900 dark:text-ink-50">{stored.by ? `Summit on ${format(fromDateStr(stored.by), "EEE, MMM d")}` : "Pick a summit day"}</span>
                        <span className="text-sm text-ink-500 underline-offset-2 group-hover:underline dark:text-ink-300">{stored.by ? "Change" : "Pick"}</span>
                      </button>
                    </DatePopover>
                    {(time || going) && <p className={cn("text-[15px] leading-snug text-ink-500 dark:text-ink-300", way.daysLeft != null && way.daysLeft < 0 && "text-red-700 dark:text-red-300")}>{[time && `${time}.`, going].filter(Boolean).join(" ")}</p>}
                    {hurry && loose.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <Button type="button" variant="outline" className="h-9" onClick={spreadOut}>Spread {loose.length === left ? "the" : loose.length} step{loose.length === 1 ? "" : "s"} over the days left</Button>
                        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
                          <input type="checkbox" checked={weekdays} onChange={(e) => setWeekdays(e.target.checked)} className="h-4 w-4 accent-sun-500" />
                          Leave weekends free
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {atTop && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-dashed border-border-strong pt-3">
                    {!stored.reached && <Button type="button" className="h-10" onClick={onPlant}>Plant the flag</Button>}
                    {canWrite && <Button type="button" variant={stored.reached ? "default" : "outline"} className="h-10" onClick={onWrite}>Write it in the journal</Button>}
                  </div>
                )}

                <form onSubmit={add} className="mt-3 flex items-center gap-1 border-b-2 border-ink-300 focus-within:border-sun-500 dark:border-ink-600 dark:focus-within:border-sun-400">
                  <input value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Add a step" placeholder={total ? "Add a step" : "The first step"} className="h-11 min-w-0 flex-1 bg-transparent !text-[17px] text-ink-900 outline-none placeholder:text-ink-400 dark:text-ink-50 dark:placeholder:text-ink-400" />
                  <Button type="submit" variant="ghost" size="icon" aria-label="Put it on the way" disabled={!adding.trim()}><Plus className="h-5 w-5" /></Button>
                </form>
                {children}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>
    </div>
  );
}
