// @ts-check
/**
 * @file Web addresses in a task's title: where they are, and the site's name
 * a row shows in place of each.
 */

const ADDRESS = /\b(?:https?:\/\/|www\.)[^\s<>"“”]+/gi;

/** @typedef {{ from: number, to: number, href?: string, label?: string }} TitlePart */

/** Punctuation that ends the sentence, not the address. @param {string} found */
function trimmed(found) {
  let out = found.replace(/[.,;:!?'’]+$/, "");
  // A closing bracket belongs to the address only if it was opened inside it.
  while (/[)\]]$/.test(out)) {
    const close = out.slice(-1);
    const open = close === ")" ? "(" : "[";
    if (out.split(open).length >= out.split(close).length) break;
    out = out.slice(0, -1).replace(/[.,;:!?'’]+$/, "");
  }
  return out;
}

/**
 * The title as stretches of words and addresses, by their places in it.
 * @param {string} title
 * @returns {TitlePart[] | null} null when there is no address
 */
export function titleParts(title) {
  /** @type {TitlePart[]} */
  const parts = [];
  let at = 0;
  for (const match of title.matchAll(ADDRESS)) {
    const address = trimmed(match[0]);
    const href = /^www\./i.test(address) ? `https://${address}` : address;
    let host = "";
    try { host = new URL(href).hostname; } catch { continue; }
    if (!host.includes(".") && host !== "localhost") continue;
    const from = /** @type {number} */ (match.index);
    if (from > at) parts.push({ from: at, to: from });
    at = from + address.length;
    parts.push({ from, to: at, href, label: host.replace(/^www\./i, "") });
  }
  if (!parts.length) return null;
  if (at < title.length) parts.push({ from: at, to: title.length });
  return parts;
}

/** The title as it reads, for a control's name. @param {string} title */
export function readableTitle(title) {
  const parts = titleParts(title);
  return parts ? parts.map((part) => part.label ?? title.slice(part.from, part.to)).join("") : title;
}
