// @ts-check
/**
 * @file The journal's list: what order it is in (kept on this device), which
 * notes it shows, the headings they stand under (and which of those are folded
 * away), what a row says about one, what a search found in it, and whether
 * there is anything in it at all.
 */
import { useState } from "react";
import { startOfWeek } from "date-fns/startOfWeek";
import { subDays } from "date-fns/subDays";
import { toDateStr } from "@/lib/dates";
import { noteName } from "@/lib/note-name";
import { activeSchedule, scheduleSearchText } from "@/lib/schedule";
import { sayPreview } from "@/lib/schedule-words";

export const NOTE_ORDERS = [
  { id: "changed", label: "Last changed" },
  { id: "begun", label: "Newest" },
  { id: "title", label: "Name" },
];
export const NOTE_SHOWS = [
  { id: "all", label: "All notes", banner: "", empty: "" },
  { id: "scheduled", label: "With a schedule", banner: "Only with a schedule", empty: "No notes have a schedule." },
  { id: "pinned", label: "Pinned", banner: "Only pinned", empty: "Nothing is pinned." },
];

/** One tag's notes, as a choice of what to show. */
const TAG = "tag:";
export const showTag = (/** @type {string} */ name) => TAG + name;
/** The tag being shown, or "" when it is something else. @param {string} show */
export const tagShown = (show) => (show.startsWith(TAG) ? show.slice(TAG.length) : "");

/** Every tag the notes wear, by name. @param {any[]} notes @returns {string[]} */
export const noteTags = (notes) =>
  [...new Set(notes.flatMap((note) => note.tags || []))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

/** @param {any} note @param {string} show  one of NOTE_SHOWS, or `showTag(name)` */
export const noteShown = (note, show) => {
  const tag = tagShown(show);
  if (tag) return (note.tags || []).includes(tag);
  return show === "scheduled" ? Boolean(activeSchedule(note)) : show === "pinned" ? Boolean(note.pinned) : true;
};
const ORDER_KEY = "notesOrder";

/** @returns {[string, (order: string) => void]} */
export function useNoteOrder() {
  const [order, setOrder] = useState(() => {
    try {
      const kept = localStorage.getItem(ORDER_KEY);
      return NOTE_ORDERS.some((o) => o.id === kept) ? /** @type {string} */ (kept) : "changed";
    } catch {
      return "changed";
    }
  });
  const choose = (/** @type {string} */ next) => {
    setOrder(next);
    try {
      localStorage.setItem(ORDER_KEY, next);
    } catch {
      // Not kept; it still holds until the page goes.
    }
  };
  return [order, choose];
}

const newest = (/** @type {any} */ a, /** @type {any} */ b) => String(b || "").localeCompare(String(a || ""));
const byName = (/** @type {any} */ a, /** @type {any} */ b) => {
  const [x, y] = [noteName(a, ""), noteName(b, "")];
  if (!x || !y) return x ? -1 : y ? 1 : newest(a.updated_date, b.updated_date);
  return x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
};

/**
 * What the open note was called and when it was changed, as it was opened.
 * @typedef {{ id: string, title?: string, content_text?: string, schedule_json?: string, updated_date?: string, created_date?: string }} Held
 */

/** The note as the list places it: the open one by what it was when opened. */
const placedBy = (/** @type {any} */ note, /** @type {Held | null | undefined} */ held) =>
  held && note.id === held.id
    ? { ...note, title: held.title, content_text: held.content_text, schedule_json: held.schedule_json, updated_date: held.updated_date }
    : note;

/**
 * Pinned first, then the rest, each in the chosen order. `held` is the open
 * note as it was when it was opened: it is placed by that, so it doesn't
 * jump about the list while it is being written.
 * @param {any[]} notes
 * @param {string} order
 * @param {Held | null} [held]
 */
export function orderNotes(notes, order, held) {
  const compare = order === "title" ? byName
    : order === "begun" ? (/** @type {any} */ a, /** @type {any} */ b) => newest(a.created_date, b.created_date)
    : (/** @type {any} */ a, /** @type {any} */ b) => newest(a.updated_date, b.updated_date);
  const placed = notes.map((note) => ({ note, by: placedBy(note, held) }));
  placed.sort((a, b) => Number(!!b.note.pinned) - Number(!!a.note.pinned) || compare(a.by, b.by));
  return placed.map((p) => p.note);
}

/** Which stretch of time a day is in, for a heading. */
function stretchOf(/** @type {string} */ stamp, /** @type {Date} */ today, /** @type {0 | 1 | 6} */ weekStartsOn) {
  const day = stamp ? toDateStr(new Date(stamp)) : "";
  if (day >= toDateStr(today)) return "Today";
  if (day === toDateStr(subDays(today, 1))) return "Yesterday";
  const week = startOfWeek(today, { weekStartsOn });
  if (day >= toDateStr(week)) return "This week";
  if (day >= toDateStr(subDays(week, 7))) return "Last week";
  return day >= `${toDateStr(today).slice(0, 7)}-01` ? "This month" : "Earlier";
}

/**
 * The list under its headings: the pinned ones, then the rest by when they
 * were changed or begun (by name, just "Others"). A list with nothing to tell
 * apart has one stretch with no label.
 * @param {any[]} notes  in the list's order (orderNotes)
 * @param {{ order: string, show: string, today: Date, weekStartsOn: 0 | 1 | 6, held?: Held | null }} how
 * @returns {{ key: string, label: string, notes: any[] }[]}
 */
export function noteSections(notes, { order, show, today, weekStartsOn, held }) {
  const anyPinned = show !== "pinned" && notes.some((note) => note.pinned);
  /** @type {Map<string, any[]>} */
  const found = new Map();
  for (const note of notes) {
    const by = placedBy(note, held);
    const label = show === "pinned" ? ""
      : note.pinned ? "Pinned"
      : order === "title" ? (anyPinned ? "Others" : "")
      : stretchOf(order === "begun" ? by.created_date : by.updated_date, today, weekStartsOn);
    const under = found.get(label);
    if (under) under.push(note);
    else found.set(label, [note]);
  }
  return [...found].map(([label, under]) => ({ key: label, label, notes: under }));
}

const FOLDED_KEY = "noteHeadingsFolded";

/** @returns {Set<string>} */
export function readFoldedNotes() {
  try {
    const kept = JSON.parse(localStorage.getItem(FOLDED_KEY) || "[]");
    return new Set(Array.isArray(kept) ? kept : []);
  } catch {
    return new Set();
  }
}

/** @param {Set<string>} folded */
export function writeFoldedNotes(folded) {
  try {
    localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded]));
  } catch { /* storage is off: they stay folded until the page closes */ }
}

const wordsOf = (/** @type {any} */ note) => scheduleSearchText(activeSchedule(note));

/** @param {any} note @param {string} search */
export function noteMatches(note, search) {
  const q = search.trim().toLowerCase();
  return !q || [note.title, note.content_text, wordsOf(note), (note.tags || []).join(" ")].some((text) => (text || "").toLowerCase().includes(q));
}

/**
 * The words around what was found in the note, or "" when it was only found
 * in the title.
 * @param {any} note @param {string} search
 */
export function foundAround(note, search) {
  const q = search.trim().toLowerCase();
  if (!q) return "";
  for (const source of [activeSchedule(note) ? "" : note.content_text, wordsOf(note), note.content_text]) {
    const text = String(source || "").replace(/\s+/g, " ").trim();
    const at = text.toLowerCase().indexOf(q);
    if (at < 0) continue;
    const from = at > 24 ? Math.max(text.lastIndexOf(" ", at - 16) + 1, at - 32) : 0;
    const to = at + q.length + 60;
    return `${from ? "…" : ""}${text.slice(from, to)}${to < text.length ? "…" : ""}`;
  }
  return "";
}

/**
 * How a note begins, for its row; "" when there is nothing its name doesn't
 * say already. A note without a title is named by its first line, so the row
 * goes on from the next.
 * @param {any} note
 */
export function previewOf(note) {
  const schedule = activeSchedule(note);
  if (schedule) return sayPreview(schedule);
  const lines = (note.content_text || "").split("\n").filter((/** @type {string} */ l) => l.trim());
  // A first line too long to be the whole name is still worth showing.
  const said = !note.title?.trim() && lines.length && noteName(note) === lines[0].replace(/\s+/g, " ").trim();
  return (lines[said ? 1 : 0] || "").trim().slice(0, 120);
}

/** Nothing typed, scheduled, pinned or filed. @param {any} note */
export function isBlankNote(note) {
  return Boolean(note)
    && !note.title?.trim()
    && !note.content_text?.trim()
    && !note.content_json
    && !note.schedule_json
    && !note.pinned
    && !note.tags?.length
    && !note.priority_id;
}
