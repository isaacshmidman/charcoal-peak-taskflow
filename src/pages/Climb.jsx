// @ts-nocheck
/**
 * @file The climb: today as a mountain, and you on it.
 *
 *   /Climb                    the way up, a ledge for everything today
 *   /Climb?view=wall&task=…   one of them, being climbed right now
 *   /Climb?view=camp          the end of the day, by the fire
 *   /Climb?view=range         every day so far, as mountains
 *
 * It asks nothing extra of anyone: the mountain is made of today's tasks
 * and is climbed by finishing them, here or on any other page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { CloudSnow, LocateFixed, Mountain } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { isModalOpen, isTypingTarget, SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { scheduleToday } from "@/lib/home-blocks";
import { toDateStr } from "@/lib/dates";
import { inMetres } from "@/lib/climb/metres";
import { howFar, usePitch } from "@/lib/climb/pitch";
import { Button } from "@/components/ui/button";
import { useClimb } from "@/components/climb/ClimbContext";
import Trail from "@/components/climb/Trail";
import Profile from "@/components/climb/Profile";
import Wall from "@/components/climb/Wall";
import Camp from "@/components/climb/Camp";
import Range from "@/components/climb/Range";
import ClimbBar from "@/components/climb/ClimbBar";
import { useSky } from "@/hooks/useSky";
import { useMedia } from "@/hooks/useMedia";
import { useSize } from "@/hooks/useSize";
import { cn } from "@/lib/utils";
import "@/components/climb/climb.css";

const NO_TASKS = [];
const LEARNED = "climbLearned";

export default function Climb() {
  const { route, ready, tasks, priorities, hidden, todayStart } = useClimb();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "";
  const dialogs = useTaskDialogs(tasks);
  const trail = useRef(null);
  const [whole, setWhole] = useState(false);
  const [reached, setReached] = useState(route.at);
  const pitch = usePitch();
  const still = useReducedMotion();
  // How it works, until it has been done once.
  const [hint, setHint] = useState(() => { try { return localStorage.getItem(LEARNED) !== "true"; } catch { return false; } });
  const learned = useCallback(() => {
    setHint(false);
    try { localStorage.setItem(LEARNED, "true"); } catch { /* it is said again next time */ }
  }, []);
  const { minutes } = useSky();

  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => dialogs.openNew({ due_date: toDateStr(todayStart) }));

  const { data: everything = NO_TASKS } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });
  // What is coming on the clock, so nobody is caught halfway up.
  const coming = useMemo(() => {
    return scheduleToday(everything, todayStart, hidden).find((row) => row.isEvent && row.start != null && row.start > minutes && row.start - minutes < 240);
  }, [everything, todayStart, hidden, minutes]);

  const total = route.stops.length;
  const left = total - route.at;
  const done = total > 0 && left === 0;
  // The words wait for the climber to get there.
  const atTop = done && reached >= total;

  // Left and right look along the mountain; Escape comes back.
  useEffect(() => {
    if (view) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || isModalOpen()) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); trail.current?.look(e.key === "ArrowRight" ? 260 : -260); }
      if (e.key === "Escape") { setWhole(false); trail.current?.lookAt(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);

  const climbIt = useCallback((task) => setParams({ view: "wall", task: task.id }), [setParams]);
  const [foot, { width: footWidth }] = useSize();
  // The next sign never goes up under the words at the top.
  const wide = useMedia("(min-width: 640px)");
  const [top, { height: head }] = useSize();
  const map = Math.round(Math.max(150, Math.min(440, (footWidth || 360) * (footWidth > 700 ? 0.4 : 0.48))));

  // Someone on the wall right now is partway to the next ledge.
  const next = route.stops[route.at];
  const partway = pitch && next && pitch.taskId === next.id ? Math.round(howFar(pitch) * 40) / 50 : 0;

  if (view) {
    const part = { route, tasks, priorities, hidden, todayStart, ui: dialogs };
    return (
      <div className="fixed inset-0 overflow-hidden" data-testid="climb">
        {!ready ? <div className="sky absolute inset-0" />
          : view === "wall" ? <Wall key={params.get("task") || "any"} taskId={params.get("task") || ""} {...part} />
            : view === "camp" ? <Camp {...part} />
              : <Range {...part} />}
        {dialogs.dialogs}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden" data-testid="climb">
      {ready ? (
        <Trail
          ref={trail}
          route={route}
          priorities={priorities}
          partway={partway}
          onTick={(task) => { learned(); dialogs.toggleDone(task); }}
          onLook={learned}
          onOpen={dialogs.edit}
          onClimb={climbIt}
          onReached={setReached}
          under={wide ? 124 : head + 8}
        />
      ) : <div className="sky absolute inset-0" />}

      {/* The haze high up, so what is written there can always be read. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44" style={{ background: `linear-gradient(color-mix(in srgb, color-mix(in srgb, var(--sky-top), var(--climb-storm) ${Math.round(Math.min(1, route.late / 7) * 75)}%) 96%, transparent) 38%, transparent)` }} />
      <header ref={top} className="on-sky pointer-events-none absolute inset-x-0 top-[var(--header-height)] flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-[var(--gutter)] pt-4 sm:pt-1 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div className="min-w-0">
          <h1 className="ds-page-title -mb-[0.12em] truncate pb-[0.12em]">{ready && !total ? "Rest day" : route.name}</h1>
          <p className="ds-page-sub" aria-live="polite">
            {!ready ? " " : !total ? "Nothing to climb. The fire's on." : atTop ? `You're at the top. ${inMetres(route.top)}, all of it climbed.` : `${inMetres(route.climbed)} of ${inMetres(route.top)}, ${left ? `${left} to go` : "nearly there"}`}
          </p>
          {ready && !total && (
            <Button type="button" className="mt-4 h-11 px-5 text-[15px]" onClick={() => dialogs.openNew({ due_date: toDateStr(todayStart) })}>Add something to climb</Button>
          )}
          {atTop && (
            <motion.div className="mt-4 flex flex-wrap gap-2" initial={still ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} style={{ originX: 0 }} transition={{ type: "spring", stiffness: 240, damping: 16, delay: 0.9 }}>
              <Button asChild className="h-11 px-5 text-[15px]"><Link to="/Climb?view=camp">Make camp</Link></Button>
              <Button asChild variant="outline" className="h-11 px-5 text-[15px]"><Link to="/Climb?view=range">See your range</Link></Button>
            </motion.div>
          )}
          {hint && total > 0 && !done && <p className="mt-0.5 max-w-xs text-[15px] text-ink-800 dark:text-ink-200">Finish something and you&apos;ll walk up to it. Drag to look around.</p>}
          {coming && !done && <p className="mt-0.5 text-[15px] text-ink-800 dark:text-ink-200">{coming.title} at {coming.time}</p>}
        </div>
        <ClimbBar />
      </header>

      <div ref={foot} className="dark pointer-events-none absolute inset-x-0 bottom-[73px] flex items-end justify-between gap-4 px-[var(--gutter)] pb-4 sm:bottom-0 sm:pb-6 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div className="flex items-center gap-1.5 rounded-[1.4rem] bg-[rgb(var(--hill-5-c)/0.72)] px-4 pb-2.5 pt-3" style={{ "--profile-ground": "rgb(255 255 255 / .13)", "--profile-line": "#ffffff" }}>
          <Profile route={route} at={reached} width={map} height={78} figure={19} />
        </div>
        <div className="flex flex-col items-end gap-2">
          {route.late > 0 && (
            <Link to="/Today" className="flex items-center whitespace-nowrap gap-2 rounded-full bg-[rgb(var(--hill-5-c)/0.72)] px-3.5 py-2 text-sm font-medium text-ink-50 outline-none hover:bg-[var(--hill-5)] focus-visible:ring-2 focus-visible:ring-sun-400">
              <CloudSnow aria-hidden="true" className="h-4 w-4" />
              {route.late} late
            </Link>
          )}
          <div className="flex gap-1 rounded-full bg-[rgb(var(--hill-5-c)/0.72)] p-1">
            <Button type="button" variant="ghost" size="icon" className="text-ink-50 dark:hover:text-ink-50" aria-label="Back to the climber" title="Back to the climber (Esc)" onClick={() => { setWhole(false); trail.current?.lookAt(null); }}>
              <LocateFixed className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className={cn("text-ink-50 dark:hover:text-ink-50", whole && "bg-white/20")} aria-pressed={whole} aria-label="The whole mountain" title="The whole mountain" onClick={() => { setWhole(!whole); trail.current?.setWhole(!whole); }}>
              <Mountain className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
      {dialogs.dialogs}
    </div>
  );
}
