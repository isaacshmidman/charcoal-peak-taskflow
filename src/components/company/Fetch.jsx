// @ts-nocheck
/**
 * @file "What next?", answered by the dog. Asked (a press on the dog on
 * any page, `f`, or from search), it runs in along a hill that comes up at
 * the foot of the window with one task in its mouth, and says why that one
 * (lib/climb/fetch.js). Do it, open it, take it to the wall, send the dog
 * for another or for something small, or say "Not today". One sent away
 * twice in a day stays at home until tomorrow. By the third time in a day
 * it is already there, with no run across the page.
 *
 * It lies over the page without closing it off: nothing behind it stops
 * working, and Escape puts it away.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { addDays } from "date-fns";
import { Ridge } from "@/components/sky/Scene";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ClearButton } from "@/components/ui/clear-button";
import { useClimb } from "@/components/climb/ClimbContext";
import { climbPath } from "@/lib/world/parts";
import { FetchScene } from "@/components/climb/engine/company";
import { useStage } from "@/components/climb/engine/stage";
import Flag from "@/components/tasks/Flag";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTaskActions } from "@/hooks/useTaskActions";
import { skyNow } from "@/hooks/useSky";
import { countFetch, fetchesOn, findsFor, isQuick, isWaiting, notToday, sendAway, sentEnough, setNotToday } from "@/lib/climb/fetch";
import { toDateStr } from "@/lib/dates";
import { openTasks } from "@/lib/task-views";
import { dogName, useLook } from "@/lib/climb/look";
import * as sound from "@/lib/climb/sound";
import { landLine } from "@/lib/sky";
import { tellCompany } from "./company-news";

const RIDGE = { on: 4, seed: 19, height: 40 };
/** The words under the two buttons: there to be pressed, without asking for it. */
const QUIET = "h-9 whitespace-nowrap rounded-md px-1 text-sm font-medium text-ink-200 underline-offset-4 outline-none hover:text-ink-50 hover:underline focus-visible:ring-2 focus-visible:ring-sun-400";

/** @param {{ asked: number, onDone: () => void }} props  `asked`: how many times the dog has been sent */
export default function Fetch({ asked, onDone }) {
  const { tasks, priorities, hidden, todayStart } = useClimb();
  const ui = useTaskDialogs(tasks);
  const actions = useTaskActions();
  const navigate = useNavigate();
  const phone = useIsMobile();
  const still = useReducedMotion();
  const choice = useLook();
  const [scene] = useState(() => new FetchScene());
  const [canvas, redraw] = useStage(scene);
  const box = useRef(null);
  const [passed, setPassed] = useState(() => new Set());
  // What it has in its mouth, and whether it is here yet.
  const [brought, setBrought] = useState(null);
  const [here, setHere] = useState(false);

  const today = toDateStr(todayStart);
  // Asked for something small, and there was nothing of the kind.
  const [noSmall, setNoSmall] = useState(false);

  const finds = useMemo(
    () => findsFor({ tasks, priorities, hiddenCalendars: hidden, todayStart, minutes: skyNow().real, skip: notToday(today) }),
    // Asking again, or finishing something, makes it look again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, priorities, hidden, todayStart, asked],
  );

  /** The best one still to be had, that fits. */
  const next = useCallback((without, fits = () => true) => {
    const enough = sentEnough(today);
    return finds.find(({ task }) => !enough.has(task.id) && !without.has(task.id) && fits(task)) || null;
  }, [finds, today]);

  const fetch = useCallback((without, fits) => {
    const find = next(without, fits);
    setNoSmall(false);
    setPassed(without);
    setHere(false);
    const arrive = () => { setBrought(find); setHere(true); sound.yip(); if (find) countFetch(today); };
    scene.run(Boolean(find), arrive);
    // The run is a pleasure twice. After that it is in its place, wagging.
    if (fetchesOn(today) >= 2) {
      Object.assign(scene, { stage: "here", x: NaN, speed: 0, carrying: Boolean(find) });
      arrive();
    }
    redraw.current();
  }, [next, scene, redraw, today]);

  useEffect(() => {
    tellCompany("out");
    return () => tellCompany("home");
  }, []);
  useEffect(() => {
    scene.land = { line: landLine({ ...RIDGE, width: phone ? 520 : 1440 }), width: phone ? 520 : 1440, height: RIDGE.height };
    scene.spot = phone ? 0.16 : 0.5;
    scene.k = phone ? 1 : 1.15;
    redraw.current();
  }, [scene, redraw, phone, choice]);
  // Each time it is asked it starts from the best again.
  useEffect(() => {
    fetch(new Set());
    const before = document.activeElement;
    box.current?.focus({ preventScroll: true });
    return () => { if (box.current?.contains(document.activeElement) || document.activeElement === document.body) before?.focus?.({ preventScroll: true }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const name = dogName(choice);
  const task = brought?.task;
  // Finished somewhere else in the meantime, or found to be waiting on somebody.
  const gone = here && task && !finds.some((find) => find.task.id === task.id);
  const nowWaiting = gone && tasks.some((other) => other.id === task.id && other.status !== "done" && isWaiting(other));
  // Nothing to bring, and that is because what is open waits on somebody.
  const onlyWaiting = !finds.length && openTasks(tasks, hidden).some(isWaiting);
  const past = () => new Set([...passed, ...(task ? [task.id] : [])]);
  const again = () => {
    sendAway(today, task.id);
    fetch(past());
  };
  const small = () => {
    const fits = (other) => isQuick(other, tasks);
    const without = past();
    // With nothing of the kind, this one stays, and isn't counted as sent away.
    if (!next(without, fits)) { setNoSmall(true); return; }
    sendAway(today, task.id);
    fetch(without, fits);
  };
  /** Dated tomorrow, and off the dog's list until then, so it doesn't come straight back. */
  const putOff = () => {
    setNotToday(today, task.id);
    actions.moveDate(task, toDateStr(addDays(todayStart, 1)));
    fetch(past());
  };

  return (
    <>
      <motion.section
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-label={`${name} brought something`}
        data-testid="fetch"
        className="land dark land-4 fixed inset-x-0 bottom-[72px] z-[45] px-[var(--gutter)] pb-4 pt-2 outline-none sm:bottom-0 sm:pb-6"
        initial={still ? { opacity: 0 } : { y: 240 }}
        animate={still ? { opacity: 1 } : { y: 0 }}
        exit={still ? { opacity: 0 } : { y: 280 }}
        transition={{ type: "spring", stiffness: 170, damping: 24 }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onDone(); } }}
      >
        <Ridge {...RIDGE} width={phone ? 520 : 1440} trees={14} treeHeight={phone ? 20 : 30} />
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[calc(100%-14px)] h-[134px] w-full" />
        <div className="relative mx-auto flex min-h-[6.6rem] max-w-4xl flex-col gap-x-6 gap-y-3 sm:min-h-[4.6rem] sm:flex-row sm:items-center" aria-live="polite">
          {!here ? (
            <p className="flex-1 pt-1 text-[17px] text-ink-200">{name} is looking…</p>
          ) : !task || gone ? (
            <>
              <p className="min-w-0 flex-1 pt-1">
                <span className="block text-[1.3rem] font-semibold tracking-[-0.02em] text-ink-50">{gone ? (nowWaiting ? "That one can wait." : "Good. That one's done.") : passed.size ? "That's everything there is." : "Nothing left to fetch."}</span>
                <span className="block text-[15px] text-ink-200">{onlyWaiting ? "What's left is waiting on somebody, so it stays put." : gone ? `${name} would go again.` : next(new Set()) ? (passed.size ? "It could start again from the first." : "Clear skies. Go and throw a stick.") : finds.length ? "What you've sent back twice can be fetched again tomorrow." : "Clear skies. Go and throw a stick."}</span>
              </p>
              {next(new Set()) && (gone || passed.size > 0) && <Button type="button" className="h-10 px-5" onClick={() => fetch(new Set())}>{gone ? "What's next?" : "Start again"}</Button>}
            </>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Checkbox size="task" className="mt-1.5" checked={false} aria-label={`Finish ${task.title}`} data-testid="fetch-done" onCheckedChange={() => actions.toggleDone(task)} />
                <div className="min-w-0">
                  <p className="flex items-center gap-2">
                    <button type="button" className="min-w-0 truncate rounded text-left text-[1.3rem] font-semibold tracking-[-0.02em] text-ink-50 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sun-400" onClick={() => ui.edit(task)} data-testid="fetch-title">{task.title}</button>
                    <Flag priority={priorities.find((p) => p.id === task.priority_id)} />
                  </p>
                  <p className="text-[15px] text-ink-200" data-testid="fetch-why">{brought.why}</p>
                  {noSmall && <p className="text-[15px] text-ink-300">Nothing small to fetch just now.</p>}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-0.5 sm:items-center">
                <div className="flex items-center gap-2">
                  <Button type="button" className="h-10 px-5" onClick={() => { onDone(); navigate(climbPath(task.id)); }}>Do it now</Button>
                  <Button type="button" variant="outline" className="h-10 px-4" onClick={again}>Another</Button>
                </div>
                <div className="flex items-center gap-4">
                  <button type="button" className={QUIET} onClick={small}>Something small</button>
                  {/* One dated further off is left where it is. */}
                  {(!task.due_date || task.due_date <= today) && <button type="button" className={QUIET} onClick={putOff}>Not today</button>}
                </div>
              </div>
            </>
          )}
          <ClearButton label="Close" className="absolute -top-2 right-0 dark:text-ink-300 sm:static" onClick={onDone} />
        </div>
      </motion.section>
      {ui.dialogs}
    </>
  );
}
