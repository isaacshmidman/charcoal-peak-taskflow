// @ts-check
/**
 * @file n, / and Mod+K pressed while the app is still opening. The one
 * keyboard listener (hooks/useGlobalShortcuts.js) isn't there yet, so the
 * latest of them is kept here, and pressed again once it is. Imported by App,
 * so it listens from the first moment.
 */
import { readPref } from "@/lib/device-prefs";
import { isTypingTarget } from "@/lib/shortcuts";

/** Longer than this and the person has gone on to something else. */
const KEPT_MS = 30000;
/** Pages outside the app, where these keys mean nothing. */
const OUTSIDE = /^\/(login|auth|terms|privacy|connect)\b/i;

/** @type {{ init: KeyboardEventInit, at: number } | null} */
let kept = null;

/** @param {KeyboardEvent} e */
function early(e) {
  if (e.defaultPrevented || e.altKey || e.repeat || isTypingTarget(e.target) || OUTSIDE.test(window.location.pathname)) return;
  const mod = e.metaKey || e.ctrlKey;
  const search = mod && !e.shiftKey && e.key.toLowerCase() === "k";
  const single = !mod && (e.key === "n" || e.key === "N" || e.key === "/") && readPref("singleKeys") !== "off";
  if (!search && !single) return;
  // Or the browser answers them itself: its own search bar, its quick find.
  e.preventDefault();
  kept = { init: { key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey }, at: Date.now() };
}

export function keepEarlyKeys() {
  window.addEventListener("keydown", early);
}

/**
 * The app is ready: stop keeping, and say what was pressed, if anything.
 * @returns {KeyboardEventInit | null}
 */
export function takeEarlyKey() {
  window.removeEventListener("keydown", early);
  const was = kept;
  kept = null;
  return was && Date.now() - was.at <= KEPT_MS ? was.init : null;
}

if (typeof window !== "undefined") keepEarlyKeys();
