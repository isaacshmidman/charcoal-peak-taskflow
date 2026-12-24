// @ts-check
/** @file The pitch being climbed, with its clock ticking once a second. */
import { useEffect, useState } from "react";
import { climbedFor, usePitch } from "@/lib/climb/pitch";

/**
 * @returns {{ pitch: import("@/lib/climb/pitch").Pitch | null, seconds: number, left: number, over: boolean, resting: boolean }}
 *   `left`: seconds until its end. `over`: that has come.
 */
export function usePitchClock() {
  const pitch = usePitch();
  const [, tick] = useState(0);
  const running = Boolean(pitch && !pitch.restingSince);
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const seconds = pitch ? climbedFor(pitch) : 0;
  const left = pitch?.minutes ? Math.max(0, pitch.minutes * 60 - seconds) : 0;
  return { pitch, seconds, left, over: Boolean(pitch?.minutes) && left <= 0, resting: Boolean(pitch?.restingSince) };
}
