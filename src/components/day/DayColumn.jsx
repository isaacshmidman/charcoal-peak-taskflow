// @ts-nocheck
/**
 * @file The picture beside Today: the day itself, from before sunrise at
 * the top to after dark at the bottom. The colours are the real sky's at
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
import { clock, daySpan, fitRows, fullClock, onAt, spread } from "@/lib/day-picture";
import { columnMinute, moonOver, windowShift } from "@/lib/day-path";
import { rng } from "@/lib/sky";
import { colorAt, dayGradient, dayStops, isPale } from "@/lib/sun";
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

export default function DayColumn({ rows, done, onOpen }) {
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

            {allDay.length > 0 && (
              <p className="absolute left-[var(--gutter)] right-4 top-1 truncate text-[13px] text-ink-700 dark:text-ink-200" title={allDay.map((row) => row.title).join(", ")}>
                <span className="font-semibold">All day</span> {allDay.map((row) => row.title).join(", ")}
              </p>
            )}

            {/* The line of the day, thicker where something is on. */}
            <div className="absolute left-[calc(var(--gutter)+4.4rem)]" style={{ top: listTop, height: bottom - listTop }}>
              <span className="absolute inset-y-0 w-px bg-ink-900/25" />
            </div>
            <div className="absolute inset-0" style={shift ? { transform: `translateY(${-shift * pace}px)` } : undefined}>
            {shown.map((row) => row.end != null && (
              <span
                key={row.id}
                aria-hidden="true"
                className="absolute left-[calc(var(--gutter)+4.4rem-2px)] w-[5px] rounded-full opacity-80"
                style={{ top: y(row.start), height: Math.max(8, y(Math.min(row.end, span.to)) - y(row.start)), background: row.isEvent && row.color ? row.color : "var(--hill-4)", boxShadow: "0 0 0 1.5px rgb(255 255 255 / .35)" }}
              />
            ))}

            <ol className="absolute inset-0">
              {list.map((row, i) => {
                const top = places[i];
                const over = !row.now && (row.end ?? row.start) < minutes;
                if (row.now) {
                  // While the sun is held its hour is said beside it.
                  return !held && (
                    <li key="now" className={cn("absolute inset-x-0 flex h-[34px] items-center", wordsAt(top + 12))} style={{ top }} data-testid="day-now">
                      <span className="w-[calc(var(--gutter)+4.4rem)] pl-[var(--gutter)] text-[15px] font-semibold tabular-nums text-ink-900 dark:text-ink-50">{clock(minutes)}</span>
                      <span aria-hidden="true" className="ml-8 mr-4 h-0 flex-1 border-t-2 border-dotted border-ink-900/50 dark:border-ink-50/50" />
                    </li>
                  );
                }
                return (
                  <li key={row.id} className={cn("absolute inset-x-0", wordsAt(top + 12 - shift * pace))} style={{ top, height: two(row) ? 48 : 30, opacity: shift < 0 || !shift ? undefined : Math.max(0, Math.min(1, (top - shift * pace) / 40)) }}>
                    <button
                      type="button"
                      onClick={() => onOpen(row.task)}
                      title={`${fullClock(row.start)} ${row.title}`}
                      data-testid={`day-row-${row.id}`}
                      className={cn(
                        "group flex w-full items-baseline pl-[var(--gutter)] pr-4 text-left outline-none",
                        over && "opacity-60",
                      )}
                    >
                      <span className="w-[4.4rem] shrink-0 text-[14px] font-semibold tabular-nums text-ink-900 dark:text-ink-50">{clock(row.start)}</span>
                      <span className="min-w-0 flex-1 pl-5">
                        <span className="block truncate text-[17px] font-medium leading-snug tracking-[-0.01em] text-ink-900 underline-offset-4 group-hover:underline group-focus-visible:underline dark:text-ink-50">{row.title}</span>
                        {two(row) && (
                          <span className="block truncate text-[13px] leading-tight text-ink-800 dark:text-ink-200">
                            {[row.end != null && row.end !== row.start ? `Until ${clock(row.end)}` : "", row.isEvent ? row.calendar : ""].filter(Boolean).join(", ")}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            </div>
            {/* Not in the list: there it would change places with what it passes, and be dropped. */}
            <SkyBody up={up} moon={moonOver(minutes, sun)} size={26} glow={0.8} style={{ left: "calc(var(--gutter) + 4.4rem)", top: sunAt }} />
            <HoldSun
              x="calc(var(--gutter) + 4.4rem)"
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
