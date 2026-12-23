// @ts-check
/**
 * @file Connecting an AI app, as a picture: two cliffs with a rope bridge
 * between them, the app on one side and your tasks on the other.
 */
import { memo } from "react";

const DECK = 250;
const L = 470;
const R = 970;
/** How far the bridge hangs at x. @param {number} x @param {number} sag */
const hang = (x, sag) => sag * 4 * ((x - L) / (R - L)) * (1 - (x - L) / (R - L));
const rail = `M${L} ${DECK - 44}Q${(L + R) / 2} ${DECK + 32} ${R} ${DECK - 44}`;
const deck = `M${L - 4} ${DECK}Q${(L + R) / 2} ${DECK + 76} ${R + 4} ${DECK}`;
const POSTS = Array.from({ length: 15 }, (_, i) => L + (i / 14) * (R - L));

function BridgeDrawing() {
  return (
    <svg viewBox="0 0 1440 460" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
      <path d={`M${L - 130} ${DECK}H${L}L${L + 150} 470H90z`} fill="var(--hill-3)" />
      <path d={`M${L - 130} ${DECK}h52L${L - 190} 470H90z`} fill="var(--edge-3)" />
      <path d={`M${R + 130} ${DECK}H${R}L${R - 150} 470H1350z`} fill="var(--hill-3)" />
      <path d={`M${R + 130} ${DECK}h-46L${R + 214} 470H1350z`} fill="var(--edge-3)" />
      <g fill="none" stroke="var(--hill-5)" strokeLinecap="round">
        <path d={rail} strokeWidth="3" />
        <path d={deck} strokeWidth="8" />
        {POSTS.map((x) => <path key={x} d={`M${x} ${DECK - 44 + hang(x, 38)}V${DECK + hang(x, 38)}`} strokeWidth="3" />)}
      </g>
    </svg>
  );
}
export default memo(BridgeDrawing);
