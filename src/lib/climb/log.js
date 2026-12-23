// @ts-check
/**
 * @file The climbing log: an ordinary note called "Climbing log", with a
 * line in it for every evening somebody had something to say. Newest at
 * the top. Being a note, it can be read, edited, searched and thrown away
 * like any other.
 */

export const LOG_TITLE = "Climbing log";

/** @param {string | null | undefined} json @returns {any[] | null} the note's blocks, or null when it has none to read */
function blocksOf(json) {
  try {
    const doc = JSON.parse(json || "null");
    return doc?.type === "doc" && Array.isArray(doc.content) ? doc.content : null;
  } catch {
    return null;
  }
}

const words = (/** @type {string} */ text, bold = false) => ({ type: "text", text, ...(bold ? { marks: [{ type: "bold" }] } : {}) });

/**
 * The note with one more evening in it.
 * @param {{ content_json?: string, content_text?: string } | null | undefined} note  the log so far, if there is one
 * @param {{ head: string, line: string }} entry  "Dec 23, Kettle Peak, 420 m" and what they wrote
 */
export function withEntry(note, { head, line }) {
  const said = line.trim();
  const entry = [
    { type: "paragraph", content: [words(head, true)] },
    { type: "paragraph", content: [words(said)] },
  ];
  const before = String(note?.content_text || "").trim();
  // A note that is only plain text keeps every line of it.
  const blocks = blocksOf(note?.content_json) || (before
    ? before.split(/\n+/).map((text) => ({ type: "paragraph", ...(text.trim() ? { content: [words(text)] } : {}) }))
    : []);
  return {
    content_json: JSON.stringify({ type: "doc", content: [...entry, ...blocks] }),
    content_text: [`${head}\n\n${said}`, before].filter(Boolean).join("\n\n"),
  };
}

/** What today's page of the journal is called. @param {Date} day */
export const pageTitle = (day) => day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/**
 * Today's page, if it has been begun: the note with the day for a name,
 * begun on that day (last year's has the same name).
 * @template {{ title?: string, created_date?: string }} T
 * @param {T[]} notes
 * @param {Date} day
 */
export function pageOf(notes, day) {
  const title = pageTitle(day);
  return notes.find((note) => note.title === title && new Date(note.created_date || 0).toDateString() === day.toDateString()) || null;
}

/**
 * A new page for today: the day for a name, and what has been climbed so
 * far already on it, with room under that to write.
 * @param {Date} day
 * @param {{ name: string, climbed: number, done: string[] } | null} [climb]  left out by someone who has the climb turned off
 */
export function newPage(day, climb) {
  const title = pageTitle(day);
  if (!climb?.done.length) return { title, content_json: "", content_text: "" };
  const head = `${climb.name}, ${climb.climbed.toLocaleString("en-US")} m`;
  const list = { type: "bulletList", content: climb.done.map((text) => ({ type: "listItem", content: [{ type: "paragraph", content: [words(text)] }] })) };
  return {
    title,
    content_json: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [words(head, true)] }, list, { type: "paragraph" }] }),
    content_text: [head, ...climb.done].join("\n"),
  };
}
