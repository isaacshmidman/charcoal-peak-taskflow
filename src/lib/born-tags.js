// @ts-check
/**
 * @file A note made from a tag's page starts with that tag. Left with nothing
 * else in it, it is still a blank note, and goes as any other does
 * (hooks/useDiscardBlankNotes.js): the tag it was born with isn't writing.
 */
const KEY = "zephyrly_born_tags";

/** @returns {Record<string, string>} */
function read() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}

/** @param {string} id @param {string} tag */
export function bornWith(id, tag) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: tag }));
  } catch { /* storage is off: the blank note simply stays */ }
}

/**
 * The note without the tag it was born with, to ask whether it is blank.
 * @template {{ id?: string, tags?: string[] } | null | undefined} N
 * @param {N} note
 * @returns {N}
 */
export function asBorn(note) {
  const tag = note?.id ? read()[note.id] : undefined;
  return tag && note ? { ...note, tags: (note.tags || []).filter((t) => t !== tag) } : note;
}
