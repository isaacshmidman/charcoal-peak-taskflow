// @ts-check
/**
 * @file What a page's search finds: a task by its own words, or by the words
 * of its parts. When nothing there has the words, one wrong letter is
 * forgiven, and the page says it is only close. Also the piece of a task that
 * shows why it was found, and what the page's heading says meanwhile.
 */
import { taskMatchesSearch } from "@/lib/task-filters";

/** Shorter words than this are close to far too much. */
const FORGIVE_FROM = 4;

const plain = (/** @type {unknown} */ html) => String(html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const isLetter = (/** @type {string | undefined} */ char) => !!char && /[\p{L}\p{N}]/u.test(char);

/** One letter wrong, missing or extra, or two neighbours swapped. @param {string} a @param {string} b */
function oneApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length !== b.length) {
    const [short, long] = a.length < b.length ? [a, b] : [b, a];
    return short.slice(i) === long.slice(i + 1);
  }
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/**
 * Whether the words are one slip from the start of a word in any of the texts.
 *
 * @param {string} words
 * @param {unknown[]} texts
 */
export function oneSlipIn(words, texts) {
  const q = words.trim().toLowerCase();
  if (q.length < FORGIVE_FROM) return false;
  return texts.some((each) => {
    const text = plain(each).toLowerCase();
    for (let at = 0; at < text.length; at += 1) {
      if (!isLetter(text[at]) || isLetter(text[at - 1])) continue;
      for (let length = q.length - 1; length <= q.length + 1; length += 1) {
        const piece = text.slice(at, at + length);
        // Only a longer piece may stop inside a word (a letter missed while
        // still typing it): otherwise "milk" would be close to "million".
        if (length <= q.length && isLetter(text[at + length])) continue;
        if (oneApart(q, piece)) return true;
      }
    }
    return false;
  });
}

/**
 * @template {{ id?: string, parent_id?: string | null }} T
 * @param {T[]} tasks
 * @param {(task: T) => boolean} matches
 */
function withParents(tasks, matches) {
  const byPart = new Set(tasks.filter((t) => t.parent_id && matches(t)).map((t) => t.parent_id));
  return tasks.filter((t) => byPart.has(t.id) || matches(t));
}

/** @param {any[]} tasks @param {string} words */
const exactly = (tasks, words) => withParents(tasks, (t) => taskMatchesSearch(t, words));

/**
 * The tasks that match: title, tags or description, their own or a part's.
 * Give it the whole list, parts included, so they can be looked in. A blank
 * search matches everything.
 *
 * `within` is what the page can show. When none of those has the words, the
 * ones a single slip away are found instead (`wasClose` says so).
 *
 * @template {{ id?: string, parent_id?: string | null }} T
 * @param {T[]} tasks
 * @param {string | null | undefined} words
 * @param {T[]} [within]
 * @returns {T[]}
 */
export function searchTasks(tasks, words, within) {
  const asked = String(words || "").trim();
  if (!asked) return tasks;
  const exact = /** @type {T[]} */ (exactly(tasks, asked));
  const shown = within && new Set(within.map((t) => t.id));
  if (shown ? exact.some((t) => shown.has(t.id)) : exact.length) return exact;
  return withParents(tasks, (t) => {
    const task = /** @type {any} */ (t);
    return oneSlipIn(asked, [task.title, ...(task.tags || []), task.description]);
  });
}

/**
 * Whether what is shown was only close to the words, not a match for them.
 *
 * @param {{ id?: string }[]} shown  what the search left on the page
 * @param {any[]} tasks  the whole list it looked in
 * @param {string | null | undefined} words
 */
export function wasClose(shown, tasks, words) {
  const asked = String(words || "").trim();
  if (!asked || !shown.length) return false;
  const exact = new Set(exactly(tasks, asked).map((t) => t.id));
  return !shown.some((t) => exact.has(t.id));
}

/**
 * The line under a page's title while it is searched. With nothing found it
 * says nothing: the page below says so, once.
 *
 * @param {{ words: string, found: number, all: number, close?: boolean, noun?: string }} search
 */
export function searchLine({ words, found, all, close = false, noun = "task" }) {
  if (!found) return "";
  if (close) return `Close to “${words.trim()}”`;
  return `${found} of ${all} ${noun}${all === 1 ? "" : "s"}`;
}

/** What a page says when its search finds nothing. @param {string} words */
export const nothingMatches = (words) => `Nothing matches “${words.trim()}”`;

/** A stretch of a long text with the words in it. @param {string} text @param {number} at @param {number} length */
function around(text, at, length) {
  let from = Math.max(0, at - 30);
  // Begin on a whole word.
  if (from > 0) {
    const space = text.indexOf(" ", from);
    if (space >= 0 && space < at) from = space + 1;
  }
  const to = Math.min(text.length, at + length + 60);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}

/** The stretch of a text the words are in, or "". @param {unknown} text @param {string} q */
export function pieceOf(text, q) {
  const flat = plain(text);
  const at = flat.toLowerCase().indexOf(q.trim().toLowerCase());
  return at < 0 ? "" : around(flat, at, q.trim().length);
}

/**
 * Why a task was found when its title doesn't say: the piece of its details,
 * or of a part, that has the words. "" when the title has them, or nothing does.
 *
 * @param {{ title?: string | null, description?: string | null }} task
 * @param {{ title?: string | null, description?: string | null }[]} parts
 * @param {string} words
 */
export function foundPiece(task, parts, words) {
  const q = words.trim().toLowerCase();
  if (!q || String(task.title || "").toLowerCase().includes(q)) return "";
  const own = pieceOf(task.description, q);
  if (own) return own;
  for (const part of parts) {
    const piece = pieceOf(part.title, q) || pieceOf(part.description, q);
    if (piece) return piece;
  }
  return "";
}
