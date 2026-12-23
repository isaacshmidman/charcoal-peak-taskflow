// @ts-check
/**
 * @file Whether the window is a phone's width (Tailwind's `md`). Right from
 * the first draw, so nothing is drawn for a computer and then moved.
 */
import { useSyncExternalStore } from "react";

const query = "(max-width: 767px)";
const ask = () => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches);

/** @param {() => void} listener */
function subscribe(listener) {
  const list = window.matchMedia?.(query);
  list?.addEventListener?.("change", listener);
  return () => list?.removeEventListener?.("change", listener);
}

export const useIsMobile = () => useSyncExternalStore(subscribe, ask, () => false);
