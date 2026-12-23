// @ts-check
/** @file Whether the window is wide enough for a picture beside the page (Tailwind's `lg`). */
import { useSyncExternalStore } from "react";

const query = "(min-width: 1024px)";
const ask = () => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches);

/** @param {() => void} listener */
function subscribe(listener) {
  const list = window.matchMedia?.(query);
  list?.addEventListener?.("change", listener);
  return () => list?.removeEventListener?.("change", listener);
}

export const useWide = () => useSyncExternalStore(subscribe, ask, () => false);
