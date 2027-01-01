// @ts-check
/**
 * @file The end of the climb's clock, told by a notification, for when the
 * app is behind other things. Only where notifications are already allowed
 * on this device: nothing is asked for here.
 */
import { useEffect } from "react";
import { usePitch } from "@/lib/climb/pitch";
import { climbPath } from "@/lib/world/parts";

const TOLD = "climbTold";
/** An end older than this is no longer news. */
const STALE = 60 * 60_000;

/** @param {import("./pitch").Pitch} pitch */
async function tell(pitch) {
  if (window.Notification?.permission !== "granted") return;
  // Once for each end, however many tabs are open. More rope makes a new one.
  const key = `${pitch.startedAt}:${pitch.minutes}`;
  try {
    if (localStorage.getItem(TOLD) === key) return;
    localStorage.setItem(TOLD, key);
  } catch { /* told again after a reload */ }
  const title = `That's your ${pitch.minutes} minutes on \u201c${pitch.title || "Untitled"}\u201d`;
  const options = { tag: "climb-clock", icon: "/apple-touch-icon.png", data: { url: climbPath(pitch.taskId) } };
  try {
    // Phones only take one from the service worker.
    const worker = await navigator.serviceWorker?.getRegistration("/");
    if (worker?.showNotification) await worker.showNotification(title, options);
    else new Notification(title, options).onclick = () => window.focus();
  } catch { /* this browser won't: the clock on the page still says so */ }
}

/** Mounted once, with the climb (components/climb/ClimbContext.jsx). */
export function usePitchNotice() {
  const pitch = usePitch();
  useEffect(() => {
    if (!pitch?.minutes || pitch.restingSince) return undefined;
    const wait = pitch.startedAt + pitch.rested + pitch.minutes * 60_000 - Date.now();
    if (wait < -STALE) return undefined;
    const timer = setTimeout(() => tell(pitch), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [pitch]);
}
