// @ts-nocheck
/**
 * @file The lookout: everything ever finished, in metres. Out over the
 * clouds are the real mountains those metres have taken you up, each as
 * tall as it is beside the others (engine/scene.js, `range`). Here, a range
 * of your own: a peak for every day, as high as that day was.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { format } from "date-fns/format";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { fromDateStr } from "@/lib/dates";
import { climbedDays, inMetres, MOUNTAINS, seedOf, standing } from "@/lib/climb/metres";
import { wallLog } from "@/lib/climb/pitch";
import { rng } from "@/lib/sky";
import { cn } from "@/lib/utils";
import Panel from "./Panel";
import Peaks from "./Peaks";

/** How many of a person's days are drawn; the metres count all of them. */
const DAYS = 180;

/** One day's peak, always the same shape for the same day. */
function DayPeak({ day, height, on, delay, still }) {
  const r = rng(seedOf(day.day) * 3 + 1);
  r();
  const tip = 38 + (r() - 0.5) * 16;
  const y = 132 - height;
  const shoulder = 0.42 + r() * 0.2;
  const d = `M-8 132L${tip * 0.5} ${132 - height * shoulder}L${tip * 0.62} ${132 - height * (shoulder + 0.05)}L${tip} ${y}L${tip + (84 - tip) * 0.42} ${132 - height * (0.5 + r() * 0.12)}L84 132z`;
  return (
    <svg viewBox="0 0 76 140" width="76" height="140" aria-hidden="true" className="block overflow-visible">
      <motion.g initial={still ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} style={{ originY: "132px" }} transition={{ delay, type: "spring", stiffness: 130, damping: 14 }}>
        <path d={d} fill={on ? "#ffc02e" : "var(--edge-2)"} className="transition-[fill]" />
        <path d={d} fill={on ? "#f0a81c" : "var(--hill-3)"} transform="translate(0 3)" className="transition-[fill]" />
        {height > 62 && <path d={`M${tip} ${y}L${tip - 9} ${y + 15}L${tip - 3} ${y + 12}L${tip + 2} ${y + 19}L${tip + 10} ${y + 13}z`} fill="var(--snow)" />}
      </motion.g>
    </svg>
  );
}

export default function Range({ stage, place, tasks, priorities, hidden }) {
  const still = useReducedMotion();
  const days = useMemo(
    () => climbedDays({ tasks: tasks.filter((t) => !hidden.has(calendarKeyForTask(t))), priorities }),
    [tasks, hidden, priorities],
  );
  const total = days.reduce((sum, d) => sum + d.metres, 0);
  const finished = days.reduce((sum, d) => sum + d.tasks.length, 0);
  const where = standing(total);
  const shown = days.slice(-DAYS);
  const most = Math.max(1, ...shown.map((d) => d.metres));
  const best = shown.reduce((a, b) => (b.metres > (a?.metres || 0) ? b : a), null);
  const [chosen, setChosen] = useState("");
  const day = shown.find((d) => d.day === chosen) || shown[shown.length - 1];
  const minutes = useMemo(() => Math.round(Object.values(wallLog()).reduce((sum, m) => sum + (Number(m) || 0), 0)), []);

  // The strip opens at the last day, and the lookout at the mountain being climbed.
  const own = useRef(null);
  useEffect(() => { if (own.current) own.current.scrollLeft = own.current.scrollWidth; }, [shown.length]);
  const all = useMemo(() => MOUNTAINS.map((m, i) => ({ name: m.name, height: m.height, share: i < where.index ? 1 : i > where.index ? 0 : where.up / m.height })), [where.index, where.up]);
  const { index } = where;
  useEffect(() => { if (place) stage?.range({ place, index, all }); }, [stage, place, index, all]);
  const [looking, setLooking] = useState(index);
  const look = (i) => { setLooking(i); stage?.lookOut(i); };

  return (
    <>
      {stage && <Peaks stage={stage} index={index} />}
      <Panel stage={stage} label="Your range" className="is-tall" data-testid="range">
        <h1 className="ds-page-title tabular-nums">{inMetres(total)}</h1>
        <p className="mt-1 text-[15px] text-ink-200">
          {finished
            ? <>{finished.toLocaleString("en-US")} thing{finished === 1 ? "" : "s"} finished on {days.length.toLocaleString("en-US")} day{days.length === 1 ? "" : "s"}{minutes > 0 && <>, {minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`} on the clock on this device</>}.</>
            : "Finish something and the first peak goes up."}
        </p>
        <p className="mt-1 text-[15px] text-ink-200">{inMetres(where.toGo)} to the top of {where.mountain.name}, {where.mountain.where}{where.round > 0 && `. Time ${where.round + 1} around`}.</p>

        <section aria-label="Your days" className="mt-4">
          {day ? (
            <>
              <ol ref={own} className="-mx-1 flex items-end overflow-x-auto px-1 pb-1 pt-3 [scrollbar-width:thin]">
                {shown.map((d, i) => (
                  <li key={d.day} className="-mr-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setChosen(d.day)}
                      aria-pressed={d.day === day.day}
                      aria-label={`${format(fromDateStr(d.day), "MMMM d")}, ${d.name}, ${inMetres(d.metres)}`}
                      className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sun-400"
                    >
                      <DayPeak day={d} height={26 + (d.metres / most) * 100} on={d.day === day.day} still={still} delay={Math.min(0.9, Math.max(0, shown.length - 1 - i) * 0.03)} />
                      <span className={cn("block text-center text-xs tabular-nums", d.day === day.day ? "font-semibold text-sun-300" : "text-ink-300")}>{format(fromDateStr(d.day), i === 0 || d.day.endsWith("-01") || shown[i - 1].day.slice(0, 7) !== d.day.slice(0, 7) ? "MMM d" : "d")}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="mt-2" aria-live="polite">
                <p className="text-[15px] text-ink-300">{format(fromDateStr(day.day), "EEEE, MMMM d")}{best?.day === day.day && shown.length > 2 && <span className="text-sun-300">, your highest</span>}</p>
                <h2 className="text-[1.35rem] font-semibold leading-tight tracking-[-0.025em] text-ink-50">{day.name}, {inMetres(day.metres)}</h2>
                <ul className="mt-1 text-[15px] leading-[1.4rem] text-ink-100">
                  {day.tasks.map((task) => <li key={task.id} className="truncate">{task.title || "Untitled"}</li>)}
                </ul>
              </div>
            </>
          ) : <p className="text-[17px] text-ink-200">Your own range starts here, with a peak for every day you finish something.</p>}
        </section>

        <section aria-label="The mountains so far, and the ones to come" className="mt-5">
          <h2 className="text-sm font-medium text-ink-300">The real ones, in the order you climb them</h2>
          <ol className="mt-1">
            {all.map((m, i) => {
              const says = <><span className={cn("min-w-0 flex-1 truncate", i === index && "font-semibold")}>{m.name}</span><span className="text-sm tabular-nums text-ink-300">{i < index ? "Climbed" : i === index ? `${inMetres(where.up)} of ${inMetres(m.height)}` : inMetres(m.height)}</span></>;
              const row = "-mx-2 flex w-[calc(100%+1rem)] items-baseline gap-3 rounded-lg px-2 py-1.5 text-left text-[15px]";
              return <li key={m.name}>{stage ? <button type="button" aria-pressed={looking === i} onClick={() => look(i)} className={cn(row, "outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sun-400")}>{says}</button> : <span className={row}>{says}</span>}</li>;
            })}
          </ol>
        </section>
      </Panel>
    </>
  );
}
