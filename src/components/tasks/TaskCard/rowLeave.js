// @ts-check
/**
 * @file How a row or a heading leaves a list: it fades where it is, and then
 * its room closes, so everything below moves up as one and nothing slides
 * over it. The list must not use AnimatePresence's "popLayout", which takes
 * the room away at once.
 */
const FADE_S = 0.14;
const CLOSE_S = 0.18;

/** What a motion element in such a list is given to `animate`: all of it back, for an Undo in mid-leave. */
export const rowStays = { opacity: 1, height: "auto", overflow: "visible", pointerEvents: "auto" };

/** @returns {import("framer-motion").TargetAndTransition} */
export function rowLeaves() {
  // "Reduce motion", and "move less" (lib/move-less.js): gone at once.
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return {
    opacity: 0,
    height: 0,
    borderTopWidth: 0,
    overflow: "hidden",
    // On its way out it takes no presses.
    pointerEvents: "none",
    transition: still ? { duration: 0 } : {
      // `repeatDelay` (with nothing repeated) keeps the fade off the browser's
      // own animations, which flash the row back for a frame when a second,
      // later animation starts on it.
      opacity: { duration: FADE_S, repeatDelay: Number.MIN_VALUE },
      height: { delay: FADE_S, duration: CLOSE_S, ease: /** @type {const} */ ("easeOut") },
      borderTopWidth: { delay: FADE_S + CLOSE_S, duration: 0 },
    },
  };
}
