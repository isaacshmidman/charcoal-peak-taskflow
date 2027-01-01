// @ts-check
/**
 * @file The screen stays awake while a climb's clock is running, where the
 * device can: a phone propped beside the work doesn't go dark in the middle
 * of it. A rest, the end of the time, or coming down lets it sleep again.
 */
import { useEffect, useState } from "react";
import { climbedFor, usePitch } from "./pitch";

/** Mounted once, with the climb (components/climb/ClimbContext.jsx). */
export function useStayAwake() {
  const pitch = usePitch();
  // Bumped when the time is up, to look again.
  const [ended, setEnded] = useState(0);
  const running = Boolean(pitch && !pitch.restingSince && (!pitch.minutes || climbedFor(pitch) < pitch.minutes * 60));

  useEffect(() => {
    if (!running || !pitch?.minutes) return undefined;
    const timer = setTimeout(() => setEnded((n) => n + 1), (pitch.minutes * 60 - climbedFor(pitch)) * 1000 + 50);
    return () => clearTimeout(timer);
  }, [pitch, running, ended]);

  useEffect(() => {
    const locks = /** @type {any} */ (navigator).wakeLock;
    if (!running || !locks) return undefined;
    /** @type {any} */
    let lock = null;
    let asking = false;
    let over = false;
    // The browser lets go of it whenever the page is hidden, so it is asked for again on the way back.
    const ask = async () => {
      if (asking || (lock && !lock.released) || document.visibilityState !== "visible") return;
      asking = true;
      try {
        lock = await locks.request("screen");
        if (over) lock.release();
      } catch { /* refused, on low battery say: the screen sleeps as usual */ }
      asking = false;
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release?.().catch(() => {});
    };
  }, [running]);
}
