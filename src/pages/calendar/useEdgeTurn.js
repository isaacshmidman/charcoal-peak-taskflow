// @ts-check
/**
 * @file Holding a carried card at the left or right edge of Week or Day turns
 * to the week or day on that side, and again for as long as it stays there,
 * each time after twice as long, so a card left there doesn't run away.
 */
import { useEffect, useRef, useState } from "react";

export const EDGE_HOLD_MS = 500;
/** Each wait after a turn is twice the one before it, up to this. */
const LONGEST_MS = 4000;
/** @param {number} turned  how many turns this hold has made @param {number} first */
export const turnWait = (turned, first) => Math.min(LONGEST_MS, first * 2 ** turned);
const EDGE_PX = 32;

/**
 * Which edge a point is at: -1 the left, 1 the right, 0 neither.
 * @param {number} x @param {number} y
 * @param {{ left: number, right: number, top: number, bottom: number }} box
 */
export function edgeAt(x, y, box) {
  if (y < box.top || y > box.bottom) return 0;
  // A narrow screen has narrow columns, and less to spare for the edges.
  const edge = Math.min(EDGE_PX, (box.right - box.left) * 0.07);
  if (x <= box.left + edge) return -1;
  return x >= box.right - edge ? 1 : 0;
}

/**
 * @param {{ active: boolean, area: () => (Element | null | undefined), onTurn: (step: 1 | -1) => void }} options
 * @returns {-1 | 0 | 1} the edge being held at, to light it
 */
export function useEdgeTurn({ active, area, onTurn }) {
  const [edge, setEdge] = useState(/** @type {-1 | 0 | 1} */ (0));
  const turn = useRef(onTurn);
  turn.current = onTurn;
  const find = useRef(area);
  find.current = area;

  useEffect(() => {
    if (!active) return undefined;
    /** @param {PointerEvent | TouchEvent} e */
    const moved = (e) => {
      const point = "touches" in e ? e.touches[0] : e;
      const box = find.current()?.getBoundingClientRect();
      if (point && box) setEdge(edgeAt(point.clientX, point.clientY, box));
    };
    window.addEventListener("pointermove", moved);
    window.addEventListener("touchmove", moved, { passive: true });
    return () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("touchmove", moved);
      setEdge(0);
    };
  }, [active]);

  useEffect(() => {
    if (!active || !edge) return undefined;
    /** @type {ReturnType<typeof setTimeout>} */
    let timer;
    let turned = 0;
    const go = () => {
      turn.current(edge);
      turned += 1;
      timer = setTimeout(go, turnWait(turned, EDGE_HOLD_MS));
    };
    timer = setTimeout(go, EDGE_HOLD_MS);
    return () => clearTimeout(timer);
  }, [active, edge]);

  return active ? edge : 0;
}
