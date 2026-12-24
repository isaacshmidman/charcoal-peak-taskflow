// @ts-nocheck
/**
 * @file Today's mountain, small: its outline with a step in it for every
 * task, the part already climbed in sunlight, a flag on the top and the
 * climber where they stand. In the navigation it is a way in; at the foot
 * of the climb it is a map to find your way with.
 */
import { useId, useMemo } from "react";
import { chosen, HATS, JACKETS, PACKS, SKINS, useLook } from "@/lib/climb/look";
import { cn } from "@/lib/utils";

/** A hiker the size of a word: hat, pack, poles. `cheer`: arms in the air. */
export function HikerMark({ className, cheer = false, stepping = false }) {
  const choice = useLook();
  const { light: jacket, shade } = chosen(JACKETS, choice.jacket);
  const [pack, hat, skin] = [chosen(PACKS, choice.pack).light, chosen(HATS, choice.hat).light, chosen(SKINS, choice.skin).light];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("overflow-visible", stepping && "hiker-stepping", className)} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g strokeWidth="2.7">
        <path className="leg-far" d="M11.2 14.4 9.2 18l-1.6 4" stroke="#cfc3aa" />
        <path className="leg-near" d="M11.2 14.4 14 17.6l.2 4.4" stroke="#f4ead6" />
      </g>
      <rect x="4.6" y="6.9" width="5.2" height="8.6" rx="2" fill={pack} transform="rotate(8 7 11)" />
      <path d="M11 14 12.4 8.6" stroke={jacket} strokeWidth="5" />
      {cheer
        ? <path d="M11.6 8.6 8 4.4M12.8 8.4 17 3.8" stroke={jacket} strokeWidth="2.3" />
        : <><path d="M12.4 9.2 15 12.4l2.4-.6" stroke={shade} strokeWidth="2.3" /><path d="M17.4 10.4 18.8 22" stroke="currentColor" strokeWidth="1.1" /></>}
      <circle cx="13.4" cy="4.4" r="2.7" fill={skin} />
      <path d="M10.6 4.3a2.9 2.9 0 0 1 5.7-.5z" fill={hat} />
      <path d="M10.5 4.4 16.3 3.6" stroke={jacket} strokeWidth="1.5" />
    </svg>
  );
}

/**
 * The outline in a box `w` by `h`: where each ledge is, and the line.
 * @param {{ metres: number }[]} stops
 */
function outline(stops, w, h, { side, top }) {
  const total = stops.reduce((sum, stop) => sum + stop.metres, 0) || 1;
  const n = Math.max(1, stops.length);
  const left = side;
  const right = w - side * 1.9;
  const foot = h - 3;
  let up = 0;
  const points = [{ x: left, y: foot }, ...stops.map((stop, i) => {
    up += stop.metres;
    return { x: left + ((i + 1) / n) * (right - left), y: foot - (up / total) * (foot - top) };
  })];
  if (!stops.length) points.push({ x: right, y: top + (foot - top) * 0.35 });
  const step = (right - left) / n;
  let line = `M0 ${foot}L${left} ${foot}`;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const flat = Math.min(step * 0.2, 9);
    line += `L${(a.x + flat).toFixed(1)} ${a.y.toFixed(1)}L${(a.x + step * 0.55).toFixed(1)} ${(a.y + (b.y - a.y) * 0.5).toFixed(1)}L${(b.x - flat).toFixed(1)} ${b.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  const down = `L${(last.x + side * 0.5).toFixed(1)} ${(last.y + 3).toFixed(1)}L${w} ${foot}`;
  return { points, line, ground: `${line}${down}L${w} ${h}L0 ${h}z`, last };
}

/**
 * @param {{ route: import("@/lib/climb/metres").Route, width: number, height: number, at?: number, className?: string,
 *   figure?: number, solid?: boolean, stepping?: boolean }} props
 *   `at`: how many ledges up the climber is, with a fraction for between two
 */
export default function Profile({ route, width: w, height: h, at = route.at, className, figure = 13, stepping = false }) {
  const id = useId().replace(/:/g, "");
  const { points, line, ground, last } = useMemo(() => outline(route.stops, w, h, { side: figure * 0.75, top: figure + 3 }), [route.stops, w, h, figure]);
  const i = Math.min(points.length - 1, Math.floor(at));
  const a = points[i];
  const b = points[Math.min(points.length - 1, i + 1)];
  const here = { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) };
  const done = route.stops.length > 0 && route.at === route.stops.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" className={cn("block overflow-visible", className)}>
      <clipPath id={`${id}c`}><rect x="0" y="-20" width={here.x} height={h + 40} className="transition-[width] duration-1000" /></clipPath>
      <path d={ground} fill="var(--profile-ground, var(--hill-3))" />
      <path d={line} fill="none" stroke="var(--profile-line, var(--edge-1))" strokeWidth="1.6" strokeLinejoin="round" opacity=".7" />
      <path d={line} fill="none" stroke="#ffc02e" strokeWidth="2.6" strokeLinejoin="round" clipPath={`url(#${id}c)`} />
      <path d={`M${last.x} ${last.y}V${last.y - figure * 0.85}`} stroke="var(--profile-line, var(--edge-1))" strokeWidth="1.4" />
      <path d={`M${last.x} ${last.y - figure * 0.85}l${figure * 0.5} ${figure * 0.18}l${-figure * 0.5} ${figure * 0.2}z`} fill={done ? "#e2521f" : "var(--profile-line, var(--edge-1))"} />
      <g className="transition-transform duration-1000 ease-in-out" style={{ transform: `translate(${here.x - figure * 0.52}px, ${here.y - figure * 0.93}px)` }}>
        <svg width={figure} height={figure} className="overflow-visible"><HikerMark cheer={done} stepping={stepping} /></svg>
      </g>
    </svg>
  );
}
