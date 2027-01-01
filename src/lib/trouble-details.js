// @ts-check
/**
 * @file "Copy the details": what went wrong, in words to paste to whoever is
 * helping. Where and when it happened and what the machine said; never a
 * task, a note or anything typed.
 */

/** @param {string} what @param {unknown} [error] */
export function troubleDetails(what, error) {
  const said = error instanceof Error ? error.message : String(error ?? "");
  const status = /** @type {any} */ (error)?.status;
  return [
    `Zephyrly: ${what}`,
    `When: ${new Date().toISOString()}`,
    // Without the ?query, which can hold a tag or a search.
    `Page: ${window.location.pathname}`,
    `Online: ${navigator.onLine === false ? "no" : "yes"}`,
    `Version: ${import.meta.env.VITE_BUILD_ID || import.meta.env.MODE || "unknown"}`,
    `Browser: ${navigator.userAgent}`,
    said && `Error: ${status ? `${status} ` : ""}${said.slice(0, 300)}`,
  ].filter(Boolean).join("\n");
}

/** @param {string} what @param {unknown} [error] @returns {Promise<boolean>} whether it was copied */
export async function copyDetails(what, error) {
  try {
    await navigator.clipboard.writeText(troubleDetails(what, error));
    return true;
  } catch {
    return false;
  }
}
