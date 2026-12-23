// @ts-check
/**
 * @file What somebody drew at the foot of a page while it was still empty:
 * one small ink drawing from the kit, the same one on the same page every
 * time.
 */
import { memo } from "react";
import { cn } from "@/lib/utils";

/** Each in a box 120 by 90, drawn with a pen. @type {Record<string, import("react").ReactNode>} */
const DRAWINGS = {
  tent: (
    <>
      <path d="M10 74q24-1 48-1t52 1" /><path d="M26 73 58 24l31 49" /><path d="M58 24 47 73M58 24l10 49" /><path d="M58 24q-3-5-1-9" /><path d="M57 15q7 1 12 5-6 1-11 4" />
      <path d="M26 73l-10 5M89 73l11 6" /><path d="M95 30q3-9 9-3 6-3 7 4-1 5-8 4-7 1-8-5" /><path d="M99 73q-1-8 2-13 4 5 3 13" />
    </>
  ),
  mug: (
    <>
      <path d="M34 38q0 26 4 36 17 6 34 0 4-12 4-36-21 7-42 0z" /><path d="M34 38q21-7 42 0" /><path d="M76 45q14-2 13 9-1 10-15 11" />
      <path d="M46 28q-4-5 0-10t0-10M57 27q-4-5 0-10t0-9M67 28q-3-4 0-8t1-8" /><path d="M44 55l6-9 5 6 4-5 7 10z" /><path d="M20 79q36 4 72 0" />
    </>
  ),
  compass: (
    <>
      <circle cx="58" cy="50" r="30" /><circle cx="58" cy="50" r="25" /><path d="M58 20q-3-6 0-9 4 3 1 9" /><path d="M66 32 62 54 50 68 54 46z" /><path d="M54 46l8 8" />
      <path d="M58 26v4M58 70v4M34 50h4M78 50h4" /><path d="M40 34l2 2M76 66l-2-2M76 34l-2 2M40 66l2-2" />
    </>
  ),
  rope: (
    <>
      <ellipse cx="56" cy="50" rx="31" ry="21" /><ellipse cx="56" cy="50" rx="25" ry="16" /><ellipse cx="56" cy="50" rx="19" ry="11" /><path d="M28 41q6 5 5 17M34 36q6 5 5 28" />
      <path d="M85 58q12 6 10 16-2 7-9 4" /><path d="M88 22q-9 1-8 12 1 10 9 10 9-1 9-11T88 22zM91 22l5 11" />
    </>
  ),
  axe: (
    <>
      <path d="M30 78 78 22M34 81 82 26" /><path d="M30 78l-4 7 8-4" /><path d="M66 12q15 4 26 21-11-6-15-6M66 12q-9-1-16 3 8 1 16 9" /><path d="M66 24l13 5M46 60l5 4M41 66l5 4" /><path d="M46 62q-12 0-13-9t10-9 9 9-2 11" />
      <path d="M72 80q12-6 26 0" />
    </>
  ),
  pine: (
    <>
      <path d="M12 60q40-6 92-32" /><path d="M26 58l-7-14M34 56l-8-16M42 54l-7-17M50 51l-7-17M58 48l-7-17M66 45l-6-16M74 42l-6-15M82 38l-5-13M90 34l-4-11" />
      <path d="M28 58l4 14M36 56l6 15M44 54l7 15M52 51l8 14M60 48l9 13M68 45l9 12M76 41l10 11M84 37l10 9" /><path d="M34 74q-6 5-3 11 7 1 11-5 1-6-8-6zM33 78l6 4M31 82l5 2" />
    </>
  ),
  paws: (
    <>
      {[[20, 72, -8], [44, 62, 14], [66, 44, -4], [90, 32, 16]].map(([x, y, turn]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path d="M-7 5q0-7 7-7t7 7q-2 5-7 3-5 2-7-3z" /><path d="M-8-3q-3-5 1-6 3 2 1 6zM-3-8q-1-6 3-6 3 3 0 6zM4-8q1-6 4-4 1 4-2 6z" />
        </g>
      ))}
    </>
  ),
  range: (
    <>
      <path d="M6 74 30 40l9 11 21-33 14 22 8-9 30 43" /><path d="M52 30l5 5 4-6 5 6 4-4M24 48l5 3 4-5" /><path d="M60 18V6M60 6q7 0 11 3-5 2-11 3" /><circle cx="96" cy="22" r="8" /><path d="M96 8v-4M108 13l3-3M110 24h4" />
      <path d="M20 74l4-7M30 74l6-10M66 60l7 14M80 60l9 14M52 52l-6 12" /><path d="M8 80q50 3 104 0" />
    </>
  ),
  lantern: (
    <>
      <path d="M44 34h28M46 34q-3 20 0 36h24q3-16 0-36" /><path d="M42 70h32q1 5-1 8H43q-2-3-1-8zM48 34q1-9 10-9t10 9" /><path d="M46 28Q44 8 58 8t12 20" /><path d="M58 64q-8-3-6-11 3-4 5-10 7 7 7 13t-6 8z" />
      <path d="M30 42l-9-4M29 54H19M31 64l-8 5M86 42l9-4M87 54h10M85 64l8 5" />
    </>
  ),
};
const NAMES = Object.keys(DRAWINGS);

/** @param {string} id */
const pick = (id) => {
  let sum = 7;
  for (const letter of String(id)) sum = (sum * 33 + letter.charCodeAt(0)) % 9973;
  return NAMES[sum % NAMES.length];
};

/** @param {{ of: string, name?: string, className?: string }} props  `of`: the page's id */
function Sketch({ of, name = pick(of), className }) {
  return (
    <svg viewBox="0 0 120 90" aria-hidden="true" data-sketch={name} className={cn("pointer-events-none fill-none stroke-current", className)} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {DRAWINGS[name]}
    </svg>
  );
}
export default memo(Sketch);
