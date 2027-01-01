// @ts-check
/**
 * @file A sideways swipe of a finger over the empty calendar turns to the
 * next or previous day, week or month. It never gets in the way of the two
 * other things a finger does there: a press that starts on something that
 * can be dragged or stretched is left to it, and a movement that is more
 * down than across is a scroll.
 */
import { useRef } from "react";

const FAR_ENOUGH = 60;
const QUICK_ENOUGH_MS = 700;
/** Things with a sideways or dragging movement of their own. */
const TAKEN = '[aria-roledescription="draggable"]:not([aria-disabled="true"]), [data-no-create], [role="separator"], input, textarea';

/**
 * Which way a finger's path turns the calendar: 1 on, -1 back, 0 neither.
 * @param {number} dx
 * @param {number} dy
 * @param {number} ms
 */
export function swipeStep(dx, dy, ms) {
  if (ms > QUICK_ENOUGH_MS || Math.abs(dx) < FAR_ENOUGH || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** @param {(step: 1 | -1, distance: number) => void} onSwipe  `distance`: how far the finger went, in pixels */
export function useSwipe(onSwipe) {
  /** @type {import("react").MutableRefObject<{ x: number, y: number, at: number } | null>} */
  const start = useRef(null);
  return {
    /** @param {import("react").TouchEvent} e */
    onTouchStart(e) {
      const taken = e.target instanceof Element && e.target.closest(TAKEN);
      const touch = e.touches[0];
      start.current = e.touches.length === 1 && !taken ? { x: touch.clientX, y: touch.clientY, at: e.timeStamp } : null;
    },
    /** @param {import("react").TouchEvent} e */
    onTouchEnd(e) {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const touch = e.changedTouches[0];
      const step = swipeStep(touch.clientX - from.x, touch.clientY - from.y, e.timeStamp - from.at);
      if (step) onSwipe(step, Math.abs(touch.clientX - from.x));
    },
    onTouchCancel() {
      start.current = null;
    },
  };
}
