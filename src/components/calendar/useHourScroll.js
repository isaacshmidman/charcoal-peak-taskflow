// @ts-check
/**
 * @file Where the hours of Week and Day are scrolled to. On a day or week
 * that holds today, now is a third of the way down; on another, an hour
 * before its first thing, or 8 in the morning when it has none. Set once for
 * each range, as soon as the tasks are in; zooming keeps the same hour in
 * place, and a card being carried to another week leaves the scroll alone.
 * Once someone has scrolled, late tasks move nothing.
 */
import { useLayoutEffect, useRef } from "react";

const USUAL_HOUR = 8;

/**
 * The scroll position for a range.
 * @param {{ now: number | null, first: number | null, hourHeight: number, visible: number, lead: number }} at
 *   `now` and `first`: minutes after midnight. `visible`: how much of the hours shows. `lead`: room above midnight.
 */
export function openingScroll({ now, first, hourHeight, visible, lead }) {
  if (now != null) return Math.max(0, lead + (now / 60) * hourHeight - visible / 3);
  const hour = first != null ? Math.max(0, first / 60 - 1) : USUAL_HOUR;
  // The label of that hour sits on its line, so leave it room.
  return Math.max(0, lead + hour * hourHeight - 10);
}

/**
 * @param {import("react").RefObject<HTMLElement>} ref  the scrolling element
 * @param {{ range: string, ready: boolean, hold: boolean, now: number | null, first: number | null, hourHeight: number, header?: number, lead?: number }} options
 *   `header`: what stays over the top of the hours.
 */
export function useHourScroll(ref, { range, ready, hold, now, first, hourHeight, header = 0, lead = 10 }) {
  const done = useRef(/** @type {string | null} */ (null));
  const height = useRef(hourHeight);
  // Where this put it, while the range is still waiting for its tasks.
  const put = useRef(/** @type {{ range: string, top: number } | null} */ (null));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (height.current !== hourHeight) {
      el.scrollTop = ((el.scrollTop - lead) * hourHeight) / height.current + lead;
      height.current = hourHeight;
    }
    if (done.current === range) return;
    const scrolled = put.current?.range === range && Math.abs(el.scrollTop - put.current.top) > 2;
    if (hold || scrolled) {
      done.current = range;
      return;
    }
    el.scrollTop = openingScroll({ now, first, hourHeight, visible: el.clientHeight - header, lead });
    put.current = { range, top: el.scrollTop };
    // Not settled until the tasks are in: the first of them may be earlier.
    if (ready || now != null) done.current = range;
  // `first` and `now` only matter the first time a range is shown.
  }, [ref, range, ready, hourHeight]);
}
