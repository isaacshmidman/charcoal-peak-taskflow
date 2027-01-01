// @ts-nocheck
/**
 * @file The picture beside Today: the day itself, from before sunrise at
 * the top to after dark at the bottom. From half an hour before the next
 * thing, it says how many minutes off it is. The colours are the real sky's at
 * each hour where the person is. The sun hangs at now (the moon, once it
 * has set), and what has a time, tasks and calendar events both, hangs at
 * its hour. At the foot is the village, with a window lit for each task
 * finished today.
 *
 * Held and taken past either end, the sun stays in the picture and the day
 * goes by behind it, through the night to midnight.
 */
import { useMemo } from "react";
import Picture from "@/components/sky/Picture";
import { Hills, SkyBody } from "@/components/sky/Scene";
import VillageRow from "@/components/day/VillageRow";
import HoldSun from "@/components/sky/HoldSun";
import { useSize } from "@/hooks/useSize";
import { useSky } from "@/hooks/useSky";
import { useTheme } from "@/lib/ThemeProvider";
import { daySpan, fitRows, fullClock, onAt, spread } from "@/lib/day-picture";
import { columnMinute, moonOver, windowShift } from "@/lib/day-path";
import { rng } from "@/lib/sky";
import { colorAt, dayGradient, dayStops, isPale, sunTimes } from "@/lib/sun";
import { cn } from "@/lib/utils";

const FOOT = 96; // the hills
const TOP = 14;
const NOW = { id: "now", now: true };
/** Minutes kept between the sun and the edge of the picture it is taken past. */
const MARGIN = 15;

/** The stars of the night at either end of the day, each at its own minute. */
const NIGHT_STARS = (() => {
  const r = rng(57);
  return Array.from({ length: 90 }, () => ({ at: r() * 1440, x: r() * 100, size: 1 + r() * 1.6, o: 0.35 + r() * 0.6 }));
})();

/** @type {import("@/components/sky/Scene").Hill[]} */
const FOOT_HILLS = [
  { on: 2, y: 34, amp: 24, seed: 41, trees: 7, treeHeight: 22 },
  { on: 4, y: 72, amp: 14, seed: 13 },
];

/** How long something lasts, as a thicker stretch of the day's line. */
function DaySpan({ row, top, height }) {
  return (
    <span
      aria-hidden="true"
      className="absolute left-[calc(var(--gutter)+5.6rem-2px)] w-[5px] rounded-full opacity-80"
      style={{ top, height: Math.max(8, height), background: row.isEvent && row.color ? row.color : "var(--hill-4)", boxShadow: "0 0 0 1.5px rgb(255 255 255 / .35)" }}
    />
  );
}

/** From this many minutes before, the next thing says how soon it is. */
const SOON = 30;

/** One thing at its hour. `two`: with room for a second line. `inMinutes`: how soon, when it is nearly on. */
function DayRow({ row, two, className, onOpen, inMinutes }) {
  const soon = inMinutes != null && <span data-testid="day-soon" className="shrink-0 whitespace-nowrap rounded-full bg-sun-400 px-1.5 text-[12px] font-semibold tabular-nums text-ink-950">in {inMinutes} min</span>;
  return (
    <button
      type="button"
      onClick={() => onOpen(row.task)}
      title={`${fullClock(row.start)} ${row.title}`}
      data-testid={`day-row-${row.id}`}
      className={cn("group flex w-full items-baseline pl-[var(--gutter)] pr-4 text-left outline-none", className)}
    >
      <span className="w-[5.6rem] shrink-0 whitespace-nowrap text-[14px] font-semibold tabular-nums text-ink-900 dark:text-ink-50">{fullClock(row.start)}</span>
      <span className="min-w-0 flex-1 pl-4">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[17px] font-medium leading-snug tracking-[-0.01em] text-ink-900 underline-offset-4 group-hover:underline group-focus-visible:underline dark:text-ink-50">{row.title}</span>
          {!two && soon}
        </span>
        {two && (
          <span className="flex min-w-0 items-baseline gap-1.5 text-[13px] leading-tight text-ink-800 dark:text-ink-200">
            {soon}
            <span className="truncate">{[row.end != null && row.end !== row.start ? `Until ${fullClock(row.end)}` : "", row.isEvent ? row.calendar : ""].filter(Boolean).join(", ")}</span>
          </span>
        )}
      </span>
    </button>
  );
}

/** What is written at no particular hour, said once at the top. */
function AllDay({ rows }) {
  if (!rows.length) return null;
  return (
    <p className="absolute left-[var(--gutter)] right-4 top-1 truncate text-[13px] text-ink-700 dark:text-ink-200" title={rows.map((row) => row.title).join(", ")}>
      <span className="font-semibold">All day</span> {rows.map((row) => row.title).join(", ")}
    </p>
  );
}

/** The room a day with these rows wants, for a strip with no height of its own. */
export const stripHeight = (rows) => Math.max(240, 78 + rows.filter((row) => row.start != null).length * 52);

/**
 * Another day drawn as Today's is, for looking ahead (camp's tomorrow): its
 * own sky, with each thing at its hour. No sun to hold and no now.
 *
 * @param {{ rows: any[], day: Date, height: number, onOpen: (task: any) => void }} props
 */
export function DayStrip({ rows, day, height, onOpen }) {
  const timed = rows.filter((row) => row.start != null);
  const allDay = rows.filter((row) => row.start == null);
  const sun = sunTimes(day);
  const span = daySpan(timed, sun.always ? 720 : sun.sunrise + 60, sun);
  const listTop = TOP + (allDay.length ? 22 : 0);
  const bottom = height - 10;
  const { shown, hidden } = fitRows(timed, 0, Math.max(1, Math.floor((bottom - listTop - 18) / 48)));
  const end = bottom - (hidden ? 18 : 0);
  const y = (at) => listTop + ((at - span.from) * (end - listTop)) / (span.to - span.from);
  const places = spread(shown.map((row) => y(row.start) - 11), shown.map(() => 48), listTop, end);
  const stops = dayStops(sun, true);
  const wordsAt = (at) => (isPale(colorAt(stops, at)) ? "" : "dark");

  return (
    <div className="relative overflow-hidden [--gutter:0.9rem]" style={{ height, background: dayGradient({ from: span.from, to: span.to, sun, dark: true }) }} data-testid="day-strip">
      <AllDay rows={allDay} />
      {timed.length > 0 && <span aria-hidden="true" className="absolute left-[calc(var(--gutter)+5.6rem)] w-px bg-white/25" style={{ top: listTop, height: end - listTop }} />}
      {shown.map((row) => row.end != null && <DaySpan key={row.id} row={row} top={y(row.start)} height={y(Math.min(row.end, span.to)) - y(row.start)} />)}
      <ol>
        {shown.map((row, i) => (
          <li key={row.id} className={cn("absolute inset-x-0 h-12", wordsAt(row.start))} style={{ top: places[i] }}>
            <DayRow row={row} two onOpen={onOpen} />
          </li>
        ))}
      </ol>
      {hidden > 0 && <p className="absolute bottom-1 right-4 text-xs text-ink-200">and {hidden} more</p>}
      {!timed.length && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center text-[15px] text-ink-100">{allDay.length ? "Nothing at a set hour." : "Nothing on the clock yet."}</p>}
    </div>
  );
}

/**
 * @param {{
 *   rows: any[], done: number, onOpen: (task: any) => void,
 *   carried?: { task: any, minute: number | null } | null,   // a row being carried (hooks/useDragToHours.js)
 *   minuteRef?: { current: ((x: number, y: number) => number | null) | null },  // which quarter hour is under a point
 * }} props
 */
export default function DayColumn({ rows, done, onOpen, carried = null, minuteRef }) {
  const [ref, { height }] = useSize();
  const { minutes, real, held, sun, up } = useSky();
  const { isDark } = useTheme();

  const timed = rows.filter((row) => row.start != null);
  const allDay = rows.filter((row) => row.start == null);
  const span = daySpan(timed, real, sun);
  const bottom = height - FOOT;
  const long = bottom - TOP;
  const pace = long / (span.to - span.from);
  // How far the night has been drawn into the picture by the sun being taken there.
  const shift = held ? windowShift(minutes, span, MARGIN) : 0;
  const y = (at) => TOP + (at - span.from) * pace;
  // By the clock, not by where the sun is held.
  const nextStart = Math.min(...timed.filter((row) => row.start > real).map((row) => row.start));
  const soon = (row) => (row.start === nextStart && nextStart - real <= SOON ? nextStart - real : undefined);
  const minuteAt = (place) => span.from + shift + (place - TOP) / pace;

  // Two lines each while there is room, one when the day is full.
  const listTop = TOP + (allDay.length ? 30 : 0);
  const space = bottom - listTop;
  const roomy = (timed.length + 1) * 48 <= space;
  const tall = roomy ? 48 : 30;
  // An event always says its calendar under it, so it doesn't pass for a task.
  const two = (row) => roomy || (row.isEvent && !!row.calendar);
  const extra = timed.filter(two).length * (48 - tall);
  // Rows go by the real time, and make room for its mark: what is held goes over them, and moves none.
  const { shown, hidden } = fitRows(timed, real, Math.max(1, Math.floor((space - extra) / tall) - 2));
  const list = [...shown, { ...NOW, start: Math.max(span.from, Math.min(span.to, real)) }].sort((a, b) => a.start - b.start || (a.now ? 1 : -1));
  const places = height ? spread(list.map((row) => y(row.start) - 11), list.map((row) => (row.now ? 34 : two(row) ? 48 : 30)), listTop, bottom - 6) : [];
  const sunAt = held ? Math.max(TOP + 18, Math.min(bottom - 16, y(minutes - shift) + 6)) : (places[list.findIndex((row) => row.now)] ?? 0) + 17;
  const stars = useMemo(() => (sun.always ? [] : NIGHT_STARS.filter((star) => star.at < sun.dawn - 40 || star.at > sun.dusk + 40)), [sun]);

  const stops = dayStops(sun, isDark);
  const wordsAt = (place) => (isPale(colorAt(stops, minuteAt(place))) ? "" : "dark");

  if (minuteRef) {
    minuteRef.current = (x, at) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box?.height || x < box.left || x > box.right || at < box.top || at > box.top + bottom) return null;
      return Math.max(0, Math.min(1440 - 15, Math.round(minuteAt(at - box.top) / 15) * 15));
    };
  }
  const dropAt = carried?.minute ?? null;

  return (
    <Picture label="Your day, hour by hour">
      <div ref={ref} className="absolute inset-0" data-testid="day-column">
        {height > 0 && (
          <>
            <div className="absolute inset-0" style={{ background: dayGradient({ from: span.from + shift, to: span.to + shift, sun, dark: isDark }), height: bottom + 40 }} />
            {stars.map((star) => {
              const top = y(star.at - shift);
              return top > 0 && top < bottom + 40 && <span key={star.at} aria-hidden="true" className="absolute rounded-full bg-white" style={{ left: `${star.x}%`, top, width: star.size, height: star.size, opacity: star.o }} />;
            })}
            {/* Out of the sky the name is written on, into the day. */}
            <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[var(--sky-top)] to-transparent" />

            <AllDay rows={allDay} />

            {/* The line of the day, thicker where something is on. */}
            <div className="absolute left-[calc(var(--gutter)+5.6rem)]" style={{ top: listTop, height: bottom - listTop }}>
              <span className="absolute inset-y-0 w-px bg-ink-900/25" />
            </div>
            <div className="absolute inset-0" style={shift ? { transform: `translateY(${-shift * pace}px)` } : undefined}>
            {shown.map((row) => row.end != null && <DaySpan key={row.id} row={row} top={y(row.start)} height={y(Math.min(row.end, span.to)) - y(row.start)} />)}

            <ol className="absolute inset-0">
              {list.map((row, i) => {
                const top = places[i];
                const over = !row.now && (row.end ?? row.start) < minutes;
                if (row.now) {
                  // While the sun is held its hour is said beside it.
                  return !held && (
                    <li key="now" className={cn("absolute inset-x-0 flex h-[34px] items-center", wordsAt(top + 12))} style={{ top }} data-testid="day-now">
                      <span className="w-[calc(var(--gutter)+5.6rem)] whitespace-nowrap pl-[var(--gutter)] text-[14px] font-semibold tabular-nums text-ink-900 dark:text-ink-50">{fullClock(minutes)}</span>
                      <span aria-hidden="true" className="ml-8 mr-4 h-0 flex-1 border-t-2 border-dotted border-ink-900/50 dark:border-ink-50/50" />
                    </li>
                  );
                }
                return (
                  <li key={row.id} className={cn("absolute inset-x-0", wordsAt(top + 12 - shift * pace))} style={{ top, height: two(row) ? 48 : 30, opacity: shift < 0 || !shift ? undefined : Math.max(0, Math.min(1, (top - shift * pace) / 40)) }}>
                    <DayRow row={row} two={two(row)} className={over && "opacity-60"} onOpen={onOpen} inMinutes={soon(row)} />
                  </li>
                );
              })}
            </ol>
            </div>
            {/* Where a carried row would land. */}
            {dropAt != null && (
              <div aria-hidden="true" data-testid="day-drop" className={cn("pointer-events-none absolute inset-x-0", wordsAt(y(dropAt - shift)))} style={{ top: y(dropAt - shift) }}>
                <span className="absolute inset-x-3 top-0 border-t-2 border-sun-500" />
                <span className="absolute left-[var(--gutter)] top-0 max-w-[calc(100%-var(--gutter)-1rem)] -translate-y-1/2 truncate rounded-full bg-sun-400 px-2.5 py-0.5 text-[13px] font-semibold tabular-nums text-ink-950">{fullClock(dropAt)} {carried?.task.title}</span>
              </div>
            )}
            {/* Not in the list: there it would change places with what it passes, and be dropped. */}
            <SkyBody up={up} moon={moonOver(minutes, sun)} size={26} glow={0.8} style={{ left: "calc(var(--gutter) + 5.6rem)", top: sunAt }} />
            <HoldSun
              x="calc(var(--gutter) + 5.6rem)"
              y={sunAt}
              size={34}
              within={ref}
              take={(minute, from) => {
                const grip = from.y - sunAt;
                const box = ref.current.getBoundingClientRect();
                const column = { height: long, span, above: Math.min(130, Math.max(50, box.top + TOP - 6)), below: Math.min(150, Math.max(60, window.innerHeight - box.top - bottom - 12)) };
                return (to) => columnMinute(to.y - grip - TOP - 6, column);
              }}
              says={onAt(timed, minutes)}
            />
            {hidden > 0 && !shift && (
              <p className={cn("absolute right-4 text-xs text-ink-800 dark:text-ink-200", wordsAt(bottom - 20))} style={{ top: bottom - 22 }}>
                and {hidden} more
              </p>
            )}
          </>
        )}
        <div className="absolute inset-x-0 bottom-0" style={{ height: FOOT }}>
          <Hills hills={FOOT_HILLS} height={FOOT} width={560} />
          <VillageRow lights={done} className="absolute inset-0" />
        </div>
      </div>
    </Picture>
  );
}
