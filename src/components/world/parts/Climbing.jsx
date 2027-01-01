// @ts-nocheck
/**
 * @file Climbing one thing: any task there is, with a clock and nothing
 * else. Pick it, say for how long, and the climber goes up its side of the
 * mountain for as long as you are at it, with every part of it you tick a
 * flag on the way.
 *
 * The clock is only company. It can be rested, made longer or left off,
 * and nothing is lost by coming down early. It goes on while you are on
 * other pages (lib/climb/pitch.js).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { usePitchClock } from "@/components/climb/usePitchClock";
import { dayTimeLabel, lateLabel, toDateStr } from "@/lib/dates";
import { inMetres, metresOf, topPriority } from "@/lib/climb/metres";
import { climbOn, clockOf, endPitch, howFar, LENGTHS, longer, rest, startPitch } from "@/lib/climb/pitch";
import * as sound from "@/lib/climb/sound";
import { isModalOpen, isTypingTarget } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { trainingShown } from "@/lib/climb/shown";
import { breathePath, CAMP_PATH, climbPath, MOUNTAIN_PATH } from "@/lib/world/parts";
import { toClimb } from "@/lib/world/pick";
import { faceFor } from "@/lib/world/world";
import Panel, { partButton } from "./Panel";

/** How many of a group are listed before you say more about what you want. */
const MOST = 40;
/** The way to a quiet minute, for whoever wants one. */
const breathe = "mt-3 inline-block rounded text-[15px] font-medium text-ink-100 underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-sun-400";
const big = "h-11 px-5 text-[15px]";

/** Which one? */
function Pick({ stage, tasks, hidden, todayStart, pitch, ui }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => toClimb({ tasks, hidden, todayStart, search }), [tasks, hidden, todayStart, search]);
  const words = search.trim();
  const first = groups[0]?.tasks[0];
  // Nothing by that name: it can be written down and climbed at once.
  const make = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const made = await ui.createTask({ title: words, status: "todo", task_type: "one_time", due_date: toDateStr(todayStart) });
      if (made?.id) navigate(climbPath(made.id));
    } finally { setBusy(false); }
  };
  return (
    <Panel stage={stage} label="Pick something to climb" className="is-tall" data-testid="climb-pick">
      <h1 className="ds-page-title">Pick something to climb</h1>
      <p className="mt-1 text-[15px] text-ink-200">One thing, a clock if you want one, and the mountain.</p>
      {pitch && <Link to={climbPath(pitch.taskId)} className="mt-3 block truncate rounded-xl bg-sun-400 px-3.5 py-2.5 font-medium text-ink-950 outline-none focus-visible:ring-2 focus-visible:ring-white">Back to {pitch.title || "your climb"}</Link>}
      <form className="mt-3 flex items-center gap-2 border-b-2 border-white/25 focus-within:border-sun-400" onSubmit={(e) => { e.preventDefault(); if (first) navigate(climbPath(first.id)); else if (words) make(); }}>
        <Search aria-hidden="true" className="h-4 w-4 opacity-70" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Find a task" placeholder="Find a task, or write a new one" className="h-11 min-w-0 flex-1 bg-transparent !text-[17px] text-ink-50 outline-none placeholder:text-ink-300" />
      </form>
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name} className="mt-4">
          <h2 className="text-sm font-medium text-ink-300">{group.name}</h2>
          <ul className="mt-0.5">
            {group.tasks.slice(0, MOST).map((task) => (
              <li key={task.id}>
                <Link to={climbPath(task.id)} className="-mx-2 flex items-baseline gap-3 rounded-lg px-2 py-2 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sun-400">
                  <span className="min-w-0 flex-1 truncate text-[17px]">{task.title || "Untitled"}</span>
                  <span className="shrink-0 text-sm tabular-nums text-ink-300">{group.name === "Late" ? lateLabel(task.due_date) : group.name === "Today" ? task.task_time : task.due_date ? dayTimeLabel(task.due_date, "") : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
          {group.tasks.length > MOST && <p className="mt-1 text-sm text-ink-300">And {group.tasks.length - MOST} more. Type part of its name to find one.</p>}
        </section>
      ))}
      {!groups.length && (words
        ? <Button className={cn(big, "mt-4 max-w-full")} disabled={busy} onClick={make}><span className="truncate">Climb “{words}”</span></Button>
        : <p className="mt-4 text-[17px] text-ink-200">Nothing is open. Write something above and climb that.</p>)}
    </Panel>
  );
}

/** The parts of the task, each one a flag on the way. */
function Parts({ parts, onToggle }) {
  if (!parts.length) return null;
  return (
    <ul className="mt-4 space-y-0.5" aria-label="Its parts">
      {parts.map((part) => (
        <li key={part.id}>
          <label className="flex cursor-pointer items-center gap-3 py-1.5 text-[17px]">
            <Checkbox checked={part.status === "done"} onCheckedChange={() => onToggle(part)} aria-label={part.title} tone="border-ink-200" />
            <span className={cn("min-w-0 truncate", part.status === "done" && "line-through opacity-60")}>{part.title}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function Climb({ stage, task, tasks, priorities, faces, route, clock, ui }) {
  const navigate = useNavigate();
  const { pitch, seconds, left, over, resting } = clock;
  const id = task.id;
  const on = pitch?.taskId === id;
  const parts = useMemo(() => tasks.filter((t) => t.parent_id === id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999)), [tasks, id]);
  const metres = metresOf(task, { top: topPriority(priorities), parts: parts.length });
  /** What it came to, once it is finished. */
  const [ended, setEnded] = useState(null);
  // The way up it stays the same one, even when finishing it moves it to another day.
  const [face] = useState(() => faceFor(task, faces));

  // ── The climber on it ──
  const latest = useRef(null);
  latest.current = on ? pitch : null;
  const done = Boolean(ended) || (task.status === "done" && !on);
  const said = JSON.stringify(parts.map((part) => part.status === "done"));
  useEffect(() => {
    stage?.climb({
      key: id, line: face.line, face: face.index, at: face.at || { x: 0, z: 0 },
      share: () => (latest.current ? howFar(latest.current) : 0),
      resting: on && resting, done, parts: JSON.parse(said),
    });
  }, [stage, id, face, on, resting, done, said]);
  // Someone who wants less motion gets a new picture every ten seconds.
  const every = Math.floor(seconds / 10);
  useEffect(() => { stage?.wake(200); }, [stage, every]);
  useEffect(() => {
    if (!ended || !stage) return undefined;
    const timer = setTimeout(() => stage.cheer(), stage.still ? 0 : 3300);
    return () => clearTimeout(timer);
  }, [ended, stage]);
  const [eyes, setEyes] = useState(false);
  useEffect(() => { stage?.through(eyes); }, [stage, eyes]);

  // The bell, once, when the time is up while you are here.
  const rung = useRef(over);
  useEffect(() => {
    if (on && over && !rung.current) sound.bell();
    rung.current = over;
  }, [on, over]);

  // The clock in the tab, for when the work is in another one.
  useEffect(() => {
    if (!on) return undefined;
    const was = document.title;
    return () => { document.title = was; };
  }, [on]);
  useEffect(() => { if (on) document.title = `${over ? "Time" : clockOf(pitch.minutes ? left : seconds)} · ${task.title}`; });

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || isModalOpen()) return;
      if (e.key === "i" || e.key === "I") setEyes((was) => !was);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const finish = () => {
    setEnded({ seconds: on ? seconds : 0, metres });
    if (on) endPitch();
    setEyes(false);
    sound.top();
    if (task.status !== "done") ui.toggleDone(task);
  };
  const comeDown = () => { endPitch(); navigate(MOUNTAIN_PATH); };
  const start = (minutes) => { sound.clip(); setEnded(null); startPitch(task, minutes); };

  const title = <h1 className="text-balance text-[1.5rem] font-semibold leading-[1.15] tracking-[-0.025em] text-ink-50 [overflow-wrap:anywhere]">{task.title || "Untitled"}</h1>;
  const eye = stage && !done && (
    <button type="button" className={cn(partButton, eyes && "bg-sun-400 text-ink-950 hover:bg-sun-400")} aria-pressed={eyes} aria-label="Through the climber's eyes" title="Through the climber's eyes (i)" onClick={() => setEyes(!eyes)}><Eye className="h-[18px] w-[18px]" /></button>
  );

  if (done) {
    const all = route.stops.length > 0 && route.at === route.stops.length;
    return (
      <Panel stage={stage} label="Climbed" data-testid="climbed">
        {title}
        <p className="mt-1.5 text-[17px] text-ink-200" role="status">
          {ended ? <>Climbed. {inMetres(ended.metres)}{ended.seconds >= 60 && <> in {clockOf(ended.seconds)}</>}.{all && " And that's all of today."}</> : "Already climbed."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className={big} onClick={() => navigate(climbPath())}>Climb something else</Button>
          <Button asChild variant="outline" className={big}>{all ? <Link to={CAMP_PATH}>Make camp</Link> : <Link to={MOUNTAIN_PATH}>Look around</Link>}</Button>
        </div>
      </Panel>
    );
  }

  if (!on) {
    return (
      <Panel stage={stage} label="Climb it" tools={eye} back={climbPath()} backTo="Something else" data-testid="climb-start">
        {title}
        <p className="mt-1.5 text-[17px] text-ink-200">{inMetres(metres)}. How long do you want to climb?</p>
        {pitch && <p className="mt-1 text-[15px] text-ink-200">This ends the one you&apos;re on, {pitch.title}.</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {LENGTHS.map(({ minutes, name, says }) => (
            <button key={minutes} type="button" onClick={() => start(minutes)} className={cn("rounded-[1.2rem] px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-white", minutes === 25 ? "bg-sun-400 text-ink-950 hover:bg-sun-300" : "bg-white/10 text-white hover:bg-white/20")}>
              <span className="block text-[17px] font-semibold tracking-[-0.015em]">{name}</span>
              <span className="block text-sm opacity-80">{says}</span>
            </button>
          ))}
        </div>
        {trainingShown() && <Link to={breathePath({ breathe: "steady", then: id })} className={breathe}>Breathe for a minute or two first</Link>}
        <Parts parts={parts} onToggle={ui.toggleDone} />
      </Panel>
    );
  }

  return (
    <Panel stage={stage} label="Your climb" tools={eye} data-testid="on-the-wall">
      <p className={cn("font-semibold tabular-nums leading-[0.95] tracking-[-0.05em] text-[clamp(3.6rem,17vw,4.6rem)] sm:text-[5.2rem]", resting && "opacity-50")} data-testid="wall-clock" role="timer">{clockOf(pitch.minutes ? left : seconds)}</p>
      <div className="mt-2.5">{title}</div>
      <p className="mt-1 text-[15px] text-ink-200 empty:hidden" aria-live="polite">
        {over ? "That's your time. Finished, or a bit more?" : resting ? "Resting. Nothing's running." : pitch.minutes ? "" : "No clock. Climb as long as you like."}
      </p>
      <Parts parts={parts} onToggle={ui.toggleDone} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button className={big} onClick={finish}>It&apos;s done</Button>
        {over
          ? <Button variant="outline" className={big} onClick={() => longer(10)}>10 more minutes</Button>
          : <Button variant="outline" className={big} onClick={resting ? climbOn : rest}>{resting ? "Climb on" : "Rest"}</Button>}
        <Button variant="ghost" className="h-11 px-3 text-[15px]" onClick={comeDown}>Come down</Button>
      </div>
      {resting && trainingShown() && <Link to={breathePath({ breathe: "settle", then: id })} className={breathe}>Breathe for a minute</Link>}
    </Panel>
  );
}

export default function Climbing({ id, stage, tasks, priorities, hidden, todayStart, faces, route, ui }) {
  const clock = usePitchClock();
  const task = tasks.find((t) => t.id === id);
  useEffect(() => sound.wind(() => 0.4), []);
  // Nothing picked yet: the mountain is seen whole again behind the list.
  useEffect(() => { if (!task) stage?.leave(); }, [stage, task]);
  return task
    ? <Climb key={id} stage={stage} task={task} tasks={tasks} priorities={priorities} faces={faces} route={route} clock={clock} ui={ui} />
    : <Pick stage={stage} tasks={tasks} hidden={hidden} todayStart={todayStart} pitch={clock.pitch} ui={ui} />;
}
