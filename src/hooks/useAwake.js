// @ts-nocheck
/**
 * @file Keep the screen on while `on`: someone breathing along isn't
 * touching it. Where a browser can't, or won't (a low battery), it dims as
 * it always does.
 */
import { useEffect } from "react";

export function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let over = false;
    navigator.wakeLock.request("screen").then((got) => { if (over) got.release().catch(() => {}); else lock = got; }).catch(() => { /* refused */ });
    return () => { over = true; lock?.release().catch(() => {}); };
  }, [on]);
}
