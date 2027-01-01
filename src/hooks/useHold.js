// @ts-check
/**
 * @file A finger held still on something for half a second. Moving (a scroll,
 * a swipe) or lifting calls it off.
 */
import { useEffect, useRef } from "react";

const HOLD_MS = 500;
const SLACK = 8;

/**
 * @param {(() => void) | null} onHold  null turns it off
 */
export function useHold(onHold) {
  const timer = useRef(/** @type {ReturnType<typeof setTimeout> | null} */ (null));
  const from = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  return {
    /** Once after a hold: the press that ends it is not also a press. */
    swallow() {
      const was = fired.current;
      fired.current = false;
      return was;
    },
    handlers: {
      /** @param {import("react").TouchEvent} e */
      onTouchStart(e) {
        stop();
        fired.current = false;
        if (!onHold || e.touches.length !== 1) return;
        from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        timer.current = setTimeout(() => { fired.current = true; onHold(); }, HOLD_MS);
      },
      /** @param {import("react").TouchEvent} e */
      onTouchMove(e) {
        const { clientX, clientY } = e.touches[0];
        if (Math.hypot(clientX - from.current.x, clientY - from.current.y) > SLACK) stop();
      },
      onTouchEnd: stop,
      onTouchCancel: stop,
      /** A hold would otherwise bring up the phone's own menu. @param {import("react").MouseEvent} e */
      onContextMenu(e) { if (timer.current || fired.current) e.preventDefault(); },
    },
  };
}
