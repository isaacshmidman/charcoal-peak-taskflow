// @ts-check
/**
 * @file Whether a row's title is cut short. A title that fits has its flag
 * right after its last word; one that is cut would take the flag with it, so
 * there the flag stands beside the title.
 */
import { useLayoutEffect, useState } from "react";

/**
 * @param {import("react").RefObject<HTMLElement>} ref  holds the title
 * @param {boolean} wanted  only rows with a flag need to ask
 * @param {string} title
 */
export function useClipped(ref, wanted, title) {
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const el = /** @type {HTMLElement | null | undefined} */ (ref.current?.querySelector("[title]"));
    if (!wanted || !el) return undefined;
    const check = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(check);
    watch.observe(el);
    return () => watch.disconnect();
  // `clipped`: the title is drawn afresh either way.
  }, [ref, wanted, title, clipped]);
  return wanted && clipped;
}
