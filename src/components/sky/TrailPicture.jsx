// @ts-nocheck
/**
 * @file The picture beside the list of tasks: a path up a mountain. Each
 * open task is a stop on it, in the list's own order from the bottom up,
 * the late ones in red; the last few finished are the lit stops behind
 * you, with the climber just past them; the flag at the top is an empty
 * list. Pressing a stop opens its
 * task (the list beside it says the same things in words, so to a screen
 * reader this is only a picture).
 */
import { useMemo } from "react";
import OnTheWay from "@/components/company/OnTheWay";
import Picture from "./Picture";
import { Peak } from "./Scene";
import { SkyBand } from "./Scenery";
import { hillPath, ridge, treesOn } from "@/lib/sky";

const W = 560;
const H = 900;
const PEAK = [292, 205];
/** The most stops drawn before the path is too crowded to read. */
const MOST = 18;

/** The path, as a function of how far along it: 0 at the foot, 1 at the top. */
const at = (t) => {
  const y = 858 - t * (858 - PEAK[1]);
  const sway = Math.sin(t * Math.PI * 5.5 + 0.5) * (1 - t) ** 0.8 * 158;
  return [PEAK[0] - 8 * (1 - t) + sway, y];
};
const TRAIL = `M${Array.from({ length: 121 }, (_, i) => at(i / 120).map((v) => v.toFixed(1)).join(" ")).join("L")}`;

const GROUND = ridge({ width: W, y: 838, amp: 40, seed: 13 });
const ground = hillPath(GROUND, H);
const groundRim = hillPath(GROUND, H, 0, -8);
const trees = treesOn(GROUND, { count: 16, height: 54, seed: 13 });
const [px, py] = PEAK;

export default function TrailPicture({ tasks, done = 0, isLate, onOpen }) {
  const stops = useMemo(() => {
    const shown = tasks.slice(0, MOST);
    const behind = Math.min(3, done);
    // Room at the foot for what's behind you, then the rest of the way up.
    const from = 0.035 + behind * 0.045;
    const step = Math.min(0.075, (0.95 - from) / Math.max(1, shown.length));
    return {
      // Between what's behind and the first one ahead.
      here: Math.max(0.012, from - 0.014),
      behind: Array.from({ length: behind }, (_, i) => at(0.02 + i * 0.045)),
      ahead: shown.map((task, i) => ({ task, at: at(from + (i + 0.5) * step) })),
    };
  }, [tasks, done]);

  return (
    <Picture>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="trail" className="absolute inset-0 h-full w-full">
        {/* The mountain: a lit face and a shaded one. */}
        <path d={`M${px} ${py}L${px - 130} ${py + 250}L${px - 168} ${py + 268}L${px - 420} ${H}H${px + 420}L${px + 158} ${py + 240}L${px + 120} ${py + 224}Z`} fill="var(--edge-2)" />
        <path d={`M${px} ${py}L${px + 120} ${py + 224}L${px + 158} ${py + 240}L${px + 420} ${H}H${px - 40}L${px + 34} ${py + 380}L${px - 26} ${py + 210}Z`} fill="var(--hill-2)" />
        <path d={`M${px} ${py + 4}V${py - 44}`} stroke="var(--ink-900)" strokeWidth="4" strokeLinecap="round" />
        <path d={`M${px} ${py - 44}l34 11-34 13z`} fill="#e2521f" stroke="var(--ink-900)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={trees} fill="var(--tree-4)" />
        <path d={groundRim} fill="var(--rim-4)" />
        <path d={ground} fill="var(--hill-4)" />
        {/* The sky's low colour by day. In the dark that is as dark as the rock, so there it is drawn pale. */}
        <path d={TRAIL} fill="none" strokeWidth="4.5" strokeLinecap="round" opacity=".85" className="stroke-[var(--sky-low)] dark:stroke-ink-100" data-testid="trail-path" />
        {stops.behind.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="9" fill="#ffc84a" stroke="var(--hill-5)" strokeWidth="3.5" />
        ))}
        {stops.ahead.map(({ task, at: [x, y] }) => (
          <g key={task.id} className="group cursor-pointer" onClick={() => onOpen(task)}>
            <title>{task.title}</title>
            <circle cx={x} cy={y} r="17" fill="transparent" />
            <circle
              cx={x}
              cy={y}
              r="8.5"
              fill={isLate(task) ? "#e2521f" : "#fff"}
              stroke="var(--hill-5)"
              strokeWidth="3.5"
              className="origin-center transition-transform duration-150 [transform-box:fill-box] group-hover:scale-125 motion-reduce:transition-none"
            />
          </g>
        ))}
      </svg>
      <OnTheWay at={at} width={W} height={H} place={stops.here} done={done} />
    </Picture>
  );
}

/** The same mountain at the top of the list on a phone or a tablet, where the path is the list's own (TrailLine). */
export function TrailBand() {
  return (
    <SkyBand doing="stroll">
      <svg viewBox="0 0 700 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
        <Peak x={350} base={104} width={128} height={86} snow />
        <path d="M350 20V4" stroke="var(--ink-900)" strokeWidth="2" strokeLinecap="round" />
        <path d="M350 4l13 4.5-13 4.5z" fill="#e2521f" stroke="var(--ink-900)" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
    </SkyBand>
  );
}
