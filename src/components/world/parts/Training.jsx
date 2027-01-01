// @ts-nocheck
/**
 * @file Training: a clearing at the edge of the land, to get better at the
 * work rather than do it. For now, to breathe: pick an exercise and a
 * length, and the land and the ring breathe with you
 * (lib/train/breath.js; the land's part is `train` in engine/scene.js).
 *
 *   &breathe=<exercise>  the one it is suggested to begin with
 *   &then=<task>         come from climbing that task, and go back to it
 *
 * Nothing is scored, and stopping early is only stopping.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useAwake } from "@/hooks/useAwake";
import * as sound from "@/lib/climb/sound";
import { climbPath, MOUNTAIN_PATH } from "@/lib/world/parts";
import { breathAt, EXERCISES, exerciseBy } from "@/lib/train/breath";
import { addSat, FELT, feltLast, readSat, worksBest } from "@/lib/train/log";
import { cn } from "@/lib/utils";
import Panel from "./Panel";

const big = "h-11 px-5 text-[15px]";
const minutesOf = (n) => `${n} minute${n === 1 ? "" : "s"}`;
/** How far round the ring is, in its own units. */
const ROUND = 2 * Math.PI * 47;

const STUDIES = [
  ["Settle", "raised people's mood more than meditation did, in a study of 108 adults", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9873947"],
  ["Breathing exercises", "lowered stress by a small to medium amount, across 12 trials", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9828383/"],
];

/** Which one, and for how long. */
function Choose({ first, onStart }) {
  const best = worksBest(readSat());
  const order = first ? [first, ...EXERCISES.filter((e) => e !== first)] : EXERCISES;
  return (
    <>
      <h1 className="ds-page-title">Training</h1>
      <p className="mt-1 text-[15px] text-ink-200">A quiet minute, to settle down or get ready.</p>
      <ul className="mt-3">
        {order.map((exercise) => (
          <li key={exercise.id} className="border-t border-white/15 py-3">
            <h2 className="text-[1.2rem] font-semibold tracking-[-0.02em] text-ink-50">{exercise.name}</h2>
            <p className="text-[15px] text-ink-200">{exercise.when}. {exercise.how}</p>
            {best === exercise.id && <p className="text-[15px] text-sun-300">This one leaves you calmer most often.</p>}
            <div className="mt-2 flex gap-2">
              {exercise.minutes.map((minutes, i) => (
                <button
                  key={minutes}
                  type="button"
                  aria-label={`${exercise.name}, ${minutesOf(minutes)}`}
                  onClick={() => onStart(exercise, minutes)}
                  className={cn("h-11 rounded-full px-5 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-white", exercise === order[0] && !i ? "bg-sun-400 text-ink-950 hover:bg-sun-300" : "bg-white/10 text-white hover:bg-white/20")}
                >
                  {minutes} min
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-white/15 pt-3 text-sm text-ink-300">If you feel dizzy, stop and breathe as you normally do. This is no substitute for medical care.</p>
      <details className="mt-2 text-sm text-ink-300">
        <summary className="w-max cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-sun-400">Does it work?</summary>
        <ul className="mt-1 space-y-1">
          {STUDIES.map(([name, says, link]) => <li key={link}>{name} <a href={link} target="_blank" rel="noreferrer" className="underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-sun-400">{says}</a>.</li>)}
        </ul>
        <p className="mt-1">Both effects are averages. Go by what helps you.</p>
      </details>
    </>
  );
}

/** One being done: the ring, a word and a count. */
function Breathe({ stage, exercise, minutes, onDone, onStop }) {
  const still = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(() => breathAt(exercise, minutes, 0));
  const clock = useRef({ gone: 0, since: 0 });
  const full = useRef(0);
  const air = useRef(null);
  const way = useRef(null);
  const first = useRef(null);
  useAwake(!paused);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);

  // Nobody can follow it in a tab they aren't looking at.
  useEffect(() => {
    const away = () => { if (document.visibilityState !== "visible") setPaused(true); };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, []);

  useEffect(() => { stage?.breathe(paused ? null : () => full.current); }, [stage, paused]);
  useEffect(() => () => stage?.breathe(null), [stage]);

  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (paused) return undefined;
    const it = clock.current;
    it.since = performance.now();
    let frame = 0;
    let said = "";
    const tick = () => {
      const seconds = it.gone + (performance.now() - it.since) / 1000;
      const at = breathAt(exercise, minutes, seconds);
      full.current = at.full;
      if (air.current && !still) air.current.style.transform = `scale(${(0.5 + at.full * 0.5).toFixed(3)})`;
      if (way.current) way.current.style.strokeDashoffset = String(ROUND * (1 - at.share));
      const says = `${at.step}:${at.left}`;
      if (says !== said) { said = says; setNow(at); }
      if (at.over) { done.current(); return; }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(frame); it.gone += (performance.now() - it.since) / 1000; };
  }, [paused, exercise, minutes, still]);

  // The sound of each step, as long as it is.
  const { step, over } = now;
  useEffect(() => {
    if (paused || step < 0 || over) return undefined;
    const i = step % exercise.steps.length;
    const to = exercise.steps[i].to - exercise.steps[(i || exercise.steps.length) - 1].to;
    return to ? sound.breath(to > 0, exercise.steps[i].seconds) : undefined;
  }, [step, over, paused, exercise]);

  return (
    <div className="flex flex-col items-center text-center">
      <h1 className="sr-only">{exercise.name}, {minutesOf(minutes)}</h1>
      <div className="relative my-2 grid h-[11rem] w-[11rem] place-items-center sm:my-4 sm:h-[17rem] sm:w-[17rem]">
        <span ref={air} aria-hidden="true" className="absolute inset-[8%] rounded-full bg-night-line-strong" style={{ transform: still ? "none" : "scale(0.5)" }} />
        <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="47" fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth="1.4" />
          <circle ref={way} cx="50" cy="50" r="47" fill="none" stroke="#ffc02e" strokeWidth="1.8" strokeLinecap="round" strokeDasharray={ROUND} strokeDashoffset={ROUND} />
        </svg>
        <span aria-hidden="true" className="relative" data-testid="breath-word">
          <span className="block text-[1.2rem] font-semibold tracking-[-0.02em] text-white sm:text-[1.45rem]">{paused ? "Paused" : now.word}</span>
          <span className="block text-[1.6rem] font-semibold tabular-nums leading-tight text-white">{paused ? "" : now.left}</span>
        </span>
      </div>
      <p className="sr-only" role="status">{paused ? "Paused" : now.word}</p>
      <div className="flex gap-2">
        <Button ref={first} variant="outline" className={big} onClick={() => setPaused(!paused)}>{paused ? "Go on" : "Pause"}</Button>
        <Button variant="ghost" className="h-11 px-3 text-[15px]" onClick={onStop}>Stop</Button>
      </div>
    </div>
  );
}

/** Afterwards: how that was, and where to now. */
function After({ task, onAgain }) {
  const [felt, setFelt] = useState("");
  const top = useRef(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); }, []);
  return (
    <div data-testid="breathed">
      <h1 ref={top} tabIndex={-1} className="ds-page-title outline-none">Well done</h1>
      <p id="felt" className="mt-1 text-[17px] text-ink-200">How do you feel now?</p>
      <div role="group" aria-labelledby="felt" className="mt-3 flex flex-wrap gap-2">
        {FELT.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={felt === value} onClick={() => { setFelt(value); feltLast(value); }} className={cn("h-11 rounded-full px-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-white", felt === value ? "bg-sun-400 text-ink-950" : "bg-white/10 text-white hover:bg-white/20")}>{label}</button>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-300" role="status">
        {felt === "tenser" ? "That happens. A shorter one, or a different one, may suit you better." : "Your answer stays on this device. It helps find the one that works best for you."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {task
          ? <Button asChild className={cn(big, "max-w-full")}><Link to={climbPath(task.id)}><span className="truncate">Climb {task.title || "it"}</span></Link></Button>
          : <Button asChild className={big}><Link to={climbPath()}>Pick something to climb</Link></Button>}
        <Button variant="outline" className={big} onClick={onAgain}>Breathe again</Button>
      </div>
    </div>
  );
}

export default function Training({ stage, place, tasks }) {
  const [params] = useSearchParams();
  const task = tasks.find((t) => t.id === params.get("then"));
  const [doing, setDoing] = useState(null);
  const [after, setAfter] = useState(false);
  useEffect(() => { if (place) stage?.train({ place }); }, [stage, place]);

  const start = (exercise, minutes) => { setAfter(false); setDoing({ exercise, minutes }); };
  const finish = useCallback(() => {
    addSat(doing.exercise.id, doing.minutes);
    sound.ledge();
    setDoing(null);
    setAfter(true);
  }, [doing]);

  return (
    <Panel stage={stage} label="Training" className={cn(!doing && "is-tall")} back={task ? climbPath(task.id) : MOUNTAIN_PATH} backTo={task ? "Your climb" : "The mountain"} data-testid="training">
      {doing
        ? <Breathe stage={stage} {...doing} onDone={finish} onStop={() => setDoing(null)} />
        : after ? <After task={task} onAgain={() => setAfter(false)} /> : <Choose first={exerciseBy(params.get("breathe"))} onStart={start} />}
    </Panel>
  );
}
