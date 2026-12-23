// @ts-check
/**
 * @file Unfolding the map (components/map/TrailMap.jsx) from wherever it
 * is asked for: the navigation, the phone's More, the command palette or
 * the letter u. The frame (Layout.jsx) hears it and opens it over the page.
 */
const EVENT = "unfold-map";

export const unfoldMap = () => window.dispatchEvent(new Event(EVENT));

/** @param {() => void} listener @returns {() => void} what to call to stop hearing it */
export function onUnfoldMap(listener) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
