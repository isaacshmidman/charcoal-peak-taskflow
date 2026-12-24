// @ts-check
/**
 * @file Whether a media query holds. Right from the first draw, so nothing
 * is drawn for one kind of screen and then moved for another.
 */
import { useCallback, useSyncExternalStore } from "react";

/** @param {string} query  e.g. "(min-width: 1024px)" */
export function useMedia(query) {
  const ask = useCallback(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches), [query]);
  const subscribe = useCallback(
    (/** @type {() => void} */ listener) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener?.("change", listener);
      return () => list?.removeEventListener?.("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, ask, () => false);
}
