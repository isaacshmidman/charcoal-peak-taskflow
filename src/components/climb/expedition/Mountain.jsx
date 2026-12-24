// @ts-nocheck
/**
 * @file An expedition's mountain (lib/climb/tall.js): snow at the top, rock
 * under it, trees at the foot, and the way up, walked so far in sunlight.
 * It is one still picture, as tall as the way is long, that the page
 * scrolls; only the clouds drift.
 */
import { memo, useId, useMemo } from "react";
import { treePath } from "@/lib/sky";
import { chance } from "@/lib/climb/terrain";
import { pathOf } from "@/lib/climb/tall";

/** Somebody who lives up here. */
function Goat({ x, y, flip }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <path d="M-22 6 26 2l-6 9-34 3z" fill="var(--rock-dark)" />
      <g className="tall-goat" fill="#fbf6ea">
        <path d="M-11-9q9-6 20-2l3 5-2 8h-2.4l-.8-7H-6.6l-.8 7h-2.4z" />
        <path d="M7-10q1-8 7-9l5 3.4-1 2.6-4.4.6-2 5z" />
        <path d="M13.6-18.6q-3-4-6.4-4.6M15-19q-1.6-4-4.6-5.4" fill="none" stroke="#6d5a41" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Prayer flags from a camp's tent to a pole. */
function Pennants({ x, y, to, lit }) {
  const at = (t) => [x + (to - x) * t, y - 40 + 13 * Math.sin(Math.PI * t) + 6 * t];
  return (
    <g opacity={lit ? 1 : 0.35}>
      <path d={`M${to} ${y + 5}V${y - 36}`} stroke="var(--snow)" strokeWidth="2.6" strokeLinecap="round" />
      <path d={`M${at(0).join(" ")}Q${(x + to) / 2} ${y - 9} ${at(1).join(" ")}`} fill="none" stroke="var(--snow)" strokeWidth="1.2" />
      {["#4f9bd9", "#ffffff", "#e2521f", "#6cc28a", "#ffc02e"].map((colour, i) => { const [px, py] = at((i + 0.8) / 5.6); return <path key={colour} d={`M${px - 4} ${py}h8l-.6 9h-6.8z`} fill={colour} />; })}
    </g>
  );
}

/** The tent of a camp, lit once it has been reached. */
function Tent({ x, y, lit, size = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {lit && <circle cy="-16" r="58" className="tall-lamp" fill="#ffd98a" />}
      <path d="M-40 4-7-40 19 4z" fill={lit ? "#c9461b" : "var(--rock-dark)"} />
      <path d="M-7-40 19 4H42z" fill={lit ? "#e2521f" : "var(--rock-light)"} />
      <path d="M-5-27-15 4H6z" fill={lit ? "#ffd98a" : "var(--rock-dark)"} opacity={lit ? 1 : 0.7} />
      {!lit && <path d="M-40 4-7-40 42 4" fill="none" stroke="var(--rock-line)" strokeWidth="1.6" strokeDasharray="4 5" />}
    </g>
  );
}

function MountainDrawing({ tall, at, reached }) {
  const id = useId().replace(/:/g, "");
  const { width, height, top, middle, line, stops, tents, trees } = tall;
  const woods = useMemo(() => [0, 1, 2].map((i) => trees.filter((_, n) => n % 3 === i).map((t) => treePath(t.x, t.y, t.h)).join("")), [trees]);
  const way = useMemo(() => ({ all: pathOf(line), done: at > 0 ? pathOf(tall.upTo(at)) : "" }), [tall, line, at]);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="tall-mountain pointer-events-none absolute left-0 top-0 block">
      <defs>
        <clipPath id={`rock-${id}`}><path d={tall.outline} /></clipPath>
        <linearGradient id={`body-${id}`} x1="0" x2="0" y1={top} y2={height} gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--rock-high)" }} />
          <stop offset="0.45" style={{ stopColor: "var(--rock-light)" }} />
          <stop offset="0.72" style={{ stopColor: "var(--hill-3)" }} />
          <stop offset="1" style={{ stopColor: "var(--hill-4)" }} />
        </linearGradient>
      </defs>
      <path d={tall.outline} fill="var(--rock-rim)" />
      <g clipPath={`url(#rock-${id})`}>
        <path d={tall.outline} fill={`url(#body-${id})`} transform="translate(0 4)" />
        <path d={tall.shade} fill="var(--hill-5)" opacity="0.2" />
        <path d={tall.snow} fill="var(--snow)" />
        <path d={tall.shade} fill="var(--snow-shade)" clipPath={`url(#cold-${id})`} />
        <path d={tall.crags.map((c) => c.lit).join("")} fill="var(--rock-rim)" opacity="0.28" />
        <path d={tall.crags.map((c) => c.dim).join("")} fill="var(--rock-dark)" opacity="0.3" />
        <path d={tall.marks.filter((m) => m.kind === "rock").map((m) => m.d).join("")} fill="var(--rock-dark)" opacity="0.4" />
        <path d={tall.marks.filter((m) => m.kind === "snow").map((m) => m.d).join("")} fill="var(--snow)" opacity="0.8" />
        {woods.map((d, i) => <path key={i} d={d} fill={["var(--hill-4)", "var(--tree-4, var(--hill-5))", "var(--hill-5)"][i]} opacity={[0.95, 0.9, 0.75][i]} />)}
      </g>
      <clipPath id={`cold-${id}`}><path d={tall.snow} /></clipPath>

      {/* The way: dots still to climb, and what has been climbed. */}
      <path d={way.all} fill="none" stroke="var(--way-under)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0.35" />
      <path d={way.all} fill="none" stroke="var(--way)" strokeWidth="4" strokeLinecap="round" strokeDasharray="0.1 10" />
      {way.done && <path d={way.done} fill="none" stroke="#ffc02e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}

      <Tent x={tall.base.x - 74} y={tall.base.y + 4} lit size={1.25} />
      {!tall.slim && tents.map((camp, i) => <Pennants key={`flags ${camp.after}`} x={camp.x - camp.side * 78 - 7} to={camp.x - camp.side * 78 - (camp.side > 0 ? 108 : -108)} y={camp.y + 6} lit={i < reached} />)}
      {tents.map((camp, i) => <Tent key={camp.after} x={camp.x + (tall.slim ? -30 : -camp.side * 78)} y={camp.y + 6} lit={i < reached} size={tall.slim ? 0.8 : 1} />)}
      {stops.slice(0, -1).map((stop, i) => (
        <circle key={i} cx={stop.x} cy={stop.y} r="6" fill={stop.t <= at + 0.0001 ? "#ffc02e" : "var(--snow)"} stroke="var(--hill-5)" strokeWidth="2.4" />
      ))}

      {tall.goats.map((goat) => <Goat key={goat.y} {...goat} />)}
      {/* An eagle, over the last of the trees. */}
      <g transform={`translate(${width * 0.78} ${tall.treesFrom - 90})`}>
        <g className="tall-eagle"><path d="M-27-5q14-9 25 2l2 2 2-2q11-11 25-2-12-1-19 7l-5 1-3 6-3-6-5-1q-7-8-19-7z" fill="var(--hill-5)" /></g>
      </g>

      {/* The top. */}
      <g transform={`translate(${middle} ${top})`}>
        <path d="M0 4V-74" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M0 4V-74" stroke="var(--hill-5)" strokeWidth="1" strokeLinecap="round" opacity="0.4" transform="translate(2 0)" />
        <path className="tall-flag" d="M1-74q14-8 27 0t27 0v28q-14 7-27 0T1-46z" fill={at >= 0.9999 ? "#e2521f" : "var(--way)"} />
      </g>
    </svg>
  );
}
export const Mountain = memo(MountainDrawing);

/** Banks of cloud to climb up through, drifting. */
function CloudsDrawing({ tall }) {
  const id = useId().replace(/:/g, "");
  const banks = useMemo(() => {
    const out = [];
    for (let y = tall.top + 330, i = 0; y < tall.treesFrom; y += 620 + chance(i, 5) * 260, i += 1) out.push({ y, i, flip: i % 2 });
    return out;
  }, [tall]);
  const wide = Math.max(620, tall.width * 0.62);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {banks.map(({ y, i, flip }) => (
        <div key={i} className="tall-cloud absolute" style={{ top: y, [flip ? "right" : "left"]: -wide * 0.36, width: wide, "--drift": `${flip ? -46 : 46}px`, animationDuration: `${26 + (i % 3) * 7}s` }}>
          <svg viewBox="0 0 620 190" className="block w-full overflow-visible" style={flip ? { transform: "scaleX(-1)" } : undefined}>
            <defs><linearGradient id={`${id}-${i}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0.35" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient><mask id={`${id}-m${i}`}><rect x="-20" y="0" width="660" height="190" fill={`url(#${id}-${i})`} /></mask></defs>
            <g fill="var(--cloud)" mask={`url(#${id}-m${i})`}>
              <path opacity="0.5" d="M20 128q-6-44 44-46 22-46 82-32 40-40 96-10 34-24 78 4 48-10 62 28 60-6 78 26 60-8 90 30H20z" />
              <path opacity="0.82" d="M0 164q0-40 48-40 26-40 84-22 44-34 92 2 40-18 74 10 50-10 64 24 60-6 74 26H0z" />
            </g>
          </svg>
        </div>
      ))}
    </div>
  );
}
export const Clouds = memo(CloudsDrawing);
