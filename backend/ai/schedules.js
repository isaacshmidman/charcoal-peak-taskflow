// @ts-check
/**
 * @file A note's schedule as AI apps see and change it: times written the
 * app's way (7:30AM), settings by plain names, and exactly the changes the
 * Notes page makes (backend/lib/schedule.js), so a schedule behaves the
 * same whoever edits it — the same cascades, the same refusals, and a slot
 * with text is never dropped or pushed out of the day as a side effect.
 */
import { ToolError } from "./args.js";
import {
  DAY,
  MAX_DAYS,
  MAX_GAP,
  MAX_SLOT_LENGTH,
  MAX_SLOT_TEXT,
  MIN_SLOT_LENGTH,
  changeEnd,
  changeStart,
  cleanDefaults,
  clearAll,
  dayOf,
  dayOfEnd,
  formatClock,
  isFilled,
  parseClock,
  scheduleFromDefaults,
  settingsOf,
  placeEntry,
  setDate,
  setDayBounds,
  setGap,
  setSlotLength,
  setSlotText,
} from "../lib/schedule.js";
import { LONGEST_OVERNIGHT } from "../lib/task-times.js";

/** @typedef {import("../lib/schedule.js").Schedule} Schedule */

const TIME = { type: "string", maxLength: 24 };
const CASCADE = /** @type {Record<string, "shift" | "next">} */ ({ move_others: "shift", next_only: "next" });
const MOST_SLOTS_SHOWN = 300;

/**
 * The app's time format, 7:30AM; on a schedule's later days, day 2 7:30AM.
 * The midnight that ends a day is 12:00AM of that day when it's an end.
 * @param {number} minutes
 * @param {boolean} [end]
 */
export function at(minutes, end = false) {
  const day = end ? dayOfEnd(minutes) : dayOf(minutes);
  return `${day ? `day ${day + 1} ` : ""}${formatClock(minutes, { compact: true })}`;
}

/**
 * A time an AI app wrote, in the schedule's minutes: 7:30AM (the first day),
 * or day 2 7:30AM. An end written without a day is on the day its slot
 * starts, or the next one if it's earlier than the start: 11:00PM to 1:00AM.
 * @param {string} text
 * @param {string} field
 * @param {{ end?: boolean, after?: number, within?: number }} [opts]
 *   end: midnight means the end of the day.
 *   after: the start this end goes with; within: how long after it an end on
 *   the next day can be.
 */
export function clock(text, field, { end = false, after, within = LONGEST_OVERNIGHT } = {}) {
  const [, day, time] = /^\s*(?:day\s*(\d{1,2})[\s,]+(?:at\s+)?)?(.+)$/i.exec(text) || [];
  const minutes = time === undefined ? null : parseClock(time, { end });
  if (minutes == null || (day !== undefined && (Number(day) < 1 || Number(day) > MAX_DAYS))) {
    throw new ToolError(`"${field}" must be a time like 7:30AM or 19:30${/day/i.test(text) ? `, with a day from 1 to ${MAX_DAYS} before it: day 2 7:30AM` : ""}.`);
  }
  if (day !== undefined) return (Number(day) - 1) * DAY + minutes;
  if (after === undefined) return minutes;
  const same = dayOf(after) * DAY + minutes;
  return same <= after && same + DAY - after <= within ? same + DAY : same;
}

/** Everything that changes a schedule, shared by edit_schedule and create_note. */
export const SCHEDULE_CHANGES = {
  gap_minutes: {
    type: "integer",
    minimum: 0,
    maximum: MAX_GAP,
    description: "Minutes between one slot's end and the next one's start; 0 (the default) for none. Every slot keeps its start.",
  },
  slot_minutes: {
    type: "integer",
    minimum: MIN_SLOT_LENGTH,
    maximum: MAX_SLOT_LENGTH,
    description: "How long empty slots are (a new schedule uses 60): empty time is cut again into slots this long, on the clock. Slots with text stay put.",
  },
  day_start: { ...TIME, description: "When the day starts, like 6:00AM. A slot with text outside the new day is refused." },
  day_end: {
    ...TIME,
    description:
      "When the schedule ends, like 10:00PM. 12:00AM is midnight at the end of the day; a time earlier than day_start, like 2:00AM, is the next day's. " +
      `For a schedule over several days write the day too, like "day 3 6:00PM" (up to ${MAX_DAYS} days).`,
  },
  first_date: {
    type: "string",
    maxLength: 10,
    description: "The date the schedule's first day is, as YYYY-MM-DD, so its days show their dates in the app; empty to take it away. Optional.",
  },
  when_time_changes: {
    type: "string",
    enum: ["move_others", "next_only"],
    description:
      "What changing a slot's time does to the others (in change_time, and when the person edits a time in the app). " +
      "move_others (the default): every slot after a changed end, or before a changed start, moves too and keeps its length. " +
      "next_only: only the slot next to it gets longer or shorter.",
  },
  highlight_now: { type: "boolean", description: "Whether the app highlights the slot happening now." },
  clear_all: { type: "boolean", description: "Empty every slot and cut the day again into slots of slot_minutes — to build a schedule from scratch." },
  clear: {
    type: "array",
    maxItems: 200,
    items: { ...TIME },
    description: "Empty these slots, named by their start times (like 7:00AM, or day 2 9:00AM). Their time stays, as empty slots.",
  },
  fill: {
    type: "array",
    maxItems: 200,
    items: {
      type: "object",
      properties: {
        start: { ...TIME, description: "Like 7:00AM; on a later day, day 2 7:00AM." },
        end: { ...TIME, description: "Like 7:30AM. Earlier than the start means the next day: 11:00PM to 7:00AM. A longer one needs its day: day 3 9:00AM." },
        text: { type: "string", maxLength: MAX_SLOT_TEXT, description: "What's happening then." },
      },
      required: ["start", "end", "text"],
      additionalProperties: false,
    },
    description:
      "Put what's happening at exactly these times. Empty slots in the way are cut short or dropped and the empty time around it is cut into slots; " +
      "a slot with text in the way is refused (clear it first). The same times as a slot already there replace its text. Times outside the schedule stretch it, past midnight and into later days too.",
  },
  change_time: {
    type: "object",
    properties: {
      slot: { ...TIME, description: "The slot, by its start time." },
      start: { ...TIME, description: "Its new start." },
      end: { ...TIME, description: "Its new end." },
    },
    required: ["slot"],
    additionalProperties: false,
    description: "Change one slot's start or end the way the person does in the app; the other slots follow per when_time_changes.",
  },
};

/**
 * Apply the changes an AI app asked for, in a fixed order (settings, day,
 * slot length and gap, clearing, filling, a time change), all or nothing.
 * @param {Schedule} start
 * @param {Record<string, any>} args
 * @returns {{ schedule: Schedule, done: string[], changedSlot?: string }}
 *   changedSlot: the slot change_time moved on purpose.
 */
export function applyScheduleChanges(start, args) {
  let s = start;
  /** @type {string[]} */
  const done = [];
  /** @type {string | undefined} */
  let changedSlot;
  const take = (/** @type {{ schedule?: Schedule, error?: string }} */ result) => {
    if (result.error || !result.schedule) throw new ToolError(result.error || "That can't be done to this schedule.");
    s = result.schedule;
  };

  if (args.when_time_changes) {
    s = { ...s, cascade: CASCADE[args.when_time_changes] };
    done.push(args.when_time_changes === "move_others" ? "changing a time moves the slots after it" : "changing a time only changes the slot next to it");
  }
  if (args.highlight_now != null) {
    s = { ...s, now: args.highlight_now };
    done.push(args.highlight_now ? "the slot happening now is highlighted" : "the slot happening now isn't highlighted");
  }
  if (args.day_start || args.day_end) {
    const from = args.day_start ? clock(args.day_start, "day_start") : s.slots[0].start;
    const to = args.day_end ? clock(args.day_end, "day_end", { end: true, after: from, within: DAY - 1 }) : s.slots[s.slots.length - 1].end;
    take(setDayBounds(s, from, to));
    done.push(`the day runs ${at(from)}–${at(to, true)}`);
  }
  if (args.first_date != null) {
    take(setDate(s, args.first_date.trim()));
    done.push(args.first_date.trim() ? `its first day is ${args.first_date.trim()}` : "it has no date");
  }
  if (args.slot_minutes != null || args.gap_minutes != null) {
    /** @type {Array<(x: Schedule) => { schedule?: Schedule, error?: string }>} */
    const steps = [];
    if (args.slot_minutes != null) steps.push((x) => setSlotLength(x, args.slot_minutes));
    if (args.gap_minutes != null) steps.push((x) => setGap(x, args.gap_minutes));
    // A longer gap and a longer slot only fit one way round, and shorter
    // ones only the other: try both.
    const run = (/** @type {typeof steps} */ order) => {
      let x = s;
      for (const step of order) {
        const result = step(x);
        if (result.error || !result.schedule) return result;
        x = result.schedule;
      }
      return { schedule: x };
    };
    let result = run(steps);
    if (result.error && steps.length === 2) {
      const other = run([steps[1], steps[0]]);
      if (!other.error) result = other;
    }
    take(result);
    if (args.slot_minutes != null) done.push(`empty time is in ${args.slot_minutes}-minute slots`);
    if (args.gap_minutes != null) done.push(args.gap_minutes ? `${args.gap_minutes} minutes between slots` : "no gap between slots");
  }
  if (args.clear_all) {
    take(clearAll(s));
    done.push("emptied every slot");
  }
  for (const time of args.clear || []) {
    const minutes = clock(time, "clear");
    const index = s.slots.findIndex((slot) => slot.start === minutes);
    if (index < 0) throw new ToolError(`No slot starts at ${at(minutes)}. get_note shows every slot's times.`);
    take(setSlotText(s, index, ""));
  }
  if (args.clear?.length) done.push(`emptied ${args.clear.length} slot${args.clear.length === 1 ? "" : "s"}`);
  for (const [i, entry] of (args.fill || []).entries()) {
    const from = clock(entry.start, `fill[${i}].start`);
    take(placeEntry(s, from, clock(entry.end, `fill[${i}].end`, { end: true, after: from }), entry.text));
  }
  if (args.fill?.length) done.push(`filled ${args.fill.length} slot${args.fill.length === 1 ? "" : "s"}`);
  if (args.change_time) {
    const { slot, start: newStart, end: newEnd } = args.change_time;
    if (!newStart && !newEnd) throw new ToolError('"change_time" needs a new start or end.');
    const minutes = clock(slot, "change_time.slot");
    const id = s.slots.find((x) => x.start === minutes)?.id;
    if (!id) throw new ToolError(`No slot starts at ${at(minutes)}. get_note shows every slot's times.`);
    const indexOf = () => s.slots.findIndex((x) => x.id === id);
    // Written without a day, a time is on the slot's own day.
    const onDay = (/** @type {string} */ time, /** @type {string} */ field, /** @type {boolean} */ end) =>
      clock(time, field, { end, after: end ? minutes : dayOf(minutes) * DAY - 1 });
    if (newEnd) take(changeEnd(s, indexOf(), onDay(newEnd, "change_time.end", true)));
    if (newStart) take(changeStart(s, indexOf(), onDay(newStart, "change_time.start", false)));
    const moved = s.slots[indexOf()];
    done.push(`the ${at(minutes)} slot now runs ${at(moved.start)}–${at(moved.end, true)}`);
    changedSlot = id;
  }
  return { schedule: s, done, changedSlot };
}

/**
 * A new schedule, from the person's pinned settings, with changes applied
 * (create_note with schedule).
 * @param {import("../lib/schedule.js").ScheduleDefaults} defaults
 * @param {Record<string, any>} args
 */
export function newScheduleWith(defaults, args) {
  return applyScheduleChanges(scheduleFromDefaults(defaults), args);
}

// ── Pinned settings ─────────────────────────────────────────────────────

/** The AI's names for the settings, and the names they're pinned by. */
export const PIN_NAMES = /** @type {Record<string, keyof import("../lib/schedule.js").ScheduleDefaults>} */ ({
  day_start: "dayStart",
  day_end: "dayEnd",
  gap_minutes: "gap",
  slot_minutes: "slot",
  when_time_changes: "cascade",
  highlight_now: "now",
});

export const PIN_ARGS = {
  pin: {
    type: "array",
    maxItems: 6,
    items: { type: "string", enum: Object.keys(PIN_NAMES) },
    description:
      "Pin these settings, as they are after this call's other changes, so every new schedule starts with them (the pins in the app's Advanced settings). " +
      "Schedules that already exist keep their own.",
  },
  unpin: {
    type: "array",
    maxItems: 6,
    items: { type: "string", enum: Object.keys(PIN_NAMES) },
    description: "Stop pinning these settings: new schedules go back to the usual (the whole day, hour slots, no gap).",
  },
};

/**
 * The pinned settings after an edit, as the app does it: a setting changed
 * in a schedule that had the pinned value takes the pin with it; then pin
 * and unpin.
 * A schedule made in the same call takes nothing with it: its settings
 * are its own until pinned.
 * @param {import("../lib/schedule.js").ScheduleDefaults} defaults
 * @param {Schedule | null} before  the schedule before this call, or null if it's new
 * @param {Schedule} after
 * @param {Record<string, any>} args
 */
export function pinsAfter(defaults, before, after, args) {
  /** @type {Record<string, any>} */
  const next = { ...defaults };
  const was = before ? settingsOf(before) : null;
  const now = settingsOf(after);
  if (was) for (const [name, key] of Object.entries(PIN_NAMES)) {
    const asked = name === "day_start" || name === "day_end" ? args[name] : args[name] != null;
    if (asked && Object.hasOwn(defaults, key) && /** @type {any} */ (defaults)[key] === was[key]) next[key] = now[key];
  }
  for (const name of args.pin || []) next[PIN_NAMES[name]] = now[PIN_NAMES[name]];
  for (const name of args.unpin || []) delete next[PIN_NAMES[name]];
  return cleanDefaults(next);
}

/**
 * Pinned settings as an AI app reads them.
 * @param {import("../lib/schedule.js").ScheduleDefaults} defaults
 */
export function pinnedData(defaults) {
  /** @type {Record<string, string | number | boolean>} */
  const out = {};
  const d = /** @type {Record<string, any>} */ (cleanDefaults(defaults));
  for (const [name, key] of Object.entries(PIN_NAMES)) {
    if (!Object.hasOwn(d, key)) continue;
    const value = d[key];
    out[name] = key === "dayStart" || key === "dayEnd" ? at(value, key === "dayEnd") : key === "cascade" ? (value === "shift" ? "move_others" : "next_only") : value;
  }
  return out;
}

/**
 * "Pinned for every new schedule: day_start 7:00AM, gap_minutes 5." or "".
 * @param {import("../lib/schedule.js").ScheduleDefaults} defaults
 */
export function pinnedLine(defaults) {
  const pinned = Object.entries(pinnedData(defaults));
  return pinned.length ? `Pinned for every new schedule: ${pinned.map(([name, value]) => `${name} ${value}`).join(", ")}.` : "";
}

/**
 * A schedule as structured data for an AI app.
 * @param {Schedule} s
 */
export function scheduleData(s) {
  return {
    on: s.enabled,
    gap_minutes: s.gap,
    slot_minutes: s.slot,
    day_start: at(s.slots[0].start),
    day_end: at(s.slots[s.slots.length - 1].end, true),
    ...(s.date ? { first_date: s.date } : {}),
    when_time_changes: s.cascade === "shift" ? "move_others" : "next_only",
    highlight_now: s.now,
    slots: s.slots.map((slot) => ({ start: at(slot.start), end: at(slot.end, true), text: slot.text })),
  };
}

/**
 * A schedule as lines of text: its settings, then every slot.
 * @param {Schedule} s
 */
export function scheduleText(s) {
  const filled = s.slots.filter(isFilled).length;
  const head =
    `${s.slots.length} slots (${filled} with something in them), ${at(s.slots[0].start)}–${at(s.slots[s.slots.length - 1].end, true)}` +
    `${s.date ? `, from ${s.date}` : ""}. ` +
    `${s.gap ? `${s.gap} minutes between slots` : "No gap between slots"}; empty time in ${s.slot}-minute slots; ` +
    `changing a time ${s.cascade === "shift" ? "moves the slots after it" : "only changes the slot next to it"}.`;
  const lines = s.slots.slice(0, MOST_SLOTS_SHOWN).map((slot) => `- ${at(slot.start)}–${at(slot.end, true)}${isFilled(slot) ? `: ${slot.text.trim()}` : " (empty)"}`);
  if (s.slots.length > MOST_SLOTS_SHOWN) lines.push(`(${s.slots.length - MOST_SLOTS_SHOWN} more slots, in data.schedule)`);
  return [head, ...lines].join("\n");
}
