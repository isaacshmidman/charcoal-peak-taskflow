// @ts-check
/**
 * @file Words still waiting to be saved when a page is hidden or closed.
 * The save is sent then, but a closing page can cut it off, so they are
 * also written down here, at once, and sent again when Notes next opens.
 */
const PREFIX = "zephyrly_note_unsaved:";

/** @typedef {Record<string, string>} Words  title, content_json, content_text, schedule_json */
/** @typedef {{ data: Words, base: Words, at: number }} Draft  `base` is what was last known saved */

const FIELDS = ["title", "content_json", "content_text", "schedule_json"];

/** @param {Record<string, any>} a @param {Record<string, any>} b */
export const sameWords = (a, b) => FIELDS.every((f) => (a?.[f] || "") === (b?.[f] || ""));

/** @param {Record<string, any>} note @returns {Words} */
export const wordsOfNote = (note) => ({
  title: note.title || "",
  content_json: note.content_json || "",
  content_text: note.content_text || "",
  schedule_json: note.schedule_json || "",
});

/** @param {string} id @param {Draft} draft */
export function writeDraft(id, draft) {
  try {
    localStorage.setItem(PREFIX + id, JSON.stringify(draft));
  } catch {
    // No room: the save that was just sent is all there is.
  }
}

/** @param {string} id @returns {Draft | null} */
export function readDraft(id) {
  try {
    const kept = JSON.parse(localStorage.getItem(PREFIX + id) || "null");
    return kept?.data && kept?.base ? kept : null;
  } catch {
    return null;
  }
}

/** Forget a draft; with `saved`, only if it is those words. @param {string} id @param {Words} [saved] */
export function clearDraft(id, saved) {
  const kept = readDraft(id);
  if (!kept || (saved && !sameWords(kept.data, saved))) return;
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // ignore
  }
}

/** The draft to send for this note, unless the note has been changed since, somewhere else. @param {any} note */
export function draftFor(note) {
  const draft = readDraft(note.id);
  if (!draft) return null;
  const changedSince = String(note.updated_date || "") > new Date(draft.at).toISOString();
  return changedSince && !sameWords(note, draft.base) && !sameWords(note, draft.data) ? null : draft;
}

/**
 * Send what was left waiting for notes that aren't open. Call it with a list
 * just heard from the server.
 * @param {any[]} notes
 * @param {(id: string, data: Words) => Promise<unknown>} send
 * @param {string | null} [openId]  the open note sends its own
 */
export async function sendDrafts(notes, send, openId) {
  for (const note of notes) {
    if (note.id === openId || !readDraft(note.id)) continue;
    const draft = draftFor(note);
    if (!draft || sameWords(note, draft.data)) clearDraft(note.id);
    else {
      try {
        await send(note.id, draft.data);
        clearDraft(note.id, draft.data);
      } catch {
        // Stays for next time.
      }
    }
  }
}
