// @ts-check
/**
 * @file Which Zephyrly this device shows: today's, or the one from before
 * the mountain, kept whole in src/earlier (how: vite.earlier.js). A choice
 * in Settings → Appearance, on this device like the rest of that page.
 * index.html reads the same key before anything loads.
 */
export const DESIGN_KEY = "design";

/** @returns {"mountain" | "earlier"} */
export function chosenDesign() {
  try {
    return window.localStorage.getItem(DESIGN_KEY) === "earlier" ? "earlier" : "mountain";
  } catch {
    return "mountain";
  }
}

/**
 * Keep the choice and open the app again in it. They are two apps with one
 * set of data, so changing is a fresh page, not a change to this one.
 * @param {"mountain" | "earlier"} design
 * @returns {boolean} false when this browser won't keep it, and nothing happens
 */
export function changeDesign(design) {
  if (design === chosenDesign()) return true;
  try {
    if (design === "earlier") window.localStorage.setItem(DESIGN_KEY, design);
    else window.localStorage.removeItem(DESIGN_KEY);
  } catch {
    return false;
  }
  window.location.assign("/");
  return true;
}
