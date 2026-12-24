// @ts-nocheck
/**
 * @file Camp: the end of the day. What got done is up there as a
 * constellation; what didn't can wait until tomorrow or be let go of; and
 * tomorrow's bag can be packed, with a feel for how heavy it is getting,
 * and its hours planned on a card, for whoever wants to. Then the fire is
 * put out, and that's the day.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { RowPresence } from "@/components/ui/row-presence";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useSize } from "@/hooks/useSize";
import { useMedia } from "@/hooks/useMedia";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { toDateStr } from "@/lib/dates";
import { isDueByToday, openTasks } from "@/lib/task-views";
import { isViewShown } from "@/lib/navigation";
import { climbedDays, inMetres, peakName, seedOf, usualDay } from "@/lib/climb/metres";
import { LOG_TITLE, withEntry } from "@/lib/climb/log";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import { CampScene, NIGHT } from "./engine/camp";
import { useStage } from "./engine/stage";
import ClimbBar from "./ClimbBar";
import RouteCard from "./RouteCard";

const none = [];
const things = (n) => `${n} thing${n === 1 ? "" : "s"}`;
const quiet = "rounded-full px-2.5 py-1 text-sm font-medium text-ink-200 outline-none transition-colors hover:bg-white/10 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400";

/** How heavy tomorrow is, in words, beside a normal day. */
function weight(count, usual) {
  if (!count) return "Empty so far.";
  if (!usual) return `${things(count)} in it.`;
  const feel = count <= usual * 0.6 ? "Light." : count <= usual * 1.25 ? "About a normal day." : count <= usual * 1.8 ? "That's getting heavy." : "That's a lot to carry.";
  return `${feel} ${things(count)} in it, and you usually finish ${usual}.`;
}

/** The bag itself, fuller with everything that goes in. */
function Bag({ count, usual }) {
  const full = Math.min(1, count / Math.max(3, (usual || 5) * 1.8));
  return (
    <motion.svg viewBox="0 0 60 64" aria-hidden="true" className="h-16 w-[60px] shrink-0 overflow-visible" animate={{ rotate: full > 0.8 ? -5 : 0 }}>
      <motion.g initial={false} animate={{ scaleX: 0.78 + full * 0.34, scaleY: 0.84 + full * 0.2 }} style={{ originX: "30px", originY: "60px" }} transition={{ type: "spring", stiffness: 260, damping: 13 }}>
        <path d="M21 14c0-7 18-7 18 0" fill="none" stroke="#b98222" strokeWidth="4" strokeLinecap="round" />
        <rect x="12" y="13" width="36" height="42" rx="11" fill="#ffc02e" />
        <rect x="12" y="25" width="36" height="6" fill="#d99512" />
        <rect x="20" y="36" width="20" height="13" rx="4" fill="#d99512" />
        <rect x="9" y="53" width="42" height="9" rx="4.5" fill="#e2521f" />
      </motion.g>
    </motion.svg>
  );
}

export default function Camp({ route, tasks, priorities, hidden, todayStart, ui }) {
  const still = useReducedMotion();
  const wide = useMedia("(min-width: 1024px)");
  const today = toDateStr(todayStart);
  const tomorrow = toDateStr(addDays(todayStart, 1));
  const [out, setOut] = useState(false);

  const open = useMemo(() => openTasks(tasks, hidden), [tasks, hidden]);
  const left = useMemo(() => open.filter((t) => isDueByToday(t, todayStart)).sort((a, b) => String(b.due_date).localeCompare(String(a.due_date))), [open, todayStart]);
  const bag = useMemo(() => open.filter((t) => t.due_date === tomorrow), [open, tomorrow]);
  const usual = useMemo(
    () => usualDay(climbedDays({ tasks: tasks.filter((t) => !hidden.has(calendarKeyForTask(t))), priorities }), today),
    [tasks, hidden, priorities, today],
  );
  const done = route.stops.filter((s) => s.done);

  const [scene] = useState(() => new CampScene());
  const [canvas, redraw] = useStage(scene);
  const [panel, { width: panelWidth }] = useSize();
  const names = done.map((s) => s.task.title || "Untitled").join("\n");
  useEffect(() => {
    Object.assign(scene, { names: names ? names.split("\n") : [], seed: seedOf(route.day), lit: !out });
    scene.clear = wide ? { left: panelWidth, bottom: 0 } : { left: 0, bottom: Math.round(window.innerHeight * 0.55) };
    redraw.current();
  }, [scene, redraw, names, route.day, out, wide, panelWidth]);
  useEffect(() => sound.wind(() => 0.05), []);

  /** Where the flames are in the window. */
  const fire = () => {
    const at = canvas.current?.getBoundingClientRect();
    return at ? { x: at.left + scene.fire.x, y: at.top + scene.fire.y - 24 } : null;
  };

  /** Move some to another day (or to none), with a way back. */
  const move = (list, due_date) => {
    const before = list.map((task) => ({ task, due_date: task.due_date }));
    before.forEach(({ task }) => ui.update(task, { due_date }));
    showDeleteToast({
      label: list.length === 1
        ? `“${list[0].title}” ${due_date ? "is in tomorrow's bag" : "has no date now"}`
        : `${things(list.length)} moved to tomorrow`,
      onUndo: () => before.forEach(({ task, due_date: was }) => ui.update(task, { due_date: was })),
    });
  };

  const [adding, setAdding] = useState("");
  const pack = async (e) => {
    e.preventDefault();
    const title = adding.trim();
    if (!title) return;
    setAdding("");
    sound.clip();
    await ui.createTask({ title, status: "todo", task_type: "one_time", due_date: tomorrow });
  };

  // One line for the log, which is an ordinary note.
  const keepsNotes = isViewShown("/Notes");
  const { data: notes, isSuccess: notesReady } = useQuery({
    queryKey: ["notes"],
    queryFn: () => apiClient.entities.Note.list("-updated_date", 500),
    enabled: keepsNotes,
  });
  const note = useOfflineEntityMutation("Note");
  const [line, setLine] = useState("");
  const [kept, setKept] = useState(false);
  const keep = async (e) => {
    e.preventDefault();
    if (!line.trim() || !notesReady) return;
    const log = (notes || []).find((n) => (n.title || "").trim() === LOG_TITLE);
    const head = [format(todayStart, "EEE, MMM d, yyyy"), route.name, inMetres(route.climbed)].join(", ");
    const written = withEntry(log, { head, line });
    const said = line;
    setLine("");
    setKept(true);
    try {
      if (log) await note.update(log.id, written);
      else await note.create({ title: LOG_TITLE, ...written, schedule_json: "" });
    } catch {
      setKept(false);
      setLine(said);
      showDeleteToast({ label: "That line couldn't be saved. Try again.", hideUndo: true });
    }
  };

  const goodnight = !still && { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 }, transition: { duration: 0.5 } };

  return (
    <div className="dark absolute inset-0 text-ink-100" style={NIGHT} data-testid="camp">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <div className="absolute right-[var(--gutter)] top-[calc(var(--header-height)+1rem)] z-10 sm:top-[calc(var(--header-height)+0.25rem)]"><ClimbBar view="camp" /></div>

      <div aria-hidden="true" className="camp-shade absolute inset-y-0 left-0 w-[min(34rem,44vw)] max-lg:hidden" />
      <div
        ref={panel}
        className="camp-panel absolute overflow-y-auto max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-[45%] max-lg:pb-[100px] lg:bottom-0 lg:left-0 lg:top-[var(--header-height)] lg:w-[min(34rem,44vw)] lg:pb-10 lg:pt-1"
      >
        <div className="px-[var(--gutter)] max-lg:pt-5">
          <AnimatePresence mode="wait" initial={false}>
            {out ? (
              <motion.div key="out" {...goodnight} className="lg:pt-[16vh]">
                <h1 className="ds-page-title">Good night</h1>
                <p className="mt-2 max-w-sm text-[17px] leading-relaxed text-ink-200">
                  {done.length ? `${route.name} is behind you.` : "The mountain isn't going anywhere."} Tomorrow it&apos;s {peakName(tomorrow)}{bag.length ? `, with ${things(bag.length)} on the way up` : ""}.
                </p>
                <Button variant="outline" className="mt-6 h-11 px-5 text-[15px]" onClick={() => setOut(false)}>Light it again</Button>
              </motion.div>
            ) : (
              <motion.div key="in" {...goodnight}>
                <h1 className="ds-page-title">Camp</h1>
                <p className="ds-page-sub !text-ink-200">
                  {done.length ? `${inMetres(route.climbed)} up ${route.name} today. ${things(done.length)} done.` : "Nothing climbed today. Some days are like that."}
                </p>

                {done.length > 0 && <ul className="sr-only" aria-label="Done today">{done.map((s) => <li key={s.id}>{s.task.title}</li>)}</ul>}

                {left.length > 0 && (
                  <section className="mt-7" aria-label="Still open">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50">Still open <span className="text-[15px] font-normal tracking-normal text-ink-300">{left.length}</span></h2>
                      {left.length > 1 && <Button variant="outline" className="h-9" onClick={() => move(left, tomorrow)}>All to tomorrow</Button>}
                    </div>
                    <ul className="mt-1.5">
                      <RowPresence initial={false}>
                        {left.map((task) => (
                          <motion.li key={task.id} layout={!still} exit={still ? { opacity: 0 } : { opacity: 0, x: 60, scale: 0.9 }} className="flex items-center gap-1 py-1">
                            <button type="button" onClick={() => ui.edit(task)} className="min-w-0 flex-1 truncate rounded-lg text-left text-[17px] text-ink-50 outline-none focus-visible:ring-2 focus-visible:ring-sun-400">{task.title || "Untitled"}</button>
                            <button type="button" className={quiet} aria-label={`Move ${task.title} to tomorrow`} onClick={() => { sound.clip(); move([task], tomorrow); }}>Tomorrow</button>
                            {task.task_type !== "recurring" && <button type="button" className={quiet} aria-label={`Take the date off ${task.title}`} onClick={() => move([task], "")}>No date</button>}
                          </motion.li>
                        ))}
                      </RowPresence>
                    </ul>
                  </section>
                )}

                <section className="mt-7" aria-label="Tomorrow's bag">
                  <div className="flex items-center gap-4">
                    <Bag count={bag.length} usual={usual} />
                    <div className="min-w-0">
                      <h2 className="text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50">Tomorrow&apos;s bag</h2>
                      <p className="text-pretty text-[15px] text-ink-200" aria-live="polite">{weight(bag.length, usual)}</p>
                    </div>
                  </div>
                  <ul className="mt-2">
                    {bag.map((task) => (
                      <li key={task.id} className="py-1">
                        <button type="button" onClick={() => ui.edit(task)} className="max-w-full truncate rounded-lg text-left text-[17px] text-ink-50 outline-none focus-visible:ring-2 focus-visible:ring-sun-400">{task.title || "Untitled"}</button>
                      </li>
                    ))}
                  </ul>
                  <form onSubmit={pack} className="mt-1.5 flex items-center gap-2 border-b-2 border-white/20 focus-within:border-sun-400">
                    <input value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Something for tomorrow" placeholder="Something for tomorrow" className="h-11 min-w-0 flex-1 bg-transparent !text-[17px] text-ink-50 outline-none placeholder:text-ink-300" />
                    <Button type="submit" variant="ghost" size="icon" aria-label="Put it in the bag" disabled={!adding.trim()} className="text-ink-50"><Plus className="h-5 w-5" /></Button>
                  </form>
                  {keepsNotes && <RouteCard day={addDays(todayStart, 1)} bag={bag} notes={notes || none} ready={notesReady} fire={fire} onFed={() => scene.feed()} />}
                </section>

                {keepsNotes && (
                  <section className="mt-7" aria-label="Climbing log">
                    <h2 className="text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50">One line about today</h2>
                    <form onSubmit={keep} className="mt-0.5 flex items-center gap-2 border-b-2 border-white/20 focus-within:border-sun-400">
                      <input value={line} onChange={(e) => { setLine(e.target.value); setKept(false); }} aria-label="One line about today" placeholder="How was it?" className="h-11 min-w-0 flex-1 bg-transparent !text-[17px] text-ink-50 outline-none placeholder:text-ink-300" />
                      <button type="submit" disabled={!line.trim() || !notesReady} className={cn(quiet, "disabled:opacity-40")}>Keep it</button>
                    </form>
                    <p className="mt-1.5 text-sm text-ink-300" role="status">{kept ? `Written down in your note “${LOG_TITLE}”.` : `Goes in your notes, in “${LOG_TITLE}”.`}</p>
                  </section>
                )}

                <Button className="mt-8 h-12 px-6 text-base" onClick={() => setOut(true)}>Put out the fire</Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
