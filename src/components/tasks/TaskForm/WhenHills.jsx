// @ts-check
/**
 * @file The task form's picture, beside it on a wide screen: when, as
 * land. Today is the ground you stand on and each hill behind it is
 * further off; the flag is where the task is. The Date row in the form
 * says and sets the same thing. On a phone and a tablet a shorter view of
 * the same hills comes right under the title (WhenBand). Each day says how
 * many tasks it already has.
 */
import { forwardRef } from "react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { OpenSky } from "@/components/sky/Outdoors";
import { Ridge } from "@/components/sky/Scene";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { comingMonday } from "@/lib/title-when";
import { cn } from "@/lib/utils";
import { DatePopover } from "./parts.jsx";

/** The flag planted at the chosen day. @param {{ small?: boolean }} props */
function Flag({ small = false }) {
  return (
    <svg viewBox="0 0 22 30" width={small ? 14 : 20} aria-hidden="true" className={cn("absolute left-[7px] overflow-visible", small ? "bottom-[calc(50%+1px)] left-[9px]" : "bottom-[calc(50%-2px)]")}>
      <path d="M2 30V3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M2 3l17 5.5L2 14z" fill="#e2521f" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One place to plant it. Takes a ref: one of them opens the pop-up month.
 * @type {import("react").ForwardRefExoticComponent<{ label: string, says: string, chosen: boolean, onClick?: () => void, big?: boolean, count?: string } & import("react").RefAttributes<HTMLButtonElement>>}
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
      <span className={cn("h-4 w-4 shrink-0 rounded-full border-2 transition-colors", chosen ? "border-sun-400 bg-sun-400" : "border-current opacity-80")} />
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
  return {
    today,
    day,
    away: value ? daysFromToday(value, today) : null,
    /** @param {number} n */
    place: (n) => ({ chosen: value === toDateStr(day(n)), onClick: () => onChange(toDateStr(day(n))), count: busy(counts[toDateStr(day(n))]) }),
  };
}

/**
 * A place small enough for a phone: a day of the week over its date.
 * @type {import("react").ForwardRefExoticComponent<{ label: string, says: string, chosen: boolean, onClick?: () => void, count?: string } & import("react").RefAttributes<HTMLButtonElement>>}
 */
const SmallPlace = forwardRef(function SmallPlace({ label, says, chosen, onClick, count = "", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={chosen}
      className="relative flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-1 text-left outline-none focus-visible:bg-ink-900/10 dark:focus-visible:bg-white/15"
      {...rest}
    >
      <span className={cn("h-3.5 w-3.5 shrink-0 rounded-full border-2", chosen ? "border-sun-400 bg-sun-400" : "border-current opacity-80")} />
      {chosen && <Flag small />}
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium leading-tight">{label}</span>
        <span className="block truncate text-xs leading-tight opacity-80">{says}</span>
        {count && <span className="block truncate text-[11px] leading-tight opacity-80">{count}</span>}
      </span>
    </button>
  );
});

/** The same hills in the height of a phone's form. @param {WhenProps} props */
export function WhenBand({ value, onChange, counts, noDate = true }) {
  const { today, day, away, place } = daysAhead({ value, onChange, counts });
  const elsewhere = away !== null && !(away >= 0 && away <= 4);
  return (
    <div role="group" aria-label="When" data-testid="when-band" className="on-sky relative isolate overflow-hidden text-ink-900 dark:text-ink-100">
      <div className="absolute inset-0 -z-10"><OpenSky hills={null} size={28} top={12} bottom={20} from={62} to={90} birds={false} /></div>
      <p aria-hidden="true" className="px-5 pb-6 pt-3 text-[1.6rem] font-semibold leading-none tracking-[-0.03em]">When?</p>
      <div className="land land-1 relative px-4 pb-4">
        <Ridge on={1} seed={8} width={420} height={26} />
        <div className="grid grid-cols-4 gap-x-1">
          {[2, 3, 4].map((n) => <SmallPlace key={n} label={format(day(n), "EEE")} says={format(day(n), "MMM d")} {...place(n)} />)}
          <DatePopover value={value} onChange={(next) => next && onChange(next)} align="end">
            <SmallPlace label={elsewhere ? format(fromDateStr(value), "EEE") : "Later"} says={elsewhere ? format(fromDateStr(value), "MMM d") : "Pick"} chosen={elsewhere} />
          </DatePopover>
        </div>
      </div>
      <div className="dark land land-3 relative px-4 pb-4 text-ink-100">
        <Ridge on={3} seed={22} width={420} height={24} trees={7} treeHeight={10} />
        <SmallPlace label="Tomorrow" says={format(day(1), "EEEE, MMM d")} {...place(1)} />
      </div>
      <div className="dark land land-5 relative px-4 pb-1.5 text-ink-100">
        <Ridge on={5} seed={13} width={420} height={24} trees={7} treeHeight={12} />
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <SmallPlace label="Today" says={format(today, "EEEE, MMM d")} {...place(0)} />
          {noDate && <SmallPlace label="No date" says="Decide later" chosen={!value} onClick={() => onChange("")} />}
        </div>
      </div>
    </div>
  );
}

/** @param {WhenProps} props */
export default function WhenHills({ value, onChange, counts, noDate = true }) {
  const { today, day, away, place } = daysAhead({ value, onChange, counts });
  const monday = daysFromToday(toDateStr(comingMonday(today)), today);
  // A day with no place of its own on these hills, such as a late task's.
  const elsewhere = away !== null && !(away >= 0 && away <= 5) && away !== monday;

  return (
    <div role="group" aria-label="When" data-testid="when-hills" className="on-sky relative isolate flex h-full flex-col justify-end overflow-hidden text-ink-900 dark:text-ink-100">
      <div className="absolute inset-0 -z-10"><OpenSky hills={null} size={46} top={8} bottom={26} from={58} to={86} birds={false} /></div>
      <p aria-hidden="true" className="absolute left-5 top-5 text-[2.5rem] font-semibold leading-none tracking-[-0.035em]">When?</p>

      <div className="land land-0 relative px-4 pb-9 pt-1">
        <Ridge on={0} seed={31} width={420} height={54} />
        <div className="grid grid-cols-2 gap-x-1">
          <Place label="Next week" says={format(day(monday), "EEE, MMM d")} {...place(monday)} />
          <DatePopover value={value} onChange={(next) => next && onChange(next)} shortcuts={false}>
            <Place label="Another day" says={elsewhere ? `${format(fromDateStr(value), "EEE, MMM d")}, ${howFar(away)}` : "Pick from a month"} chosen={elsewhere} />
          </DatePopover>
          {noDate && <Place label="No date" says="Decide later" chosen={!value} onClick={() => onChange("")} />}
        </div>
      </div>
      <div className="land land-1 relative px-4 pb-9 pt-1">
        <Ridge on={1} seed={8} width={420} height={40} trees={6} treeHeight={18} />
        <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
          {[2, 3, 4, 5].map((n) => <Place key={n} label={format(day(n), "EEEE")} says={format(day(n), "MMM d")} {...place(n)} />)}
        </div>
      </div>
      <div className="dark land land-3 relative px-4 pb-10 pt-2 text-ink-100">
        <Ridge on={3} seed={22} width={420} height={40} trees={8} treeHeight={18} />
        <Place label="Tomorrow" says={format(day(1), "EEEE, MMM d")} {...place(1)} />
      </div>
      <div className="dark land land-5 relative px-4 pb-6 pt-2 text-ink-100">
        <Ridge on={5} seed={13} width={420} height={44} trees={9} treeHeight={20} />
        <Place big label="Today" says={format(today, "EEEE, MMM d")} {...place(0)} />
      </div>
    </div>
  );
}
