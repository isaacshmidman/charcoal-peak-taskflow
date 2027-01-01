// @ts-check
/** @file The first lines of a description, for a row's details mark. Calendar imports can carry HTML. */

const LINES = 5;
const LONG = 240;

/** @param {unknown} description */
export function descriptionLines(description) {
  const lines = String(description || "")
    .replace(/<(?:br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const first = lines.slice(0, LINES).join("\n");
  if (first.length > LONG) return `${first.slice(0, LONG - 1)}…`;
  return lines.length > LINES ? `${first}\n…` : first;
}
