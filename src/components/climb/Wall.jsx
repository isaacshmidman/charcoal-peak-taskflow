// @ts-nocheck
/**
 * @file On the wall: one task, a clock, and nothing else. The climber goes
 * up hold by hold for as long as you are at it (engine/wall.js), and every
 * part of the task you tick is a bolt clipped on the way.
 *
 * The clock is only company. It can be rested, made longer or left off,
 * and nothing is lost by coming down early.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { inMetres } from "@/lib/climb/metres";
import { climbedFor, climbOn, clockOf, endPitch, LENGTHS, longer, rest, startPitch } from "@/lib/climb/pitch";
import * as sound from "@/lib/climb/sound";
import { isModalOpen, isTypingTarget } from "@/lib/shortcuts";
import { useSize } from "@/hooks/useSize";
import { cn } from "@/lib/utils";
import { WallScene } from "./engine/wall";
import { useStage } from "./engine/stage";
import { usePitchClock } from "./usePitchClock";

/** A task's id as a number: the same rock every time it is climbed. */
const rockOf = (id) => [...String(id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 99991, 7);

/** "23:41", large. */
function Clock({ seconds, left, minutes, resting }) {
  return (
    <p className={cn("font-semibold tabular-nums leading-[0.95] tracking-[-0.05em] text-[clamp(4.2rem,19vw,5.4rem)] lg:text-[clamp(6rem,10.5vw,10rem)]", resting && "opacity-45")} data-testid="wall-clock" role="timer">
      {clockOf(minutes ? left : seconds)}
    </p>
  );
}

/** The parts of the task, each one a bolt. */
function Bolts({ parts, onToggle }) {
  if (!parts.length) return null;
  return (
    <ul className="mt-5 max-h-[24vh] space-y-0.5 overflow-y-auto lg:max-h-[30vh]" aria-label="Its parts">
      {parts.map((part) => (
        <li key={part.id}>
          <label className="flex cursor-pointer items-center gap-3 py-1.5 text-[17px]">
            <Checkbox checked={part.status === "done"} onCheckedChange={() => onToggle(part)} aria-label={part.title} tone="border-ink-700 dark:border-ink-200" />
            <span className={cn("min-w-0 truncate", part.status === "done" && "line-through opacity-60")}>{part.title}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export default function Wall({ taskId, route, tasks, ui }) {
  const navigate = useNavigate();
  const { pitch, seconds, left, over, resting } = usePitchClock();
  const id = taskId || pitch?.taskId || "";
  const task = tasks.find((t) => t.id === id);
  const on = Boolean(pitch && task && pitch.taskId === task.id);
  const parts = useMemo(
    () => tasks.filter((t) => t.parent_id === id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999)),
    [tasks, id],
  );
  const clipped = parts.filter((p) => p.status === "done").length;

  const [scene] = useState(() => new WallScene());
  const [canvas, redraw] = useStage(scene);
  // Below a wide screen the words are at the foot: the climber stays above them.
  const [board, { height: covered }] = useSize();
  useEffect(() => { scene.covered = covered; redraw.current(); }, [scene, redraw, covered]);
  useEffect(() => {
    scene.set({
      seed: rockOf(id || "nothing"),
      seconds: () => (on && pitch ? climbedFor(pitch) : 0),
      length: on ? pitch.minutes * 60 : 0,
      resting: on && Boolean(pitch.restingSince),
      parts: clipped,
    });
    redraw.current();
  }, [scene, redraw, id, on, pitch, clipped]);
  // Someone who wants less motion gets a new picture every ten seconds.
  const still = Math.floor(seconds / 10);
  useEffect(() => { redraw.current(); }, [redraw, still]);
  useEffect(() => sound.wind(() => 0.35 + Math.min(0.4, seconds / 4000)), []); // eslint-disable-line react-hooks/exhaustive-deps

  // The bell, once, when the time is up while you are here.
  const rung = useRef(over);
  useEffect(() => {
    if (over && !rung.current) sound.bell();
    rung.current = over;
  }, [over]);

  // The clock in the tab, for when the work is in another one.
  useEffect(() => {
    if (!on) return undefined;
    const was = document.title;
    return () => { document.title = was; };
  }, [on]);
  useEffect(() => {
    if (on) document.title = `${over ? "Time" : clockOf(pitch.minutes ? left : seconds)} · ${task.title}`;
  });

  const finish = () => {
    endPitch();
    if (task.status !== "done") ui.toggleDone(task);
    navigate("/Climb");
  };
  const comeDown = () => { endPitch(); navigate("/Climb"); };

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !isModalOpen() && !isTypingTarget(e.target)) navigate("/Climb"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const stop = route.stops.find((s) => s.id === id);
  const choices = route.stops.filter((s) => !s.done);

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <Link to="/Climb" className="absolute left-[var(--gutter)] top-4 z-10 inline-flex w-max items-center gap-2 rounded-full bg-[rgb(var(--hill-5-c)/0.72)] px-4 py-2.5 text-[15px] font-medium text-white outline-none transition-colors hover:bg-[var(--hill-5)] focus-visible:ring-2 focus-visible:ring-sun-400 sm:top-6">
        <ArrowLeft className="h-4 w-4" /> Back to the mountain
      </Link>
      <div ref={board} className="on-sky absolute inset-x-0 bottom-0 flex flex-col px-[var(--gutter)] lg:left-[62%] lg:top-0 lg:pb-10 lg:pl-6 lg:pt-10">
        {!task ? (
          <div className="wall-board lg:mb-auto lg:mt-[12vh]">
            <h1 className="ds-page-title">{choices.length ? "Pick one thing" : "Nothing left to climb"}</h1>
            <p className="ds-page-sub">{choices.length ? "Just that, until it's done." : "Today is all done. Add something, or go to camp."}</p>
            <ul className="mt-3 max-h-[40vh] overflow-y-auto">
              {choices.map((choice) => (
                <li key={choice.id}>
                  <Link to={`/Climb?view=wall&task=${encodeURIComponent(choice.id)}`} className="-mx-3 flex items-baseline justify-between gap-3 rounded-2xl px-3 py-2.5 text-[17px] font-medium outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="min-w-0 truncate">{choice.task.title}</span>
                    <span className="shrink-0 text-sm font-normal tabular-nums text-ink-600 dark:text-ink-300">{inMetres(choice.metres)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : !on ? (
          <div className="wall-board lg:mb-auto lg:mt-[12vh]">
            <h1 className="ds-page-title text-balance [overflow-wrap:anywhere]">{task.title}</h1>
            {task.status === "done" ? (
              <>
                <p className="ds-page-sub">Already climbed.</p>
                <Button className="mt-5 h-11 px-5 text-[15px]" onClick={() => navigate("/Climb")}>Back to the mountain</Button>
              </>
            ) : (
              <>
                <p className="ds-page-sub">{stop ? `${inMetres(stop.metres)}. ` : ""}How long do you want to climb?</p>
                {pitch && <p className="mt-1 text-[15px] text-ink-800 dark:text-ink-200">This ends the one you&apos;re on, {pitch.title}.</p>}
                <Bolts parts={parts} onToggle={ui.toggleDone} />
                <div className="mt-5 grid grid-cols-2 gap-2">
                  {LENGTHS.map(({ minutes, name, says }) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => { sound.clip(); startPitch(task, minutes); }}
                      className={cn(
                        "rounded-[1.3rem] px-4 py-3 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none",
                        minutes === 25 ? "bg-sun-400 text-ink-950" : "bg-[var(--hill-5)] text-white",
                      )}
                    >
                      <span className="block text-[17px] font-semibold tracking-[-0.015em]">{name}</span>
                      <span className="block text-sm opacity-80">{says}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="wall-board lg:mb-auto lg:mt-[10vh]" data-testid="on-the-wall">
            <Clock seconds={seconds} left={left} minutes={pitch.minutes} resting={resting} />
            <h1 className="mt-2 text-balance text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.025em] text-ink-900 [overflow-wrap:anywhere] dark:text-ink-50 lg:text-[2rem]">{task.title}</h1>
            <p className="mt-1 text-[15px] text-ink-800 dark:text-ink-200" aria-live="polite">
              {over ? "That's your time. Finished, or a bit more?" : resting ? "Resting. Nothing's running." : pitch.minutes ? " " : "No clock. Climb as long as you like."}
            </p>
            <Bolts parts={parts} onToggle={ui.toggleDone} />
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button className="h-11 px-5 text-[15px]" onClick={finish}>It&apos;s done</Button>
              {over
                ? <Button variant="outline" className="h-11 px-5 text-[15px]" onClick={() => longer(10)}>10 more minutes</Button>
                : <Button variant="outline" className="h-11 px-5 text-[15px]" onClick={resting ? climbOn : rest}>{resting ? "Climb on" : "Rest"}</Button>}
              <Button variant="ghost" className="h-11 px-4 text-[15px]" onClick={comeDown}>Come down</Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
