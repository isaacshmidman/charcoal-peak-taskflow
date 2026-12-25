// @ts-nocheck
/**
 * @file One expedition, on the mountain its tag is: its plan, and every
 * step of it in order. The way goes up round the mountain itself, a lantern
 * to a step, with you on it; a step ticked is walked, camps light up as
 * they are reached, and at the top there is a flag to plant.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Mountain as MountainIcon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import Plan from "@/components/climb/expedition/Plan";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useExpeditionChanges } from "@/hooks/useExpeditions";
import { useMedia } from "@/hooks/useMedia";
import { format } from "date-fns/format";
import { dayLabel, fromDateStr, lateLabel } from "@/lib/dates";
import { isViewShown } from "@/lib/navigation";
import { inMetres } from "@/lib/climb/metres";
import { summitPage } from "@/lib/climb/expedition";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import { BOARD_PATH, climbPath } from "@/lib/world/parts";
import "@/components/notes/journal/journal.css";

/** Every step, with the camps between them. */
function Steps({ way, today, ui }) {
  const { at, camps } = way;
  if (!way.total) return null;
  return (
    <>
    {way.stored.reached && <p className="mt-3 text-[15px]">Reached on {format(fromDateStr(way.stored.reached), "MMMM d")}</p>}
    <ol aria-label={`The way up ${way.name}`} className="mt-4">
      {way.steps.map((task, i) => {
        const done = task.status === "done";
        const late = !done && task.due_date && task.due_date < today;
        const camp = camps.indexOf(i + 1);
        const next = i === at;
        const title = task.title || "Untitled";
        return (
          <li key={task.id}>
            <div className={cn("-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5", next && "bg-sun-400/25")}>
              <Checkbox className="mt-0.5" checked={done} onCheckedChange={() => ui.toggleDone(task)} aria-label={done ? `Reopen ${title}` : `Finish ${title}`} tone="border-ink-500 dark:border-ink-300" />
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => ui.edit(task)} aria-label={`Open ${title}`} className="block max-w-full rounded text-left text-base leading-snug text-ink-900 outline-none hover:underline focus-visible:underline dark:text-ink-50">
                  <span className={cn("line-clamp-2", done && "line-through opacity-60")}>{title}</span>
                </button>
                {next && <Link to={climbPath(task.id)} className="mt-0.5 inline-block rounded text-[15px] font-semibold text-ink-900 underline decoration-sun-500 decoration-2 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-ink-50">Climb it now</Link>}
              </div>
              {task.due_date && !done && <span className={cn("shrink-0 pt-0.5 text-sm tabular-nums text-ink-500 dark:text-ink-300", late && "font-medium text-red-700 dark:text-red-300")}>{late ? lateLabel(task.due_date) : dayLabel(task.due_date)}</span>}
            </div>
            {camp >= 0 && <p className={cn("flex items-center gap-2 py-1.5 text-sm text-ink-500 dark:text-ink-300", camp < way.camp && "font-medium text-ink-900 dark:text-ink-50")}><svg viewBox="0 0 24 18" className="h-3.5 w-[18px]" aria-hidden="true"><path d="M1 17 11 1l12 16z" fill={camp < way.camp ? "#e2521f" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>Camp {camp + 1}, {inMetres(way.up(i + 1))}</p>}
          </li>
        );
      })}
    </ol>
    </>
  );
}

export default function Way({ stage, plain = false, way, face, today, ui }) {
  const still = useReducedMotion();
  const navigate = useNavigate();
  const wide = useMedia("(min-width: 1024px)");
  const { change, giveUp } = useExpeditionChanges();
  const notes = useOfflineEntityMutation("Note");
  const { total, at, camps, name } = way;
  const next = way.steps[at];

  useEffect(() => {
    if (face) stage?.way({ key: way.id, line: face.line, face: face.index, at: face.at, upTo: face.upTo });
  }, [stage, way.id, face]);
  // The plan is at the side on a wide screen, and folded across the top on a narrower one.
  useEffect(() => { stage?.cover(wide ? { left: 372 } : { bottom: -90 }); return () => stage?.cover({}); }, [stage, wide]);

  // Said when they get there, not when it is ticked.
  const [cheer, setCheer] = useState("");
  const was = useRef({ at, total });
  useEffect(() => {
    const before = was.current;
    was.current = { at, total };
    if (at <= before.at || total !== before.total) return undefined;
    const what = at === total ? "The top!" : camps.includes(at) ? `Camp ${camps.indexOf(at) + 1}` : "";
    const timer = setTimeout(() => {
      if (!what) { sound.ledge(); return; }
      if (at === total) sound.top(); else sound.ledge();
      stage?.cheer(at === total);
      setCheer(what);
    }, still || !stage ? 0 : 1500);
    return () => clearTimeout(timer);
   
  }, [at, total]);
  useEffect(() => {
    if (!cheer) return undefined;
    const timer = setTimeout(() => setCheer(""), 3400);
    return () => clearTimeout(timer);
  }, [cheer]);
  useEffect(() => sound.wind(() => 0.25), []);

  const plant = async () => {
    sound.top();
    stage?.findClimber();
    stage?.cheer();
    await change(way, { reached: today });
  };
  const write = async () => {
    try {
      const page = await notes.create(summitPage(way, today));
      navigate(`/Notes?note=${page.id}`);
    } catch {
      showDeleteToast({ label: "That page couldn't be written. Try again.", hideUndo: true });
    }
  };
  const breakCamp = async () => {
    await giveUp(way);
    showDeleteToast({ label: `${name} is an ordinary tag again`, onUndo: () => change(way, {}) });
    navigate(BOARD_PATH);
  };

  return (
    <div data-hud data-testid="expedition" className="world-way">
      <Plan way={way} today={today} ui={ui} wide={wide} canWrite={isViewShown("/Notes")} onWrite={write} onPlant={plant} onEnd={breakCamp} onChange={(changes) => change(way, changes)} onFind={() => stage?.findClimber()}>
        {(wide || !plain) && <Steps way={way} today={today} ui={ui} />}
      </Plan>
      {!wide && plain && <div className="pointer-events-auto absolute inset-x-0 bottom-[73px] top-24 overflow-y-auto px-[var(--gutter)] pb-6"><Steps way={way} today={today} ui={ui} /></div>}
      {!wide && !plain && next && (
        <div className="world-next pointer-events-auto">
          <Checkbox size="task" checked={false} onCheckedChange={() => ui.toggleDone(next)} aria-label={`Finish ${next.title || "Untitled"}, the next step`} tone="border-white/70" />
          <button type="button" onClick={() => ui.edit(next)} className="min-w-0 flex-1 text-left outline-none focus-visible:underline"><span className="block truncate font-semibold">{next.title || "Untitled"}</span><span className="block text-[13px] text-ink-200">The next step</span></button>
          <Link to={climbPath(next.id)} className="world-climb">Climb it</Link>
        </div>
      )}
      <AnimatePresence>
        {cheer && (
          <motion.div
            role="status"
            className="pointer-events-none absolute inset-x-0 top-[24%] z-30 flex justify-center lg:left-[23rem]"
            initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ type: "spring", stiffness: 240, damping: 16 }}
          >
            <p className="flex items-center gap-3 rounded-full bg-[var(--hill-5)] px-7 py-3.5 text-[clamp(1.5rem,4vw,2.4rem)] font-semibold tracking-[-0.03em] text-white shadow-pop"><MountainIcon className="h-7 w-7 text-sun-400" aria-hidden="true" />{cheer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
