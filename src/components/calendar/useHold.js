// @ts-check
/**
 * @file A finger held still on something for a moment. Letting go afterwards
 * is not also a press, and a finger that moves is dragging or scrolling.
 */
import { useEffect, useRef } from "react";

export const HOLD_MS = 400;
/** The same travel that starts a drag. */
const STILL_PX = 5;

/** @param {(() => void) | null} onHold  null: nothing happens on a hold */
export function useHold(onHold) {
  /** @type {import("react").MutableRefObject<{ x: number, y: number, timer: ReturnType<typeof setTimeout> } | null>} */
  const press = useRef(null);
  const held = useRef(false);
  const stop = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => stop, []);

  if (!onHold) return {};
  return {
    /** @param {import("react").PointerEvent} e */
    onPointerDownCapture(e) {
      stop();
      held.current = false;
      if (e.pointerType !== "touch") return;
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: setTimeout(() => {
          held.current = true;
          onHold();
        }, HOLD_MS),
      };
    },
    /** @param {import("react").PointerEvent} e */
    onPointerMoveCapture(e) {
      const from = press.current;
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > STILL_PX) stop();
    },
    onPointerUpCapture: stop,
    onPointerCancelCapture: stop,
    /** @param {import("react").MouseEvent} e */
    onClickCapture(e) {
      if (!held.current) return;
      held.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
    /** A long press would otherwise open the browser's menu. @param {import("react").MouseEvent} e */
    onContextMenu(e) {
      if (held.current || press.current) e.preventDefault();
    },
  };
}
