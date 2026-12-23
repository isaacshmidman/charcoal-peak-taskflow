// @ts-check
/**
 * @file What the climber and the dog on a page are told about: something
 * finished anywhere in the app, and the dog being sent off and coming home.
 */
const NEWS = "companyNews";
/** @typedef {"hooray" | "out" | "home"} News */

/** @param {News} what */
export const tellCompany = (what) => window.dispatchEvent(new CustomEvent(NEWS, { detail: what }));

/** @param {(what: News) => void} listener */
export function onCompanyNews(listener) {
  const hear = (/** @type {Event} */ event) => listener(/** @type {CustomEvent} */ (event).detail);
  window.addEventListener(NEWS, hear);
  return () => window.removeEventListener(NEWS, hear);
}
