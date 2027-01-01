// @ts-check
/**
 * @file Something led to a task or a note that isn't there any more. The one
 * that answers is mounted in Layout (components/GoneLink.jsx): it says where
 * the thing went, with a way to bring it back.
 */
const GONE = "zephyrly:gone-link";

/** @typedef {{ kind: "task" | "note", id: string }} Gone */

/** @param {Gone["kind"]} kind  @param {string} id  what was led to */
export const sayGone = (kind, id) => window.dispatchEvent(new CustomEvent(GONE, { detail: { kind, id } }));

/** For the answerer itself. @param {(gone: Gone) => void} heard */
export function onGoneLink(heard) {
  const listen = (/** @type {Event} */ event) => heard(/** @type {CustomEvent<Gone>} */ (event).detail);
  window.addEventListener(GONE, listen);
  return () => window.removeEventListener(GONE, listen);
}
