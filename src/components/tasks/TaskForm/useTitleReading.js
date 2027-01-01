// @ts-check
/**
 * @file What a NEW task's form understands from its title as it is typed: a
 * day, a time, "every weekday". It is shown at once (the flag moves, the rows
 * fill) but the words stay in the title until the task is made. Anything
 * chosen by hand wins, and a piece pressed in the line under the title is
 * left as plain words for good. An existing task is never read this way: its
 * form only offers (see ./index.jsx).
 *
 * Tags and priority are taken out of the title as they are typed
 * (QuickAdd); what came that way is remembered here so it can be put back.
 */
import { useCallback, useState } from "react";
import { addDays } from "date-fns/addDays";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { sayTime } from "@/lib/clock";
import { endFor } from "@/lib/task-length";
import { shortDay } from "@/lib/task-form-words";
import { readWhen } from "@/lib/title-when";
import { isNumberSign } from "@/components/tasks/QuickAdd/titleTokens";

/** @typedef {"date" | "time" | "repeat"} Kind */
/** @typedef {{ field: "tag" | "priority", value: string, word: string, at: number, before?: string }} Token */
/** @typedef {{ hand: Partial<Record<Kind, boolean>>, refused: string[], tokens: Token[] }} Read */

/**
 * A fresh reading. A day or a time the form was opened on (a press on the
 * calendar) counts as chosen by hand: the words are then only offered.
 * @param {{ due_date?: string, task_time?: string }} [seeded]
 * @returns {Read}
 */
export function freshReading(seeded = {}) {
  const dated = seeded.due_date !== undefined;
  return {
    // Opened with no date is a choice too: a time in the words mustn't date it.
    hand: { ...(dated ? { date: true } : {}), ...(seeded.task_time || seeded.due_date === "" ? { time: true } : {}) },
    refused: [],
    tokens: [],
  };
}

/**
 * A #tag or !priority at the end, still being typed or turned back into words,
 * is set aside so that a day before it is still read. "#4" is a number said
 * the usual way, and stays.
 */
function peel(/** @type {string} */ title) {
  let head = title.trimEnd();
  const tail = [];
  for (;;) {
    const word = /(?:^|\s)([#!](?:"[^"]*"?|[^\s"]*))$/.exec(head)?.[1];
    if (!word || (word.startsWith("#") && isNumberSign(word.slice(1)))) break;
    tail.unshift(word);
    head = head.slice(0, -word.length).trimEnd();
  }
  return { head, tail };
}

/**
 * The form as it will be saved, and what of it came from the words. Pure.
 * @param {Record<string, any>} form
 * @param {Read} read
 * @param {Date} today
 */
export function readForm(form, read, today) {
  const { head, tail } = peel(String(form.title || ""));
  const found = readWhen(head, today);
  const none = { form, taken: /** @type {Partial<Record<Kind, string>>} */ ({}), offered: /** @type {Kind[]} */ ([]), found };
  if (!found) return none;
  /** @type {Partial<Record<Kind, string>>} */
  const taken = {};
  /** @type {Kind[]} */
  const offered = [];
  const plain = [];
  for (const { kind, words } of found.pieces) {
    const refused = read.refused.includes(words.toLowerCase());
    if (!refused && !read.hand[kind]) taken[kind] = words;
    else {
      plain.push(words);
      if (!refused) offered.push(kind);
    }
  }
  if (!Object.keys(taken).length) return { ...none, offered };
  /** @type {Record<string, any>} */
  const next = { ...form, title: [found.title, ...plain, ...tail].join(" ") };
  if (taken.date) next.due_date = found.date;
  if (taken.time) {
    next.task_time = found.time;
    next.task_end_time = endFor(found.time);
    next.due_date = next.due_date || toDateStr(today);
  }
  if (taken.repeat) {
    next.task_type = "recurring";
    next.recurrence = found.repeat;
    next.due_date = next.due_date || toDateStr(today);
    // Every weekday doesn't start on a weekend, unless that day was named by hand.
    const day = fromDateStr(next.due_date);
    if (!read.hand.date && (day.getDay() === 0 || day.getDay() === 6)) next.due_date = toDateStr(addDays(day, day.getDay() === 6 ? 2 : 1));
  }
  return { form: next, taken, offered, found };
}

/** A word put back where it stood, or at the next gap after it. @param {string} title @param {string} word @param {number} at */
export function putBack(title, word, at) {
  let i = Math.min(at, title.length);
  while (i > 0 && i < title.length && !/\s/.test(title[i - 1])) i += 1;
  return [title.slice(0, i).trim(), word, title.slice(i).trim()].filter(Boolean).join(" ");
}

/** "#home" and "!high" as typed, matched whatever their capitals. */
const key = (/** @type {string} */ word) => word.toLowerCase();

/**
 * @param {{
 *   form: Record<string, any>,
 *   setForm: (next: any) => void,
 *   live: boolean,   // a new task: days and times are read as typed
 *   priorities: { id: string, name: string }[],
 * }} opts
 */
export function useTitleReading({ form, setForm, live, priorities }) {
  const [read, setRead] = useState(/** @type {Read} */ (freshReading()));
  const result = live ? readForm(form, read, new Date()) : { form, taken: {}, offered: [], found: null };
  const effective = result.form;

  // A title emptied is a new title: nothing is held against its words.
  if (!form.title && read.refused.length) setRead((r) => ({ ...r, refused: [] }));

  const refuse = (/** @type {string} */ word) => setRead((r) => ({ ...r, refused: [...r.refused, key(word)] }));

  /**
   * For the controls of day, time and repeat: they are handed the form as it
   * reads, and only what they change is written, as chosen by hand.
   */
  const setByHand = (/** @type {any} */ update) => {
    const next = typeof update === "function" ? update(effective) : update;
    const changed = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(effective[k]));
    if (!changed.length) return;
    const write = new Set(changed);
    /** @type {Read["hand"]} */
    const hand = {};
    if (write.has("due_date")) hand.date = true;
    // A start and an end go together, and no date means no time.
    if (write.has("task_time") || write.has("task_end_time") || next.due_date === "") {
      hand.time = true;
      write.add("task_time").add("task_end_time");
    }
    if (write.has("task_type") || write.has("recurrence")) {
      hand.repeat = true;
      write.add("task_type").add("recurrence");
    }
    setForm((f) => ({ ...f, ...Object.fromEntries([...write].filter((k) => k in next).map((k) => [k, next[k]])) }));
    setRead((r) => ({ ...r, hand: { ...r.hand, ...hand } }));
  };

  /** A #tag or !priority has just set its field. */
  const onToken = (/** @type {Record<string, any>} */ fields, /** @type {{ word: string, at: number }} */ { word, at }) => {
    /** @type {Token} */
    const token = fields.tags
      ? { field: "tag", value: fields.tags[0], word, at }
      : { field: "priority", value: fields.priority_id, word, at, before: form.priority_id };
    setRead((r) => {
      const earlier = token.field === "priority" ? r.tokens.find((t) => t.field === "priority") : null;
      // A second priority in a row still goes back to what was there first.
      if (earlier) token.before = earlier.before;
      return { ...r, tokens: [...r.tokens.filter((t) => t.field !== token.field || (t.field === "tag" && key(t.value) !== key(token.value))), token] };
    });
  };

  /** One pressed: out of its field, and back into the title as words. */
  const unread = (/** @type {Token} */ token) => {
    setForm((f) => ({
      ...f,
      title: putBack(f.title || "", token.word, token.at),
      ...(token.field === "tag"
        ? { tags: (f.tags || []).filter((tag) => key(tag) !== key(token.value)) }
        : { priority_id: token.before }),
    }));
    refuse(token.word);
    setRead((r) => ({ ...r, tokens: r.tokens.filter((t) => t !== token) }));
  };

  /** The line under the title, in the order day, time, repeat, tags, flag. */
  const said = [];
  const { taken, found } = result;
  if (found) {
    if (taken.date) said.push({ key: "date", label: shortDay(found.date), press: () => refuse(String(taken.date)) });
    if (taken.time) said.push({ key: "time", label: sayTime(found.time), press: () => refuse(String(taken.time)) });
    if (taken.repeat) said.push({ key: "repeat", label: "Every weekday", press: () => refuse(String(taken.repeat)) });
  }
  for (const token of read.tokens) {
    if (token.field !== "tag") continue;
    const name = (form.tags || []).find((tag) => key(tag) === key(token.value));
    if (name) said.push({ key: `tag:${key(name)}`, label: `#${name}`, press: () => unread(token) });
  }
  const flagged = read.tokens.find((t) => t.field === "priority" && t.value === form.priority_id);
  const priority = flagged && priorities.find((p) => p.id === flagged.value);
  if (flagged && priority) said.push({ key: "priority", label: priority.name, priority, press: () => unread(flagged) });

  /** What the words say that a choice by hand has set aside: offered, not applied. */
  const offer = found && result.offered.length
    ? [
      result.offered.includes("repeat") ? "Every weekday" : "",
      result.offered.includes("date") ? `${result.offered.includes("repeat") ? "from " : ""}${shortDay(found.date)}` : "",
    ].filter(Boolean).join(", ") + (result.offered.includes("time") ? `${result.offered.length > 1 ? " at " : "At "}${sayTime(found.time)}` : "")
    : "";
  const takeOffer = () => {
    if (!offer) return false;
    setRead((r) => ({ ...r, hand: Object.fromEntries(Object.entries(r.hand).filter(([kind]) => !result.offered.includes(/** @type {Kind} */ (kind)))) }));
    return true;
  };

  const reset = useCallback((/** @type {Read} */ next) => setRead(next), []);

  return { effective, taken, said, offer, takeOffer, setByHand, onToken, read, refused: read.refused, reset };
}
