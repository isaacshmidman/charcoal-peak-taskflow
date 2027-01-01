// @ts-check
/**
 * @file The task form's picture, beside it on a wide screen: when, as
 * land. Today is the ground you stand on and each hill behind it is
 * further off; the flag is where the task is. The Date row in the form
 * says and sets the same thing. On a phone and a tablet a shorter view of
 * the same hills comes right under the title (WhenBand). Each day is there
 * once, says how many tasks it already has, and the sun on the chosen one
 * can be slid along to another.
 */
import { forwardRef, useRef, useState } from "react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { OpenSky } from "@/components/sky/Outdoors";
import { Ridge } from "@/components/sky/Scene";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { comingMonday } from "@/lib/title-when";
import { cn } from "@/lib/utils";
import { DatePopover } from "./parts.jsx";

/** How far the sun has to be pulled before it is a slide and not a press, in pixels. */
const SLIDE_FROM = 6;

/**
 * The sun on the chosen day, taken by hand: it goes to whichever day the
 * pointer is over, and stays where it was if let go over none.
 * @param {string} value
 * @param {(day: string) => void} onChange
 */
function useSlideSun(value, onChange) {
  const [over, setOver] = useState(/** @type {string | null} */ (null));
  const held = useRef(/** @type {{ id: number, x: number, y: number, moved: boolean, day: string | null } | null} */ (null));
  const drop = () => { held.current = null; setOver(null); };
  return {
    shown: over ?? value,
    sliding: over !== null,
    handlers: {
      onPointerDown: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => {
        if (e.button > 0 || !(/** @type {Element} */ (e.target).closest("[data-sun]"))) return;
        held.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, day: null };
      },
      onPointerMove: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => {
        const hand = held.current;
        if (!hand || e.pointerId !== hand.id) return;
        if (!hand.moved) {
          if (Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < SLIDE_FROM) return;
          hand.moved = true;
          // Held by the hills from here: the sun leaves the place it was taken from.
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        const place = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-day]");
        hand.day = place && e.currentTarget.contains(place) ? place.getAttribute("data-day") : null;
        setOver(hand.day ?? value);
      },
      onPointerUp: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => {
        const hand = held.current;
        if (!hand || e.pointerId !== hand.id) return;
        drop();
        if (hand.moved && hand.day !== null && hand.day !== value) onChange(hand.day);
      },
      onPointerCancel: drop,
    },
  };
}

/** The sun on a place: a dot, filled when it is here, with more of it to take hold of. @param {{ chosen: boolean, small?: boolean }} props */
function Sun({ chosen, small = false }) {
  return (
    <span className={cn("relative shrink-0 rounded-full border-2 transition-colors", small ? "h-3.5 w-3.5" : "h-4 w-4", chosen ? "border-sun-400 bg-sun-400" : "border-current opacity-80")}>
      {chosen && <span data-sun="" className="absolute -inset-3 cursor-grab touch-none rounded-full active:cursor-grabbing" />}
    </span>
  );
}

/** The flag planted at the chosen day. @param {{ small?: boolean }} props */
function Flag({ small = false }) {
  return (
    <svg viewBox="0 0 22 30" width={small ? 14 : 20} aria-hidden="true" className={cn("pointer-events-none absolute left-[7px] overflow-visible", small ? "bottom-[calc(50%+1px)] left-[9px]" : "bottom-[calc(50%-2px)]")}>
      <path d="M2 30V3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M2 3l17 5.5L2 14z" fill="#e2521f" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One place to plant it. Takes a ref: one of them opens the pop-up month.
 * @type {import("react").ForwardRefExoticComponent<{ label: string, says: string, chosen: boolean, onClick?: () => void, big?: boolean, count?: string } & import("react").HTMLAttributes<HTMLButtonElement> & import("react").RefAttributes<HTMLButtonElement>>}
 */
const Place = forwardRef(function Place({ label, says, chosen, onClick, big = false, count = "", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={chosen}
      className="group relative flex min-w-0 items-center gap-2 rounded-2xl py-1.5 pl-1 pr-2 text-left outline-none transition-colors hover:bg-ink-900/[0.07] focus-visible:bg-ink-900/10 dark:hover:bg-white/10 dark:focus-visible:bg-white/15"
      {...rest}
    >
      <Sun chosen={chosen} />
      {chosen && <Flag />}
      <span className="min-w-0">
        <span className={cn("block truncate font-medium leading-tight", big ? "text-2xl tracking-[-0.02em]" : "text-base")}>{label}</span>
        <span className="block truncate text-xs leading-tight opacity-80">{count ? `${says} · ${count}` : says}</span>
      </span>
    </button>
  );
});

/** Whole days from today to a day; rounded, as a day can be 23 or 25 hours long. @param {string} value @param {Date} today */
const daysFromToday = (value, today) =>
  Math.round((fromDateStr(value).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);

/** How far off a day is, in words. @param {number} days */
function howFar(days) {
  if (days === 0) return "today";
  if (days < 0) return days === -1 ? "yesterday" : `${-days} days ago`;
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

/**
 * `value`: "yyyy-MM-dd", or "" for no date. `counts`: tasks already on each
 * day. `noDate`: whether the task may be without one.
 * @typedef {{ value: string, onChange: (day: string) => void, counts?: Record<string, number>, noDate?: boolean }} WhenProps
 */

/** "3 tasks", or nothing. @param {number | undefined} n */
const busy = (n) => (n ? `${n} ${n === 1 ? "task" : "tasks"}` : "");

/** The days these hills have, and whether the task is on one. @param {WhenProps} props */
function daysAhead({ value, onChange, counts = {} }) {
  const today = new Date();
  const day = (/** @type {number} */ n) => addDays(today, n);
  const monday = daysFromToday(toDateStr(comingMonday(today)), today);
  return {
    today,
    day,
    monday,
    away: value ? daysFromToday(value, today) : null,
    /** @param {number} n */
    place: (n) => {
      const date = toDateStr(day(n));
      const count = busy(counts[date]);
      return {
        "data-day": date,
        chosen: value === date,
        onClick: () => onChange(date),
        count,
        // Said when pointed at, for when the numbers crowd the hills.
        title: [format(day(n), "EEE, MMM d"), count].filter(Boolean).join(", "),
      };
    },
  };
}

/**
 * A place small enough for a phone, always two lines so the suns stand level:
 * the day, then the date with how many tasks it has beside it. `short` keeps
 * that to the number alone, where there is no room for the word.
 * @type {import("react").ForwardRefExoticComponent<{ label: string, says: string, chosen: boolean, onClick?: () => void, count?: string, short?: boolean } & import("react").HTMLAttributes<HTMLButtonElement> & import("react").RefAttributes<HTMLButtonElement>>}
 */
const SmallPlace = forwardRef(function SmallPlace({ label, says, chosen, onClick, count = "", short = false, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={chosen}
      className="relative flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-0.5 text-left outline-none focus-visible:bg-ink-900/10 dark:focus-visible:bg-white/15"
      {...rest}
    >
      <Sun chosen={chosen} small />
      {chosen && <Flag small />}
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium leading-tight">{label}</span>
        <span className="block truncate text-xs leading-tight opacity-80">
          {says}
          {count && (short
            ? <><span aria-hidden="true"> · {parseInt(count, 10)}</span><span className="sr-only">, {count}</span></>
            : ` · ${count}`)}
        </span>
      </span>
    </button>
  );
});

/** The same hills in the height of a phone's form. @param {WhenProps} props */
export function WhenBand({ value: chosen, onChange, counts, noDate = true }) {
  const { shown: value, sliding, handlers } = useSlideSun(chosen, onChange);
  const { today, day, monday, away, place } = daysAhead({ value, onChange, counts });
  const elsewhere = away !== null && !(away >= 0 && away <= 4);
  return (
    <div {...handlers} role="group" aria-label="When" data-testid="when-band" className={cn("on-sky relative isolate overflow-hidden text-ink-900 dark:text-ink-100", sliding && "cursor-grabbing select-none")}>
      <div className="absolute inset-0 -z-10"><OpenSky hills={null} size={28} top={12} bottom={20} from={62} to={90} birds={false} /></div>
      <p aria-hidden="true" className="px-5 pb-6 pt-3 text-[1.6rem] font-semibold leading-none tracking-[-0.03em]">When?</p>
      <div className="land land-1 relative px-4 pb-4">
        <Ridge on={1} seed={8} width={420} height={26} />
        <div className="grid grid-cols-4 gap-x-1">
          {[2, 3, 4].map((n) => <SmallPlace key={n} short label={format(day(n), "EEE")} says={format(day(n), "MMM d")} {...place(n)} />)}
          <DatePopover value={value} onChange={(next) => next && onChange(next)} align="end">
            <SmallPlace label={elsewhere ? format(fromDateStr(value), "EEE") : "Later"} says={elsewhere ? format(fromDateStr(value), "MMM d") : "Pick"} chosen={elsewhere} />
          </DatePopover>
        </div>
      </div>
      <div className="dark land land-3 relative px-4 pb-4 text-ink-100">
        <Ridge on={3} seed={22} width={420} height={24} trees={7} treeHeight={10} />
        <SmallPlace label="Tomorrow" says={monday === 1 ? "Monday, next week" : format(day(1), "EEEE, MMM d")} {...place(1)} />
      </div>
      <div className="dark land land-5 relative px-4 pb-1.5 text-ink-100">
        <Ridge on={5} seed={13} width={420} height={24} trees={7} treeHeight={12} />
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <SmallPlace label="Today" says={format(today, "EEEE, MMM d")} {...place(0)} />
          {noDate && <SmallPlace data-day="" label="No date" says="Decide later" chosen={!value} onClick={() => onChange("")} />}
        </div>
      </div>
    </div>
  );
}

/** @param {WhenProps} props */
export default function WhenHills({ value: chosen, onChange, counts, noDate = true }) {
  const { shown: value, sliding, handlers } = useSlideSun(chosen, onChange);
  const { today, day, monday, away, place } = daysAhead({ value, onChange, counts });
  // Each day is offered once: a Monday among the next days needs no place of its own.
  const apart = monday > 5;
  // A day with no place of its own on these hills, such as a late task's.
  const elsewhere = away !== null && !(away >= 0 && away <= 5) && away !== monday;

  return (
    <div {...handlers} role="group" aria-label="When" data-testid="when-hills" className={cn("on-sky relative isolate flex h-full flex-col justify-end overflow-hidden text-ink-900 dark:text-ink-100", sliding && "cursor-grabbing select-none")}>
      <div className="absolute inset-0 -z-10"><OpenSky hills={null} size={46} top={8} bottom={26} from={58} to={86} birds={false} /></div>
      <p aria-hidden="true" className="absolute left-5 top-5 text-[2.5rem] font-semibold leading-none tracking-[-0.035em]">When?</p>

      <div className="land land-0 relative px-4 pb-9 pt-1">
        <Ridge on={0} seed={31} width={420} height={54} />
        <div className="grid grid-cols-2 gap-x-1">
          {apart && <Place label="Next week" says={format(day(monday), "EEE, MMM d")} {...place(monday)} />}
          <DatePopover value={value} onChange={(next) => next && onChange(next)} shortcuts={false}>
            <Place label="Another day" says={elsewhere ? `${format(fromDateStr(value), "EEE, MMM d")}, ${howFar(away)}` : "Pick from a month"} chosen={elsewhere} />
          </DatePopover>
          {noDate && <Place data-day="" label="No date" says="Decide later" chosen={!value} onClick={() => onChange("")} />}
        </div>
      </div>
      <div className="land land-1 relative px-4 pb-9 pt-1">
        <Ridge on={1} seed={8} width={420} height={40} trees={6} treeHeight={18} />
        <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
          {[2, 3, 4, 5].map((n) => <Place key={n} label={n === monday ? "Monday, next week" : format(day(n), "EEEE")} says={format(day(n), "MMM d")} {...place(n)} />)}
        </div>
      </div>
      <div className="dark land land-3 relative px-4 pb-10 pt-2 text-ink-100">
        <Ridge on={3} seed={22} width={420} height={40} trees={8} treeHeight={18} />
        <Place label="Tomorrow" says={monday === 1 ? "Monday, next week" : format(day(1), "EEEE, MMM d")} {...place(1)} />
      </div>
      <div className="dark land land-5 relative px-4 pb-6 pt-2 text-ink-100">
        <Ridge on={5} seed={13} width={420} height={44} trees={9} treeHeight={20} />
        <Place big label="Today" says={format(today, "EEEE, MMM d")} {...place(0)} />
      </div>
    </div>
  );
}
