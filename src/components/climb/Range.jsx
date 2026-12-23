// @ts-nocheck
/**
 * @file Your range: everything ever finished, in metres. Along the top,
 * the real mountains those metres have taken you up, one after another,
 * each as tall as it is beside the others. Along the foot, a range of your
 * own: a peak for every day, as high as that day was.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { format } from "date-fns/format";
import { useMedia } from "@/hooks/useMedia";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { fromDateStr } from "@/lib/dates";
import { climbedDays, inMetres, MOUNTAINS, seedOf, standing } from "@/lib/climb/metres";
import { wallLog } from "@/lib/climb/pitch";
import { wander } from "@/lib/climb/terrain";
import { rng } from "@/lib/sky";
import { Birds, DriftingCloud, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { cn } from "@/lib/utils";
import ClimbBar from "./ClimbBar";
import { HikerMark } from "./Profile";

/** How many of a person's days are drawn; the metres count all of them. */
const DAYS = 180;
/** A picture as tall as this, the tallest mountain nearly as tall. */
const TALL = 330;
const GAP = 250;
/** Taller is taller, but the first ones are still mountains. */
const tall = (height) => (height / 8849) ** 0.74 * (TALL - 34);

/** A mountain's outline, its left side as points to climb. */
function mountain(index) {
  const h = tall(MOUNTAINS[index].height);
  const r = rng(index * 97 + 11);
  const half = 90 + h * 0.62;
  const left = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5;
    return [-half * (1 - t) + (i && i < 5 ? (r() - 0.5) * 15 : 0), -h * t ** 1.18 + (i && i < 5 ? (r() - 0.5) * h * 0.06 : 0)];
  });
  const right = Array.from({ length: 5 }, (_, i) => {
    const t = (i + 1) / 5;
    return [half * t + (i < 4 ? (r() - 0.5) * 15 : 0), -h * (1 - t) ** 1.12 + (i < 4 ? (r() - 0.5) * h * 0.06 : 0)];
  });
  // Snow, from a third of the way down on the tall ones.
  const line = MOUNTAINS[index].height < 2500 ? 0 : 0.2 + (MOUNTAINS[index].height / 8849) * 0.24;
  return { h, half, left, all: [...left, ...right], line };
}
const SHAPES = MOUNTAINS.map((_, i) => mountain(i));
const path = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** The point a part of the way up a mountain's left side. */
function partway(points, t) {
  const top = -points[points.length - 1][1];
  const want = -top * t;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    if (b[1] <= want) {
      const f = (want - a[1]) / (b[1] - a[1] || 1);
      return { at: [a[0] + (b[0] - a[0]) * f, want], before: points.slice(0, i) };
    }
  }
  return { at: points[points.length - 1], before: points };
}

/** The real ones, in the order they are climbed. */
function BigOnes({ where, scale }) {
  const still = useReducedMotion();
  const width = MOUNTAINS.length * GAP + 260;
  const [hike, setHike] = useState(still ? 1 : 0);
  const climb = partway(SHAPES[where.index].left, Math.max(0.05, where.up / where.mountain.height));
  const shore = useMemo(() => {
    const top = TALL + 6;
    let d = `M0 ${top}`;
    for (let x = 0; x <= width; x += 40) d += `L${x} ${(top + wander(x / 170, 12) * 6).toFixed(1)}`;
    return `${d}V${TALL + 90}H0z`;
  }, [width]);
  useEffect(() => { const t = setTimeout(() => setHike(1), 350); return () => clearTimeout(t); }, []);
  return (
    <svg viewBox={`0 0 ${width} ${TALL + 78}`} width={width * scale} height={(TALL + 78) * scale} className="block max-w-none" role="img" aria-label={`${MOUNTAINS.slice(0, where.index).map((m) => m.name).join(", ") || "None yet"} climbed. Now ${inMetres(where.up)} up ${where.mountain.name}.`}>
      {/* The tallest at the back. */}
      {SHAPES.map((shape, i) => ({ shape, i })).sort((a, b) => b.shape.h - a.shape.h).map(({ shape, i }) => {
        const done = i < where.index;
        const now = i === where.index;
        const x = 190 + i * GAP;
        const ground = done || now ? "var(--hill-2)" : "var(--hill-0)";
        const rim = done || now ? "var(--edge-2)" : "var(--edge-0)";
        return (
          <motion.g key={MOUNTAINS[i].name} transform={`translate(${x} ${TALL + 8})`}>
            <motion.g initial={still ? false : { y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: Math.min(i, 6) * 0.07, type: "spring", stiffness: 90, damping: 16 }}>
              <path d={`${path(shape.all)}z`} fill={rim} />
              <path d={`${path(shape.all)}z`} fill={ground} transform="translate(0 3.5)" />
              {/* The side away from the light. */}
              <path d={`M0 ${-shape.h}${shape.all.slice(6).map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join("")}L${shape.half * 0.12} 0L${shape.h * 0.05} ${-shape.h * 0.4}z`} fill="var(--hill-5)" opacity={done || now ? 0.2 : 0.07} />
              {shape.line > 0 && (() => {
                const y = -shape.h * (1 - shape.line);
                const l = partway(shape.left, 1 - shape.line).at[0];
                const r0 = partway([...shape.all.slice(5)].reverse(), 1 - shape.line).at[0];
                const w = r0 - l;
                return <path d={`M0 ${-shape.h}L${l} ${y}L${l + w * 0.17} ${y - 7}L${l + w * 0.3} ${y + 13}L${l + w * 0.45} ${y - 3}L${l + w * 0.6} ${y + 17}L${l + w * 0.77} ${y - 6}L${r0} ${y}z`} fill="var(--snow)" opacity={done || now ? 0.95 : 0.6} />;
              })()}
              {done && <path d={path(shape.left)} fill="none" stroke="#ffc02e" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
              <path d={`M0 ${-shape.h}v-26`} stroke={done ? "#fff" : rim} strokeWidth="2.4" strokeLinecap="round" />
              {done && <path d={`M0 ${-shape.h - 26}l17 6-17 6.4z`} fill="#e2521f" />}
            </motion.g>
          </motion.g>
        );
      })}
      {/* The way up the one being climbed, over whatever stands before it. */}
      <g transform={`translate(${190 + where.index * GAP} ${TALL + 8})`}>
        <motion.path d={path([...climb.before, climb.at])} fill="none" stroke="#ffc02e" strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" initial={still ? false : { pathLength: 0 }} animate={{ pathLength: hike }} transition={{ duration: 1.6, ease: "easeInOut" }} />
        <motion.g initial={still ? false : { opacity: 0 }} animate={{ opacity: hike }} transition={{ delay: still ? 0 : 1.1 }}>
          <svg x={climb.at[0] - 18} y={climb.at[1] - 37} width="38" height="38" className="overflow-visible text-ink-900 dark:text-ink-50"><HikerMark stepping /></svg>
        </motion.g>
      </g>
      {/* The hill they all stand behind, and their names on it. */}
      <path d={shore} fill="var(--edge-4)" />
      <path d={shore} fill="var(--hill-4)" transform="translate(0 4)" />
      {MOUNTAINS.map((m, i) => (
        <g key={m.name} transform={`translate(${190 + i * GAP} ${TALL + 8})`} textAnchor="middle" fill="#fff">
          <text y="32" className={cn("text-[17px] max-sm:text-[21px]", i === where.index ? "font-semibold" : "font-medium")} opacity={i <= where.index ? 1 : 0.75}>{m.name}</text>
          <text y="52" className="text-[14px] tabular-nums max-sm:text-[18px]" opacity="0.72">{inMetres(m.height)}</text>
        </g>
      ))}
    </svg>
  );
}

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

export default function Range({ tasks, priorities, hidden }) {
  const still = useReducedMotion();
  const scale = useMedia("(max-width: 639px)") ? 0.68 : 1;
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

  // Open where you are: at the mountain being climbed, and at the last day.
  const big = useRef(null);
  const own = useRef(null);
  useEffect(() => {
    if (big.current) big.current.scrollLeft = (190 + where.index * GAP) * scale - big.current.clientWidth * 0.42;
    if (own.current) own.current.scrollLeft = own.current.scrollWidth;
  }, [where.index, shown.length, scale]);

  return (
    <div className="absolute inset-0" style={{ background: "linear-gradient(var(--sky-top) 9rem, var(--sky-mid) 50%, var(--sky-low) 74%)" }} data-testid="range">
      <Stars />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <Journey size={64} top={16} bottom={44} />
        <DriftingCloud width={150} style={{ left: "46%", top: "18%" }} />
        <DriftingCloud width={110} style={{ left: "80%", top: "30%" }} />
        <Birds style={{ left: "62%", top: "24%" }} />
      </div>
      {/* In a short window this scrolls, under the navigation and never behind it. */}
      <div className="absolute inset-x-0 bottom-0 top-[var(--header-height)] flex flex-col overflow-y-auto overflow-x-hidden">
        <header className="on-sky relative z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-[var(--gutter)] pt-4 sm:pt-1">
          <div className="min-w-0">
            <h1 className="ds-page-title -mb-[0.12em] pb-[0.12em] tabular-nums">{inMetres(total)}</h1>
            <p className="ds-page-sub">
              {finished
                ? <>{finished.toLocaleString("en-US")} thing{finished === 1 ? "" : "s"} finished on {days.length.toLocaleString("en-US")} day{days.length === 1 ? "" : "s"}{minutes > 0 && <>, {minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`} on the wall on this device</>}</>
                : "Finish something and the first peak goes up."}
            </p>
            <p className="mt-1 max-w-xl text-[15px] text-ink-800 dark:text-ink-200">
              {inMetres(where.toGo)} to the top of {where.mountain.name}, {where.mountain.where}{where.round > 0 && `. Time ${where.round + 1} around`}.
            </p>
          </div>
          <ClimbBar view="range" />
        </header>

        <div className="relative mt-auto">
          <div ref={big} className="on-sky relative overflow-x-auto overflow-y-hidden pt-4 [scrollbar-width:none]" tabIndex={0} role="group" aria-label="The mountains so far, and the ones to come"><BigOnes where={where} scale={scale} /></div>
        </div>

        <section aria-label="Your days" className="land dark land-5 relative px-[var(--gutter)] pb-24 pt-3 sm:pb-6">
          <Ridge on={5} seed={17} height={22} />
          {day ? (
            <div className="relative flex flex-col gap-x-10 gap-y-3 lg:flex-row lg:items-end">
              <div className="min-w-0 shrink-0 lg:w-[21rem] lg:pb-2" aria-live="polite">
                <p className="text-[15px] text-ink-300">{format(fromDateStr(day.day), "EEEE, MMMM d")}{best?.day === day.day && shown.length > 2 && <span className="text-sun-300">, your highest</span>}</p>
                <h2 className="text-[1.6rem] font-semibold leading-tight tracking-[-0.025em] text-ink-50">{day.name}, {inMetres(day.metres)}</h2>
                <ul className="mt-1.5 max-h-[5.6rem] overflow-y-auto text-[15px] leading-[1.4rem] text-ink-100 [scrollbar-width:thin]">
                  {day.tasks.map((task) => <li key={task.id} className="truncate">{task.title || "Untitled"}</li>)}
                </ul>
              </div>
              <ol ref={own} className="flex min-w-0 items-end overflow-x-auto lg:flex-1 pb-1 pt-3 [scrollbar-width:thin]">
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
            </div>
          ) : (
            <p className="py-6 text-[17px] text-ink-200">Your own range starts here, with a peak for every day you finish something.</p>
          )}
        </section>
      </div>
    </div>
  );
}
