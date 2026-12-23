// @ts-nocheck
/**
 * @file Every expedition, side by side, each as high as it is beside the
 * others: the ones under way, the ones that got there with their flags, and
 * room for the next.
 */
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import { Birds, DriftingCloud, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { fromDateStr } from "@/lib/dates";
import { inMetres } from "@/lib/climb/metres";
import { stepsOf, timeLeft, whereabouts } from "@/lib/climb/expedition";
import { SHAPES, path } from "@/lib/climb/mountains";
import ClimbBar from "../ClimbBar";
import MiniMountain from "./MiniMountain";
import "./expedition.css";

/** Where the page of one is. @param {string} name */
export const expeditionPath = (name) => `/Expeditions?to=${encodeURIComponent(name)}`;

/** Tags with enough still to do to be one. */
function couldBe(tags, tasks) {
  const names = new Set([...tags.map((t) => t.name), ...tasks.flatMap((t) => t.tags || [])]);
  const taken = new Set(tags.filter((t) => t.expedition_json).map((t) => t.name));
  return [...names]
    .filter((name) => !taken.has(name))
    .map((name) => ({ name, open: stepsOf(name, tasks).filter((t) => t.status !== "done").length }))
    .filter((t) => t.open >= 3)
    .sort((a, b) => b.open - a.open)
    .slice(0, 4);
}

export default function Expeditions({ all, tags, tasks, onNew }) {
  const still = useReducedMotion();
  const under = all.filter((e) => !e.stored.reached).length;
  const ideas = couldBe(tags, tasks);
  /** As tall as the tallest of them needs. */
  const top = Math.max(150, ...all.map((e) => SHAPES[e.index].h)) + 40;
  const size = { height: `min(52vh, ${Math.round(top * 1.3)}px)` };
  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto overflow-x-hidden" style={{ background: "linear-gradient(var(--sky-top) 9rem, var(--sky-mid) 50%, var(--sky-low) 74%)" }} data-testid="expeditions">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <Stars />
        <Journey size={64} top={16} bottom={44} />
        <DriftingCloud width={150} style={{ left: "52%", top: "17%" }} />
        <DriftingCloud width={110} style={{ left: "82%", top: "30%" }} />
        <Birds style={{ left: "66%", top: "26%" }} />
      </div>
      <header className="on-sky relative z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-[var(--gutter)] pt-4 sm:pt-[calc(var(--header-height)+0.25rem)]">
        <div className="min-w-0">
          <h1 className="ds-page-title -mb-[0.12em] pb-[0.12em]">Expeditions</h1>
          <p className="ds-page-sub">{!all.length ? "A big goal is a mountain that takes weeks" : under ? `${under} under way${all.length > under ? `, ${all.length - under} climbed` : ""}` : `${all.length} climbed`}</p>
        </div>
        <ClimbBar view="expeditions" />
      </header>

      <div className="relative mt-auto">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0"><Ridge behind on={0} seed={9} height={150} width={1300} /></div>
        {/* The ground they stand on, to both edges. */}
        <div aria-hidden="true" className="land dark land-5 absolute inset-x-0 bottom-0 h-[7.1rem]"><Ridge on={5} seed={17} height={12} width={1300} /></div>
        <ul aria-label="Your expeditions" className="relative flex snap-x items-end gap-1 overflow-x-auto overflow-y-hidden px-[calc(50vw-8.75rem)] pt-6 sm:px-[5.5rem] [scrollbar-width:none]">
          {all.map((way, i) => (
            <motion.li key={way.id} className="shrink-0 snap-center" initial={still ? false : { y: 70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.05 + Math.min(i, 6) * 0.08, type: "spring", stiffness: 90, damping: 15 }}>
              <Link to={expeditionPath(way.name)} className="group block w-[17.5rem] rounded-2xl outline-none sm:w-[20rem]" aria-label={`${way.name}. ${way.total ? `${way.at} of ${way.total} steps` : "No steps yet"}`}>
                <MiniMountain way={way} beside={top} style={size} className="mx-auto -mb-1 w-full transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none" />
                <span className="dark relative block h-[7rem] px-3 pt-3.5 text-center">
                  <span className="mx-auto block max-w-full truncate text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50 group-focus-visible:underline">{way.name}</span>
                  <span className="block truncate text-[15px] text-ink-200">{way.stored.reached ? `${inMetres(way.height)}, reached ${format(fromDateStr(way.stored.reached), "MMM d, yyyy")}` : way.total ? `${way.at} of ${way.total}. ${whereabouts(way)}` : "No steps yet"}</span>
                  <span className="block truncate text-[15px] text-ink-300">{timeLeft(way) || " "}</span>
                </span>
              </Link>
            </motion.li>
          ))}
          <li className="shrink-0 snap-center">
            <button type="button" onClick={() => onNew("")} className="group block w-[17.5rem] rounded-2xl text-center outline-none sm:w-[20rem]">
              <svg viewBox={`-123 ${-top} 246 ${top}`} preserveAspectRatio="xMidYMax" aria-hidden="true" style={size} className="mx-auto -mb-1 block w-full overflow-visible">
                <path d={`${path(SHAPES[3].all)}z`} fill="var(--hill-1)" opacity="0.4" />
                <path d={path(SHAPES[3].all)} fill="none" stroke="var(--hill-4)" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
                <g className="transition-transform duration-300 group-hover:-translate-y-1.5 motion-reduce:transition-none">
                  <circle cy={-SHAPES[3].h * 0.42} r="30" fill="#ffc02e" />
                  <path d={`M-12 ${-SHAPES[3].h * 0.42}h24M0 ${-SHAPES[3].h * 0.42 - 12}v24`} stroke="#17130a" strokeWidth="4.5" strokeLinecap="round" />
                </g>
              </svg>
              <span className="dark relative block h-[7rem] px-3 pt-3.5">
                <span className="block text-[1.35rem] font-semibold tracking-[-0.02em] text-ink-50 group-focus-visible:underline">Plan an expedition</span>
                <span className="block text-[15px] text-ink-200">Name it, write the steps, set off</span>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <section aria-label="Ideas" className="land dark land-5 relative px-[var(--gutter)] pb-28 pt-1 sm:pb-8">
        {ideas.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-1 text-[15px] text-ink-200">Or make one of a tag you have:</p>
            {ideas.map((idea) => (
              <Button key={idea.name} type="button" variant="outline" className="h-9 gap-1.5" onClick={() => onNew(idea.name)}><Plus className="h-3.5 w-3.5" aria-hidden="true" />{idea.name} <span className="text-ink-300">{idea.open} to do</span></Button>
            ))}
          </div>
        ) : <p className="text-[15px] text-ink-300">Its steps are ordinary tasks with its name as their tag, so they&apos;re on Today and the calendar too.</p>}
      </section>
    </div>
  );
}
