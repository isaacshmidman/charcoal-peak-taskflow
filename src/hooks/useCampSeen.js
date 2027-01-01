// @ts-check
/**
 * @file Whether the evening camp has been opened today, on this device,
 * however it was reached: Today's "End the day" goes once it has.
 */
import { useEffect } from "react";
import { toDateStr } from "@/lib/dates";
import { MOUNTAIN_PATH } from "@/lib/world/parts";

/** The day camp was last opened. */
const SEEN_KEY = "campSeen";

export function campSeenToday() {
  try {
    return localStorage.getItem(SEEN_KEY) === toDateStr(new Date());
  } catch {
    return false;
  }
}

/**
 * Called by the app's frame with each address.
 * @param {string} pathname
 * @param {string} search
 */
export function useCampSeen(pathname, search) {
  useEffect(() => {
    if (pathname !== MOUNTAIN_PATH || new URLSearchParams(search).get("view") !== "camp") return;
    try {
      localStorage.setItem(SEEN_KEY, toDateStr(new Date()));
    } catch { /* storage is off: the link stays */ }
  }, [pathname, search]);
}
