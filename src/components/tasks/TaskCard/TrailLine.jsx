// @ts-check
/**
 * @file The path the open tasks are on, on a phone and a tablet: each row
 * draws its own stretch, through its tick box, and the rows' stretches
 * meet. On a wide screen the path is on the mountain beside the list.
 */

/** How far each row's tick box is from the left of its lane, over and over. */
const SWAY = [4, 9, 13, 15, 13, 9, 4, 1, 0, 1];
/** Half a tick box: the path goes through its middle. */
const HALF = 12;
/** Where the row's own line of text has its middle. */
const MIDDLE = 26;

/** @param {number} i */
export const swayAt = (i) => SWAY[((i % SWAY.length) + SWAY.length) % SWAY.length];

/** @param {{ index: number }} props */
export default function TrailLine({ index }) {
  const x = 4 + HALF + swayAt(index);
  const from = (x + 4 + HALF + swayAt(index - 1)) / 2;
  const to = (x + 4 + HALF + swayAt(index + 1)) / 2;
  // In the dark the rock's edge is as dark as the page, so there the path is pale.
  const line = { fill: "none", className: "stroke-[var(--edge-2)] dark:stroke-ink-100/40", strokeWidth: 3.5, vectorEffect: /** @type {"non-scaling-stroke"} */ ("non-scaling-stroke") };
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-12 lg:hidden">
      <svg viewBox={`0 0 48 ${MIDDLE}`} className="absolute inset-x-0 top-0 w-12" style={{ height: MIDDLE }}>
        {index > 0 && <path d={`M${from} -1C${from + (x - from) * 0.4} ${MIDDLE * 0.4} ${x} ${MIDDLE * 0.6} ${x} ${MIDDLE}`} {...line} />}
      </svg>
      {/* The rest of the row, however tall its subtasks make it. */}
      <svg viewBox="0 0 48 100" preserveAspectRatio="none" className="absolute bottom-0 w-12" style={{ top: MIDDLE, height: `calc(100% - ${MIDDLE}px)` }}>
        <path d={`M${x} 0C${x} 40 ${to - (to - x) * 0.4} 60 ${to} 101`} {...line} />
      </svg>
    </span>
  );
}
