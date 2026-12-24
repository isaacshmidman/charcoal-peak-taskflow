// @ts-check
/** @file How big an element is, kept current as it changes. */
import { useLayoutEffect, useRef, useState } from "react";

/** @returns {[import("react").MutableRefObject<any>, { width: number, height: number }]} */
export function useSize() {
  const ref = useRef(/** @type {any} */ (null));
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const read = () => setSize((was) => {
      const { clientWidth: width, clientHeight: height } = element;
      return was.width === width && was.height === height ? was : { width, height };
    });
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return [ref, size];
}
