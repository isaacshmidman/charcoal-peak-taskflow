// @ts-check
/**
 * @file With a mouse, a task's row can be carried onto the day's hours beside
 * the list and let go at a time, in quarter hours. Escape, or letting go
 * anywhere else, leaves it where it was. A finger scrolls and swipes as
 * before, and the task's own form sets a time for anyone without a mouse.
 */
import { useCallback, useEffect, useRef, useState } from "react";

/** How far the pointer goes before a press is a carry. */
const SLACK = 8;
/** On a row, these keep their own press. */
const OWN = "a, input, textarea, select, [data-row-check], button:not([data-row-title])";

/**
 * @typedef {{ task: any, x: number, y: number, minute: number | null }} Carried
 * @param {{
 *   enabled: boolean,
 *   taskOf: (id: string) => any,                            // the task of a row, or undefined
 *   minuteAt: (x: number, y: number) => number | null,      // null: not over the hours
 *   onDrop: (task: any, minute: number) => void,
 * }} options
 */
export function useDragToHours(options) {
  const [carried, setCarried] = useState(/** @type {Carried | null} */ (null));
  const latest = useRef(options);
  latest.current = options;
  const stop = useRef(/** @type {(() => void) | null} */ (null));
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = useCallback((/** @type {React.PointerEvent} */ e) => {
    if (!latest.current.enabled || e.pointerType !== "mouse" || e.button !== 0) return;
    if (e.shiftKey || e.metaKey || e.ctrlKey) return;
    const on = /** @type {HTMLElement} */ (e.target);
    const row = /** @type {HTMLElement | null} */ (on.closest("[data-row-id]"));
    // The row's own line, not its parts below (they have their own order to keep).
    if (!row?.querySelector("[data-row-check]")?.parentElement?.contains(on) || on.closest(OWN)) return;
    const task = latest.current.taskOf(row.dataset.rowId || "");
    if (!task) return;

    const from = { x: e.clientX, y: e.clientY };
    let moving = false;
    const move = (/** @type {PointerEvent} */ to) => {
      if (!moving && Math.hypot(to.clientX - from.x, to.clientY - from.y) < SLACK) return;
      if (!moving) {
        moving = true;
        document.body.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
      }
      setCarried({ task, x: to.clientX, y: to.clientY, minute: latest.current.minuteAt(to.clientX, to.clientY) });
    };
    // The press that ends a carry is not also a press on whatever is under it.
    const swallow = () => {
      const eat = (/** @type {Event} */ click) => { click.preventDefault(); click.stopPropagation(); };
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, { capture: true }));
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key, true);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      stop.current = null;
      setCarried(null);
    };
    const up = (/** @type {PointerEvent} */ at) => {
      end();
      if (!moving) return;
      swallow();
      const minute = latest.current.minuteAt(at.clientX, at.clientY);
      if (minute != null) latest.current.onDrop(task, minute);
    };
    const key = (/** @type {KeyboardEvent} */ press) => {
      if (press.key !== "Escape" || !moving) return;
      press.preventDefault();
      press.stopPropagation();
      end();
      // The button is still down: what its release presses is dropped too.
      window.addEventListener("pointerup", swallow, { once: true });
    };
    stop.current?.();
    stop.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key, true);
  }, []);

  return { carried, handlers: { onPointerDown, onDragStart: (/** @type {React.DragEvent} */ e) => e.preventDefault() } };
}
