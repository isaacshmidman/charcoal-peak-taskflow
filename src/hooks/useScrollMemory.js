// @ts-check
/**
 * @file Where each page was scrolled to. A place gone to opens at its top;
 * Back (or a reload) comes to where it was left, once the page has grown
 * tall enough to hold that: its data may still be arriving, and a long
 * list draws more of itself only as its end comes near
 * (hooks/useGrowingList.js).
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const KEPT = "zephyrly:scroll";
/** How long a page is given to grow. */
const PATIENCE_MS = 5000;
/** Any of these and the person has taken over. */
const THEIRS = ["wheel", "touchstart", "pointerdown", "keydown"];

/** @returns {Record<string, number>} */
function read() {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEPT) || "{}") || {};
  } catch {
    return {};
  }
}

export function useScrollMemory() {
  const { key, pathname, state } = useLocation();
  const how = useNavigationType();
  const places = useRef(/** @type {Record<string, number> | null} */ (null));
  if (places.current === null) places.current = read();
  const keyRef = useRef(key);
  const restoring = useRef(false);
  const cameFrom = useRef("");

  useEffect(() => {
    // The browser would try before the page is tall enough, and give up.
    const was = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const note = () => {
      if (!restoring.current) /** @type {Record<string, number>} */ (places.current)[keyRef.current] = Math.round(window.scrollY);
    };
    const keep = () => {
      try {
        window.sessionStorage.setItem(KEPT, JSON.stringify(places.current));
      } catch { /* it lasts until the page is reloaded */ }
    };
    window.addEventListener("scroll", note, { passive: true });
    window.addEventListener("pagehide", keep);
    return () => {
      window.history.scrollRestoration = was;
      window.removeEventListener("scroll", note);
      window.removeEventListener("pagehide", keep);
    };
  }, []);

  useLayoutEffect(() => {
    keyRef.current = key;
    const moved = cameFrom.current !== pathname;
    cameFrom.current = pathname;
    if (how !== "POP") {
      if (moved) window.scrollTo(0, 0);
      return undefined;
    }
    // A page that keeps its own place says so in its entry (Settings: listAt).
    const to = /** @type {Record<string, number>} */ (places.current)[key] ?? state?.listAt ?? 0;
    if (!to) {
      if (moved) window.scrollTo(0, 0);
      return undefined;
    }
    restoring.current = true;
    const until = Date.now() + PATIENCE_MS;
    let frame = 0;
    const stop = () => {
      restoring.current = false;
      cancelAnimationFrame(frame);
      THEIRS.forEach((type) => window.removeEventListener(type, stop));
    };
    const step = () => {
      // As far as it goes for now, which also asks a long list for more.
      window.scrollTo(0, to);
      if (Math.abs(window.scrollY - to) < 2 || Date.now() > until) stop();
      else frame = requestAnimationFrame(step);
    };
    THEIRS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
    step();
    return stop;
    // One visit to one entry: its path and how it was reached come with its key.
  }, [key]);
}
