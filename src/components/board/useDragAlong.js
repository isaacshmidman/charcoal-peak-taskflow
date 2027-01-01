// @ts-check
/**
 * @file A mouse takes hold of empty land and pulls it sideways, for the
 * mouse whose wheel only goes up and down. A finger already does this by
 * itself, and what stands on the land keeps its own press and drag.
 */
import { useRef, useState } from "react";

/** What a press is for, and so not land. */
const THINGS = "[data-row-id], button, a, input, textarea, select, label, h3, [role='button']";
/** A press that moves less than this is still a press. */
const SLACK = 4;

/**
 * @returns {{ dragging: boolean, handlers: Record<string, (e: import("react").PointerEvent<HTMLElement>) => void> }}
 */
export function useDragAlong() {
  const from = useRef(/** @type {{ x: number, left: number } | null} */ (null));
  const [dragging, setDragging] = useState(false);
  const end = () => { from.current = null; setDragging(false); };
  return {
    dragging,
    handlers: {
      onPointerDown(e) {
        const land = e.currentTarget;
        const on = /** @type {Element} */ (e.target);
        from.current = null;
        if (e.pointerType !== "mouse" || e.button !== 0 || land.scrollWidth <= land.clientWidth) return;
        // A pop-up's presses pass through here without being inside.
        if (!land.contains(on) || on.closest(THINGS)) return;
        // Its own scrollbar, along the foot, is not land either.
        if (e.clientY > land.getBoundingClientRect().top + land.clientTop + land.clientHeight) return;
        from.current = { x: e.clientX, left: land.scrollLeft };
      },
      onPointerMove(e) {
        const start = from.current;
        if (!start) return;
        const by = e.clientX - start.x;
        if (!dragging) {
          if (Math.abs(by) < SLACK) return;
          setDragging(true);
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        e.currentTarget.scrollLeft = start.left - by;
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}
