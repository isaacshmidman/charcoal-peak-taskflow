// @ts-check
/**
 * @file The picture beside Completed: a village, with a window lit for
 * each task finished, until every window is.
 */
import { hillPath, ridge, treesOn } from "@/lib/sky";
import Picture from "./Picture";
import { Village } from "./Scene";

const W = 560;
const H = 900;
/** Streets, the farthest first. @type {Array<{ on: number, line: Array<[number, number]>, homes: number, size: number, from: number, to: number }>} */
const STREETS = [
  { on: 2, line: ridge({ width: W, y: 640, amp: 46, seed: 24 }), homes: 7, size: 1.15, from: 80, to: 420 },
  { on: 3, line: ridge({ width: W, y: 730, amp: 40, seed: 37 }), homes: 8, size: 1.5, from: 110, to: 500 },
  { on: 4, line: ridge({ width: W, y: 822, amp: 30, seed: 13 }), homes: 7, size: 1.95, from: 70, to: 490 },
];
/** Nearest first: the first tasks finished light the windows you can see best. */
const BEFORE = STREETS.map((_, i) => STREETS.slice(i + 1).reduce((sum, street) => sum + street.homes, 0));

/** @param {{ lights: number }} props */
export default function VillagePicture({ lights }) {
  return (
    <Picture>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="village" className="pointer-events-none absolute inset-0 h-full w-full">
        {STREETS.map((street, i) => (
          <g key={street.on}>
            <path d={treesOn(street.line, { count: 9, height: 34 + i * 14, seed: street.on })} fill={`var(--hill-${street.on})`} />
            <Village line={street.line} homes={street.homes} lights={lights - BEFORE[i]} on={street.on} from={street.from} to={street.to} size={street.size} />
            <path d={hillPath(street.line, H)} fill={`var(--edge-${street.on})`} />
            <path d={hillPath(street.line, H, 8, 8)} fill={`var(--hill-${street.on})`} />
          </g>
        ))}
      </svg>
    </Picture>
  );
}
