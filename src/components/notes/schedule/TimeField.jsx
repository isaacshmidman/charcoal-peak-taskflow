// @ts-nocheck
/**
 * @file A time you change by typing, for the Schedule Builder. Click the
 * hour or the minute and type two digits; click AM/PM (or type A or P) to
 * flip it. No list of fixed times to scroll through. With the 24-hour
 * clock (Settings) the hour runs 0 to 23 and there is no AM/PM.
 *
 * Typing: a first digit that can't begin a two-digit value finishes the
 * part at once (hour 2–9 → 2–9 o'clock, minute 6–9 → :06–:09). A finished
 * hour moves on to the minutes, finished minutes to AM/PM. Arrow keys
 * step the part, Left/Right move between parts, Esc puts the time back.
 *
 * An hour typed without AM or PM means the sensible one: 7 to 11 is the
 * morning, 12 to 6 the afternoon, and an end is always after its start (9
 * typed as the end of an 8 PM slot is 9 PM). It is worked out again as the
 * minutes come, so 7, then 30, after a 7:00 start is 7:30 AM. An hour from
 * 13 to 19 typed on the 12-hour clock, or "20:30" with its colon, is meant
 * as the 24-hour time it is.
 *
 * Nothing changes the schedule until the time is finished: the minutes
 * typed in full, AM/PM flipped, Enter, or leaving the field. Only a time
 * that passes `validate` is committed; while one doesn't, the field says
 * why right under it, and leaving puts the last good time back.
 *
 * The hour and minute are real inputs with inputMode="numeric", so a
 * phone brings up its number pad.
 *
 * What's being typed lives in refs, not state: focus moves between the
 * parts inside a single keypress, and those handlers must see the digit
 * typed a moment ago, not the one from the last render.
 */
import { useEffect, useReducer, useRef } from "react";
import { is24Hour } from "@/lib/clock";
import { DAY, clockParts, dayOf, partsToMinutes } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const NOTHING = { part: null, digit: "" };

/** 7 to 11 is the morning; 12 to 6 the afternoon. */
const usualHalf = (hour) => hour === 12 || hour <= 6;
/** 13:00 as a field's parts: 1, in the afternoon. */
const from24 = (hour) => ({ hour: hour % 12 || 12, pm: hour >= 12 });
const to24 = ({ hour, pm }) => (hour % 12) + (pm ? 12 : 0);

/**
 * @param {{
 *   value: number,                        // minutes after midnight (1440 = end of day)
 *   end?: boolean,                        // an end time: 12:00 AM means the end of the day
 *   resolve?: (parts: { hour: number, minute: number, pm: boolean }) => number,
 *                                         // which day a clock time is on, for times that run past
 *                                         // midnight; the value's own day when left out
 *   after?: number,                       // an end's start: a typed hour lands after it
 *   before?: number,                      // a start's end: a typed hour lands before it where it can
 *   label: string,                        // e.g. "Start of 7:00 AM – 8:00 AM"
 *   validate?: (minutes: number) => string | null,
 *   onCommit: (minutes: number) => string | null,   // a refusal comes back as a sentence
 *   onProblem?: (message: string) => void,          // a time was put back, and why
 *   testId?: string,
 *   className?: string,
 * }} props
 */
export default function TimeField({ value, end = false, resolve = (parts) => partsToMinutes(parts, { end }), after, before, label, validate, onCommit, onProblem, testId, className }) {
  const [, rerender] = useReducer((n) => n + 1, 0);
  // The time being edited; null while showing `value`.
  const draftRef = useRef(null);
  // A digit typed that may still get a second one ("1" → 10, 11, 12).
  const pendingRef = useRef(NOTHING);
  // Enter and Esc finish the edit themselves; the blur they cause mustn't again.
  const skipBlurRef = useRef(false);
  const refs = { hour: useRef(null), minute: useRef(null), ampm: useRef(null) };
  const groupRef = useRef(null);

  const full = is24Hour();
  const order = full ? ["hour", "minute"] : ["hour", "minute", "ampm"];
  // The hour just finished by a lone "2", which a colon can still make 2x.
  const twoRef = useRef(false);

  /**
   * The minutes a typed time means. `loose`: the hour came without AM or PM,
   * so that is chosen here, from the hour and the minutes as they stand.
   */
  const meant = (time) => {
    if (!time.loose) return resolve(time);
    const pm = usualHalf(time.hour);
    const usual = { ...time, pm };
    const other = { ...time, pm: !pm };
    if (after != null) {
      // The usual one on the start's own day, or else the first after it.
      const day = dayOf(after) * DAY;
      const first = partsToMinutes(usual) + day;
      if (first > after) return first;
      const later = [usual, other].flatMap((choice) => [day, day + DAY].map((d) => partsToMinutes(choice) + d));
      return Math.min(...later.filter((at) => at > after));
    }
    const at = resolve(usual);
    const bad = validate?.(at) || (before != null && at >= before);
    const flipped = resolve(other);
    return bad && !validate?.(flipped) && !(before != null && flipped >= before) ? flipped : at;
  };

  const saved = clockParts(value);
  const draft = draftRef.current;
  const pending = pendingRef.current;
  const parts = draft ? (draft.loose ? { ...draft, pm: clockParts(meant(draft)).pm } : draft) : saved;
  const problem = draft ? validate?.(meant(draft)) ?? null : null;

  // A new value from outside (a cascade, Undo) shows unless mid-edit.
  useEffect(() => {
    if (!draftRef.current && !pendingRef.current.part) return;
    if (document.activeElement && groupRef.current?.contains(document.activeElement)) return;
    draftRef.current = null;
    pendingRef.current = NOTHING;
    rerender();
  }, [value]);

  const setDraft = (next) => {
    draftRef.current = next;
    rerender();
  };
  const setPending = (next) => {
    pendingRef.current = next;
    rerender();
  };

  /** The time as typed so far, with a half-typed part taken as it stands. */
  const current = () => {
    const base = draftRef.current || clockParts(value);
    const { part, digit } = pendingRef.current;
    if (!part) return base;
    const n = Number(digit);
    if (part === "hour") return full ? { ...base, ...from24(n), loose: false } : n >= 1 ? withHour(base, n) : base;
    return { ...base, minute: n };
  };

  /** A typed hour. Which half of the day it is waits for `meant`. */
  const withHour = (base, hour) => ({ ...base, hour, loose: true });
  /** An hour said outright, 0 to 23. */
  const withExactHour = (base, hour) => ({ ...base, ...from24(hour), loose: false });

  const takePending = () => {
    if (!pendingRef.current.part) return;
    const next = current();
    pendingRef.current = NOTHING;
    setDraft(next);
  };

  const focusPart = (part) => {
    const el = refs[part]?.current;
    if (!el) return;
    el.focus();
    el.select?.();
  };

  /**
   * Put `next` into the schedule if it's good. Returns false only when
   * it isn't valid yet (so the edit carries on).
   */
  const commit = (next) => {
    const at = meant(next);
    if (at !== value) {
      if (validate?.(at)) return false;
      const refused = onCommit(at);
      if (refused) onProblem?.(refused);
    }
    setDraft(null);
    return true;
  };

  /** Leaving the field, or Enter: commit, or put the last good time back. */
  const finish = () => {
    const touched = draftRef.current || pendingRef.current.part;
    const next = current();
    pendingRef.current = NOTHING;
    if (!touched) return rerender();
    const at = meant(next);
    const bad = at === value ? null : validate?.(at);
    if (bad) {
      setDraft(null);
      onProblem?.(bad);
      return;
    }
    commit(next);
  };

  /** The hour is in: on to the minutes. */
  const hourDone = (next) => {
    setDraft(next);
    focusPart("minute");
    return "minute";
  };

  /** One digit into `part`; returns the part the next digit goes to. */
  const typeDigit = (part, digit) => {
    const d = Number(digit);
    const { part: waiting, digit: first } = pendingRef.current;
    if (part === "hour") {
      twoRef.current = false;
      if (waiting === "hour") {
        const n = Number(first + digit);
        pendingRef.current = NOTHING;
        if (full) {
          if (n <= 23) return hourDone(withExactHour(current(), n));
          // "2" then "4" or more: it was 2 o'clock, and this is a minute.
          setDraft(withExactHour(current(), Number(first)));
          focusPart("minute");
          return typeDigit("minute", digit);
        }
        if (n >= 1 && n <= 12) return hourDone(withHour(current(), n));
        if (n === 0 || (n >= 13 && n <= 23)) return hourDone(withExactHour(current(), n));
      }
      takePending();
      if (d <= (full ? 2 : 1)) {
        setPending({ part: "hour", digit });
        return "hour";
      }
      return hourDone(full ? withExactHour(current(), d) : withHour(current(), d));
    }
    if (part !== "minute") return part;
    let next;
    if (waiting === "minute") {
      pendingRef.current = NOTHING;
      next = { ...current(), minute: Number(first + digit) };
    } else {
      takePending();
      if (d <= 5) {
        setPending({ part: "minute", digit });
        return "minute";
      }
      next = { ...current(), minute: d };
    }
    twoRef.current = false;
    setDraft(next);
    // The minutes are the last thing typed: a good time goes in now.
    commit(next);
    if (full) return "minute";
    focusPart("ampm");
    return "ampm";
  };

  /** "20:30" on the 12-hour clock: the colon says the 2 and the 0 were one hour. */
  const colon = (part) => {
    if (part === "hour") {
      takePending();
      focusPart("minute");
      return;
    }
    const { part: waiting, digit } = pendingRef.current;
    if (!twoRef.current || waiting !== "minute" || Number(digit) > 3) return;
    twoRef.current = false;
    pendingRef.current = NOTHING;
    setDraft(withExactHour(draftRef.current || clockParts(value), 20 + Number(digit)));
  };

  /** Several digits at once (pasted, dictated, a phone's suggestion), in order. */
  const typeDigits = (part, digits) => {
    let at = part;
    for (const digit of digits) at = typeDigit(at, digit);
  };

  /** A whole time pasted or dictated: "14:30", "2:15". */
  const typeTime = (hour, minute) => {
    if (hour > 23 || minute > 59) return;
    pendingRef.current = NOTHING;
    const base = { ...(draftRef.current || clockParts(value)), minute };
    const next = full || hour === 0 || hour > 12 ? withExactHour(base, hour) : withHour(base, hour);
    setDraft(next);
    commit(next);
  };

  const step = (part, by) => {
    takePending();
    const held = current();
    // Stepping starts from the half of the day it shows.
    const now = held.loose ? { ...held, pm: clockParts(meant(held)).pm, loose: false } : held;
    if (part === "hour") setDraft(full ? withExactHour(now, (to24(now) + by + 24) % 24) : { ...now, hour: ((now.hour - 1 + by + 12) % 12) + 1 });
    else if (part === "minute") setDraft({ ...now, minute: (now.minute + by + 60) % 60 });
    else setMeridiem(!now.pm);
  };

  const setMeridiem = (pm) => {
    takePending();
    const next = { ...current(), pm, loose: false };
    setDraft(next);
    commit(next);
  };

  const onKeyDown = (part) => (event) => {
    const { key } = event;
    if (/^\d$/.test(key) && part !== "ampm") {
      event.preventDefault();
      // Remembered for a colon: see `colon`.
      const lone2 = !full && part === "hour" && key === "2" && !pendingRef.current.part;
      typeDigit(part, key);
      if (lone2) twoRef.current = true;
    } else if (key === ":" && part !== "ampm") {
      event.preventDefault();
      colon(part);
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      event.preventDefault();
      step(part, key === "ArrowUp" ? 1 : -1);
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      const at = order.indexOf(part) + (key === "ArrowRight" ? 1 : -1);
      if (at >= 0 && at < order.length) {
        event.preventDefault();
        focusPart(order[at]);
      }
    } else if (key === "Enter") {
      event.preventDefault();
      finish();
      skipBlurRef.current = true;
      event.currentTarget.blur();
    } else if (key === "Escape") {
      event.preventDefault();
      pendingRef.current = NOTHING;
      setDraft(null);
      skipBlurRef.current = true;
      event.currentTarget.blur();
    } else if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      setPending(NOTHING);
    } else if (part === "ampm" && /^[ap]$/i.test(key)) {
      event.preventDefault();
      setMeridiem(key.toLowerCase() === "p");
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey) {
      // Nothing else can be typed into a time.
      event.preventDefault();
    }
  };

  // Text that arrives without a key for each digit — a phone keyboard that
  // doesn't report keys, paste, dictation: take what landed, in order.
  const onChange = (part) => (event) => {
    const shown = part === "hour" ? hourText : minuteText;
    const typed = event.target.value;
    const whole = /(\d{1,2}):(\d{2})\s*$/.exec(typed);
    if (whole) return typeTime(Number(whole[1]), Number(whole[2]));
    const added = (typed.startsWith(shown) ? typed.slice(shown.length) : typed).replace(/\D/g, "");
    if (added) typeDigits(part, added);
    else rerender();
  };

  const onFocus = (part) => (event) => {
    // Moving to another part keeps a half-typed digit as it stands.
    if (pendingRef.current.part && pendingRef.current.part !== part) takePending();
    event.target.select?.();
  };

  const onBlur = (event) => {
    if (groupRef.current?.contains(event.relatedTarget)) return;
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    finish();
  };

  const hourText = pending.part === "hour" ? pending.digit : full ? String(to24(parts)).padStart(2, "0") : String(parts.hour);
  const minuteText = pending.part === "minute" ? pending.digit : String(parts.minute).padStart(2, "0");
  const partClass =
    "rounded-[3px] bg-transparent p-0 text-inherit caret-transparent outline-none selection:bg-transparent focus:bg-ink-200 focus:text-ink-900 dark:focus:bg-night-high dark:focus:text-ink-100 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:min-w-7";
  // The digits are 16px on phones (iOS zooms into any smaller field) and
  // 14px wider; AM/PM sits smaller beside them, like a clock.
  const digitClass = "text-base tabular-nums md:text-sm";

  return (
    <span
      ref={groupRef}
      role="group"
      aria-label={label}
      aria-invalid={problem ? true : undefined}
      data-testid={testId}
      data-value={value}
      onBlur={onBlur}
      className={cn(
        "relative inline-flex items-center rounded px-0.5 tabular-nums",
        problem && "ring-1 ring-red-400 dark:ring-red-500",
        className
      )}
    >
      <input
        ref={refs.hour}
        inputMode="numeric"
        autoComplete="off"
        aria-label={`${label}, hour`}
        data-part="hour"
        value={hourText}
        onChange={onChange("hour")}
        onKeyDown={onKeyDown("hour")}
        onFocus={onFocus("hour")}
        className={cn(partClass, digitClass, "w-[2ch] text-right")}
      />
      <span aria-hidden="true">:</span>
      <input
        ref={refs.minute}
        inputMode="numeric"
        autoComplete="off"
        aria-label={`${label}, minutes`}
        data-part="minute"
        value={minuteText}
        onChange={onChange("minute")}
        onKeyDown={onKeyDown("minute")}
        onFocus={onFocus("minute")}
        className={cn(partClass, digitClass, "w-[2ch] text-left")}
      />
      {!full && (
        <button
          ref={refs.ampm}
          type="button"
          aria-label={`${label}, ${parts.pm ? "PM" : "AM"}`}
          data-part="ampm"
          onClick={() => setMeridiem(!current().pm)}
          onKeyDown={onKeyDown("ampm")}
          onFocus={onFocus("ampm")}
          className={cn(partClass, "ml-[0.3ch] px-[1px] text-xs")}
        >
          {parts.pm ? "PM" : "AM"}
        </button>
      )}
      {problem && (
        <span
          role="alert"
          className="pointer-events-none absolute left-0 top-full z-20 mt-1 w-max max-w-[16rem] rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium leading-snug text-white shadow-md dark:bg-red-500"
        >
          {problem}
        </span>
      )}
    </span>
  );
}
