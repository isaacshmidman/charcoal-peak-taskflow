// @ts-check
/**
 * @file Whether the climb is part of the app for this person: the little
 * climber in the navigation, the way in from Home and Today, and the
 * metres that go up when something is finished (Settings → Appearance).
 * Kept on this device like the rest of Appearance.
 */
const KEY = "climbHidden";
const EVENT = "climbShownChanged";

export function climbShown() {
  try { return localStorage.getItem(KEY) !== "true"; } catch { return true; }
}

/** @param {boolean} shown */
export function setClimbShown(shown) {
  try {
    if (shown) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "true");
  } catch { /* storage refused: it stays as it was */ }
  window.dispatchEvent(new Event(EVENT));
}

/** Be told when it changes, here or in another tab. @param {() => void} listener */
export function subscribeToClimbShown(listener) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
