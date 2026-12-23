// @ts-nocheck
/**
 * @file An expedition as a small picture: the real mountain it is as high
 * as (lib/climb/mountains.js), the way up it so far, a tent for every camp
 * and a flag once it has been reached.
 */
import { memo } from "react";
import { partway, path, shadeOn, SHAPES, snowOn } from "@/lib/climb/mountains";
import { cn } from "@/lib/utils";
import { HikerMark } from "../Profile";

/**
 * @param {{ way: { index: number, total: number, at: number, camps: number[], camp: number, atTop: boolean, stored?: { reached: string } }, beside?: number, className?: string, style?: import("react").CSSProperties }} props
 *   `beside`: how tall the picture is, to be as high as it is next to others; left out, it fills its box
 */
function MiniMountainDrawing({ way, beside = 0, className, style }) {
  const shape = SHAPES[way.index];
  const [w, h] = beside ? [246, beside] : [shape.half * 2 + 40, shape.h + 52];
  const share = way.total ? way.at / way.total : 0;
  const climb = partway(shape.left, share);
  const size = beside ? 1 : Math.max(0.7, shape.h / 210);
  return (
    <svg viewBox={`${-w / 2} ${beside ? -h : -h + 8} ${w} ${h}`} preserveAspectRatio="xMidYMax" aria-hidden="true" style={style} className={cn("block overflow-visible", className)}>
      <path d={`${path(shape.all)}z`} fill="var(--edge-2)" />
      <path d={`${path(shape.all)}z`} fill="var(--hill-2)" transform="translate(0 3.5)" />
      <path d={shadeOn(shape)} fill="var(--hill-5)" opacity="0.2" />
      {shape.line > 0 && <path d={snowOn(shape)} fill="var(--snow)" />}
      <path d={path(shape.left)} fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth={2.6 * size} strokeLinecap="round" strokeDasharray={`0.1 ${7 * size}`} />
      {share > 0 && <path d={path([...climb.before, climb.at])} fill="none" stroke="#ffc02e" strokeWidth={4 * size} strokeLinejoin="round" strokeLinecap="round" />}
      {way.camps.map((after, i) => {
        const [x, y] = partway(shape.left, after / way.total).at;
        const s = 0.34 * size;
        return (
          <g key={after} transform={`translate(${x + 13 * size} ${y + 3 * size}) scale(${s})`}>
            <path d="M-40 4-7-40 42 4z" fill={i < way.camp ? "#e2521f" : "var(--hill-0)"} stroke={i < way.camp ? "#7e2a10" : "var(--hill-4)"} strokeWidth="4" strokeLinejoin="round" />
            <path d="M-5-27-15 4H6z" fill={i < way.camp ? "#ffd98a" : "var(--hill-4)"} />
          </g>
        );
      })}
      <path d={`M0 ${-shape.h}v${-26 * size}`} stroke="var(--flag-pole, #fff)" strokeWidth={2.6 * size} strokeLinecap="round" />
      {way.atTop && <path d={`M0 ${-shape.h - 26 * size}l${19 * size} ${6.5 * size}-${19 * size} ${6.8 * size}z`} fill="#e2521f" />}
      {!way.atTop && way.total > 0 && (
        <svg x={climb.at[0] - 15 * size} y={climb.at[1] - 31 * size} width={32 * size} height={32 * size} className="overflow-visible text-ink-900 dark:text-ink-50"><HikerMark stepping /></svg>
      )}
    </svg>
  );
}
export default memo(MiniMountainDrawing);
