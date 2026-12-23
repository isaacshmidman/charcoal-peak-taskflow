// @ts-nocheck
/**
 * @file One expedition: a mountain as tall as its steps need, to scroll up
 * and down, with you on it. It opens on the top, then goes down to where
 * you are. A step ticked, here, is walked; camps light up as they are
 * reached; and at the top there is a flag to plant.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, Mountain as MountainIcon } from "lucide-react";
import { format } from "date-fns/format";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { Birds, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useExpeditionChanges } from "@/hooks/useExpeditions";
import { useMedia } from "@/hooks/useMedia";
import { useSize } from "@/hooks/useSize";
import { dayLabel, fromDateStr, lateLabel } from "@/lib/dates";
import { isViewShown } from "@/lib/navigation";
import { inMetres } from "@/lib/climb/metres";
import { summitPage } from "@/lib/climb/expedition";
import { standsAt, tallMountain } from "@/lib/climb/tall";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import "@/components/notes/journal/journal.css";
import { Clouds, Mountain } from "./Mountain";
import Party from "./Party";
import Plan from "./Plan";
import "./expedition.css";

const COLOURS = ["#ffc02e", "#e2521f", "#ffffff", "#4f9bd9", "#6cc28a"];
/** Where in the window the climber is kept, from its top. */
const EYES = 0.58;
const nameSeed = (name) => [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

/** A sign on the way: a step still to go, or one that has been climbed. */
function Step({ task, done, next, spot, slim, today, onTick, onOpen }) {
  const late = !done && task.due_date && task.due_date < today;
  const when = !task.due_date || done ? "" : late ? lateLabel(task.due_date) : dayLabel(task.due_date);
  return (
    <li className="tall-spot" data-side={spot.side} data-slim={slim || undefined} style={{ left: spot.x, top: spot.y }}>
      <div className={cn("tall-sign", done && "is-done", next && "is-next")}>
        <div className="tall-board">
          <button type="button" role="checkbox" aria-checked={done} aria-label={task.title || "Untitled"} onClick={onTick} className="trail-tick">
            {done && <Check className="h-3.5 w-3.5" strokeWidth={3.4} aria-hidden="true" />}
          </button>
          <button type="button" onClick={onOpen} className="trail-name" aria-label={`Open ${task.title || "Untitled"}`}>
            <span className="line-clamp-2">{task.title || "Untitled"}</span>
            {when && <span className={cn("tall-when", late && "is-late")}>{when}</span>}
          </button>
        </div>
        {next && (
          <Link to={`/Climb?view=wall&task=${task.id}`} className="tall-go">Climb it now <ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
        )}
      </div>
    </li>
  );
}

export default function Expedition({ way, today, ui }) {
  const still = useReducedMotion();
  const navigate = useNavigate();
  const wide = useMedia("(min-width: 1024px)");
  const [box, { width, height: tallness }] = useSize();
  const { change, giveUp } = useExpeditionChanges();
  const notes = useOfflineEntityMutation("Note");
  const canWrite = isViewShown("/Notes");
  const { total, at, camps, atTop, stored, name } = way;

  const tall = useMemo(
    () => (width ? tallMountain({ steps: total, camps, width, seed: nameSeed(name), left: wide ? 372 : 0, sky: wide ? 372 : 384 }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [total, width, wide, name],
  );
  const place = tall ? standsAt(tall, total ? at : 0) : 0;

  // ── Looking up and down ──
  const party = useRef(null);
  const climber = useRef(null);
  const flight = useRef(0);
  /** Whether the window goes where the climber goes. */
  const following = useRef(false);
  const [high, setHigh] = useState(0);
  const eyes = useCallback((y) => Math.max(0, y - (box.current?.clientHeight || 0) * EYES), [box]);
  const flyTo = useCallback((to, ms) => {
    cancelAnimationFrame(flight.current);
    const el = box.current;
    if (!el) return;
    if (still || ms <= 0) { el.scrollTop = to; return; }
    const from = el.scrollTop;
    const began = performance.now();
    const go = (now) => {
      const t = Math.min(1, (now - began) / ms);
      el.scrollTop = from + (to - from) * (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
      if (t < 1) flight.current = requestAnimationFrame(go);
    };
    flight.current = requestAnimationFrame(go);
  }, [box, still]);
  useEffect(() => () => cancelAnimationFrame(flight.current), []);
  /** Somebody took hold of the page: it is theirs. */
  const letGo = () => { cancelAnimationFrame(flight.current); following.current = false; };

  // Open on the top, once a visit, then come down to where they are. When
  // the mountain changes height the climber stays where they were on screen.
  const opened = useRef(false);
  const stood = useRef(null);
  useLayoutEffect(() => {
    if (!tall || !tallness) return undefined;
    const y = tall.at(place)[1];
    if (opened.current) {
      if (stood.current && stood.current.tall !== tall) box.current.scrollTop += y - stood.current.y;
      stood.current = { tall, y };
      return undefined;
    }
    opened.current = true;
    stood.current = { tall, y };
    const key = `expeditionSeen:${way.id}`;
    let seen = still;
    try { seen ||= sessionStorage.getItem(key) === "true"; sessionStorage.setItem(key, "true"); } catch { /* it opens on the top again */ }
    if (seen || eyes(y) < 60) { box.current.scrollTop = eyes(y); return undefined; }
    box.current.scrollTop = 0;
    const timer = setTimeout(() => flyTo(eyes(y), Math.min(3600, 1500 + eyes(y) * 0.45)), 1000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tall, tallness > 0]);

  const onMove = (x, y, going) => {
    climber.current = y;
    if (stood.current) stood.current.y = y;
    if (!following.current || !going || still) return;
    const el = box.current;
    if (el) el.scrollTop += (eyes(y) - el.scrollTop) * 0.09;
  };

  // ── What happens on the way ──
  const [cheer, setCheer] = useState("");
  const was = useRef({ at, total });
  const got = useRef("");
  useEffect(() => {
    const before = was.current;
    was.current = { at, total };
    if (at <= before.at || total !== before.total) return;
    // Said when they get there, not when it is ticked.
    got.current = total && at === total ? "top" : camps.includes(at) ? `Camp ${camps.indexOf(at) + 1}` : "step";
    if (still) onArrive();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, total]);
  const onArrive = () => {
    const what = got.current;
    got.current = "";
    if (!what) return;
    if (what === "top") { sound.top(); party.current?.celebrate(COLOURS, 90); setCheer("The top!"); return; }
    sound.ledge();
    if (what !== "step") { party.current?.celebrate(COLOURS, 34); setCheer(what); }
  };
  useEffect(() => {
    if (!cheer) return undefined;
    const timer = setTimeout(() => setCheer(""), 3400);
    return () => clearTimeout(timer);
  }, [cheer]);
  useEffect(() => sound.wind(() => 0.15 + high * 0.4), [high]);

  const tick = (task) => { following.current = true; cancelAnimationFrame(flight.current); ui.toggleDone(task); };

  const plant = async () => {
    sound.top();
    party.current?.celebrate(COLOURS, 90);
    flyTo(0, 1200);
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
    navigate("/Expeditions");
  };

  return (
    <>
      <div
        ref={box}
        className="tall absolute inset-0 overflow-y-auto overflow-x-hidden"
        data-testid="expedition"
        tabIndex={-1}
        onWheel={letGo}
        onTouchStart={letGo}
        onScroll={(e) => {
          const el = e.currentTarget;
          const now = 1 - el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
          if (Math.abs(now - high) > 0.012) setHigh(now);
        }}
      >
        {/* The sky stays put; it gets thinner and darker the higher you look. */}
        <div aria-hidden="true" className="pointer-events-none sticky top-0 z-0 h-0">
          <div className="sky absolute inset-x-0 top-0 h-[100dvh] overflow-hidden" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 55%, var(--sky-low))" }}>
            <div className="absolute inset-0" style={{ background: "linear-gradient(var(--thin-air), transparent 85%)", opacity: high * 0.75 }} />
            <Stars />
            <Journey size={wide ? 76 : 56} top={wide ? 20 : 22} bottom={52} from={wide ? 42 : 20} to={92} />
            <Birds style={{ left: "70%", top: "42%" }} />
            <div className="absolute inset-x-0 bottom-0" style={{ transform: `translateY(${high * 78}%)` }}>
              <div className="relative h-[34vh]">
                <div className="absolute inset-x-0 bottom-[13vh] h-0"><Ridge behind on={0} seed={3} height={150} width={1300} /></div>
                <div className="absolute inset-x-0 bottom-0 h-[13vh] bg-[var(--hill-0)]" />
                <div className="absolute inset-x-0 bottom-[5vh] h-0"><Ridge behind on={1} seed={41} height={120} width={1300} /></div>
                <div className="absolute inset-x-0 bottom-0 h-[5vh] bg-[var(--hill-1)]" />
              </div>
            </div>
          </div>
        </div>

        {tall && (
          <div className="relative z-[1]" style={{ height: tall.height }}>
            <div className="on-sky absolute text-center" style={{ left: wide ? 372 : 0, right: 0, top: wide ? 104 : 112 }}>
              <p aria-hidden="true" className={cn("mx-auto max-w-[92%] truncate font-semibold leading-[1.1] tracking-[-0.04em] text-ink-900 dark:text-ink-50", name.length > 18 ? "text-[clamp(2rem,4.4vw,3.6rem)]" : "text-[clamp(2.6rem,6.4vw,5.2rem)]")}>{name}</p>
              <p className="mt-0.5 text-[17px] text-ink-800 dark:text-ink-200">
                {stored.reached ? `Reached on ${format(fromDateStr(stored.reached), "MMMM d")}` : total ? `${inMetres(way.height)}${stored.by ? `, by ${format(fromDateStr(stored.by), "MMMM d")}` : ""}` : "Nobody knows how high it is yet"}
              </p>
            </div>
            <Mountain tall={tall} at={place} reached={way.camp} />
            <Clouds tall={tall} />
            <ol aria-label={`The way up ${name}`} className="contents">
              {way.steps.map((task, i) => (
                <Step key={task.id} task={task} done={task.status === "done"} next={i === at} spot={tall.stops[i]} slim={tall.slim} today={today} onTick={() => tick(task)} onOpen={() => ui.edit(task)} />
              ))}
            </ol>
            {tall.tents.map((camp, i) => (
              <p key={camp.after} className="tall-spot" data-side={camp.side} style={{ left: camp.x, top: camp.y }}>
                <span className={cn("tall-camp", i < way.camp && "is-reached")}>Camp {i + 1} <span className="font-normal tabular-nums opacity-80">{inMetres(way.up(camp.after))}</span></span>
              </p>
            ))}
            <Party ref={party} tall={tall} place={place} onMove={onMove} onArrive={onArrive} />
            <div className="absolute inset-x-0 bottom-0 h-[12rem] sm:h-[12rem] md:h-[7.6rem]">
              <div className="land dark land-5 absolute inset-0">
                <Ridge on={5} seed={13} height={42} trees={18} treeHeight={34} width={1200} />
                <div className="absolute inset-x-0 top-5 text-center" style={{ left: wide ? 372 : 0 }}>
                  <p className="text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50">Base camp</p>
                  <p className="text-[15px] text-ink-300">Set off on {format(fromDateStr(stored.started), "MMMM d")}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* What passes under the navigation goes into the haze. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden h-[calc(var(--header-height)+1.75rem)] sm:block" style={{ background: "linear-gradient(var(--sky-top) var(--header-height), transparent)" }} />
      <Plan way={way} today={today} ui={ui} wide={wide} canWrite={canWrite} onWrite={write} onPlant={plant} onEnd={breakCamp} onChange={(changes) => change(way, changes)} onFind={() => { if (climber.current != null) flyTo(eyes(climber.current), 900); }} />

      <AnimatePresence>
        {cheer && (
          <motion.div
            role="status"
            className={cn("pointer-events-none absolute inset-x-0 z-30 flex justify-center lg:left-[23rem]", cheer === "The top!" ? "top-[64%]" : "top-[24%]")}
            initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ type: "spring", stiffness: 240, damping: 16 }}
          >
            <p className="flex items-center gap-3 rounded-full bg-[var(--hill-5)] px-7 py-3.5 text-[clamp(1.5rem,4vw,2.4rem)] font-semibold tracking-[-0.03em] text-white shadow-pop"><MountainIcon className="h-7 w-7 text-sun-400" aria-hidden="true" />{cheer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
