// @ts-check
/**
 * @file The journal's list: what order it is in (kept on this device), which
 * notes it shows, what a row says about one, what a search found in it, and
 * whether there is anything in it at all.
 */
import { useState } from "react";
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

/** @param {any} note @param {string} show  one of NOTE_SHOWS */
export const noteShown = (note, show) => (show === "scheduled" ? Boolean(activeSchedule(note)) : show === "pinned" ? Boolean(note.pinned) : true);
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
const byTitle = (/** @type {any} */ a, /** @type {any} */ b) => {
  const [x, y] = [(a.title || "").trim(), (b.title || "").trim()];
  if (!x || !y) return x ? -1 : y ? 1 : newest(a.updated_date, b.updated_date);
  return x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
};

/**
 * Pinned first, then the rest, each in the chosen order. `held` is the open
 * note as it was when it was opened: it is placed by that, so it doesn't
 * jump about the list while it is being written.
 * @param {any[]} notes
 * @param {string} order
 * @param {{ id: string, title?: string, updated_date?: string } | null} [held]
 */
export function orderNotes(notes, order, held) {
  const compare = order === "title" ? byTitle
    : order === "begun" ? (/** @type {any} */ a, /** @type {any} */ b) => newest(a.created_date, b.created_date)
    : (/** @type {any} */ a, /** @type {any} */ b) => newest(a.updated_date, b.updated_date);
  const placed = notes.map((note) => ({ note, by: held && note.id === held.id ? { ...note, title: held.title, updated_date: held.updated_date } : note }));
  placed.sort((a, b) => Number(!!b.note.pinned) - Number(!!a.note.pinned) || compare(a.by, b.by));
  return placed.map((p) => p.note);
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

/** How a note begins, for its row; "" when there is only a title. @param {any} note */
export function previewOf(note) {
  const schedule = activeSchedule(note);
  if (schedule) return sayPreview(schedule);
  const line = (note.content_text || "").split("\n").find((/** @type {string} */ l) => l.trim());
  return (line || "").trim().slice(0, 120);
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
