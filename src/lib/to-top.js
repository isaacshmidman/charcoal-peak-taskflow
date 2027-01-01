// @ts-check
/**
 * @file Pressing the place you're already in: up to the top of the page
 * you're on, without changing what it shows.
 */

/** @param {{ preventDefault: () => void }} [event] the press on the link */
export function toTop(event) {
  event?.preventDefault();
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
}
