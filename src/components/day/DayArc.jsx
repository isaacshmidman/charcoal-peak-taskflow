// @ts-nocheck
/**
 * @file The day as the arc the sun takes across the sky, left to right:
 * the sun where it is now (the moon once it has set), and a point for
 * each thing with a time, today's tasks and calendar events. On Home, and
 * small under Today's title on a phone. What is finished is filled with sun.
 * Names never lie on one another: one with no room shows its point alone,
 * and its name under the pointer or the keyboard (lib/day-picture.js).
 *
 * The sun can be dragged along it (sky/HoldSun.jsx). At sunset the moon
 * slides over it, and past either end of the arc it goes on down behind the
 * hills, through the night to midnight (lib/day-path.js).
 */
import { useMemo, useState } from "react";
import { useClimb } from "@/components/climb/ClimbContext";
import HoldSun from "@/components/sky/HoldSun";
import { SkyBody } from "@/components/sky/Scene";
import { useSize } from "@/hooks/useSize";
import { useSky } from "@/hooks/useSky";
import { dayPath, moonOver, takeAlong } from "@/lib/day-path";
import { withFinished } from "@/lib/arc-rows";
import { daySpan, fullClock, onAt, placeLabels } from "@/lib/day-picture";
import { cn } from "@/lib/utils";

/** The nearest two points can be, so each can still be pressed. */
const APART = 16;
/** Half the button round a point, and how wide a name asked for is. */
const HALF = 18;
const CHIP = 140;

/**
 * @param {{ rows: any[], onOpen: (task: any) => void, height: number, floor: number, names?: boolean, body?: number, className?: string }} props
 *   `names`: the title with each time; otherwise the time alone. `floor`:
 *   how far under it the land has to be gone behind, in pixels.
 */
export default function DayArc({ rows, onOpen, height, floor, names = false, body = 40, className }) {
  const [ref, { width }] = useSize();
  const { minutes, real, held, sun, up } = useSky();
  const [holding, setHolding] = useState(false);
  const climb = useClimb();
  const timed = useMemo(() => withFinished(rows, climb).filter((row) => row.start != null), [rows, climb]);
  // The arc is the day's own: it stays as it is while the sun is moved along it.
  const span = daySpan(timed, real, sun, { before: 20, after: 40 });

  const turn = names ? 24 : 10;
  const side = Math.max(Math.min(60, 20 + width * 0.03), body / 2 + turn + 8);
  const base = height - (names ? 26 : 14);
  const rise = base - (body * 0.9 + (names ? 34 : 14));
  const path = dayPath({ width, side, base, rise, floor: height + floor, turn, span });
  const along = path.along(minutes);
  const [sunX, sunY] = path.point(along);
  /** How far down an end it is, 0 on the arc. */
  const down = Math.max(0, -along, along - 1);
  const on = Math.max(0, Math.min(1, along));

  // Two at the same time would be one point on top of the other: the later moves along.
  let last = -Infinity;
  const points = timed.map((row) => {
    let at = path.point(path.along(row.start));
    const onArc = row.start >= span.from && row.start <= span.to;
    if (onArc && at[0] < last + APART) at = path.point(Math.min(1, (last + APART - path.ends[0]) / (path.ends[1] - path.ends[0] || 1)));
    if (onArc) [last] = at;
    const [x, y] = at;
    const over = (row.end ?? row.start) < minutes;
    const underSun = Math.abs(x - sunX) < body * 0.7 + (names ? 60 : 16) && Math.abs(x - sunX) < body;
    return { row, x, y, underSun, finished: Boolean(row.done || (row.isEvent && over)) };
  });
  const label = names ? { width: 134, height: 60 } : { width: 64, height: 15 };
  /** Points close in time lie partly on one another: a press takes the nearest. */
  const press = (event, row) => {
    const box = ref.current?.getBoundingClientRect();
    // From a name, or from the keyboard, it is that one.
    if (!box || !event.detail || event.target.closest('[data-testid="arc-name"]')) return onOpen(row.task);
    const far = (point) => Math.hypot(point.x - (event.clientX - box.left), point.y - (event.clientY - box.top));
    return onOpen(points.reduce((best, point) => (far(point) < far(best) ? point : best)).row.task);
  };
  const places = placeLabels(points.map(({ x, y, underSun }) => ({ x, y, drop: underSun ? body * 0.62 : undefined })), { width, label, lead: names ? 6 : null, over: names ? 18 : 10 });
  // "Drag the sun" goes over it, where no name has to be read through.
  const clearOver = !places.some((box) => box && box.right > sunX - 50 && box.left < sunX + 50 && box.bottom > sunY - body / 2 - 26 && box.top < sunY - body / 2);

  return (
    <div ref={ref} className={cn("relative max-sm:overflow-x-clip", className)} style={{ height }} data-testid="day-arc">
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true" className="pointer-events-none absolute inset-0 text-ink-900 dark:text-ink-50">
            <path d={path.line(0, on)} fill="none" stroke="currentColor" strokeWidth="2" opacity=".35" />
            <path d={path.line(on, 1)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0.1 7" strokeLinecap="round" opacity=".7" />
            {/* Where the day goes on, behind the hills: seen once the sun is in the hand. */}
            <path d={`${path.line(-1, 0, 16)}${path.line(1, 2, 16)}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0.1 7" strokeLinecap="round" className="transition-opacity duration-300 motion-reduce:transition-none" opacity={holding ? 0.5 : 0} />
          </svg>
          {/* The light over the ridge it goes behind. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-[50%]"
            style={{ left: sunX, top: height + floor * 0.3, width: body * 7, height: body * 3, opacity: Math.sin(Math.PI * Math.min(1, down * 1.1)) * 0.75, background: "radial-gradient(closest-side, var(--sky-glow), transparent)" }}
          />
          <SkyBody up={up} moon={moonOver(minutes, sun)} size={body} style={{ left: sunX, top: sunY }} />
          <HoldSun
            x={sunX}
            y={sunY}
            size={body}
            within={ref}
            take={(minute, from) => takeAlong(path, minute, from, { reach: names ? 170 : 120 })}
            says={onAt(timed.filter((row) => !row.done), minutes)}
            over={{ width, lowest: height + (names ? 0 : -14) }}
            gone={Math.max(0, Math.min(1, (down - 0.25) / 0.4))}
            hint={clearOver}
            onHold={setHolding}
          />
          {points.map(({ row, x, y, underSun, finished }, i) => {
            const place = places[i];
            // What it says is put away while the sun goes over it.
            const covered = held && place?.side === "under" && sunY > y - body * 0.2 && place.right > sunX - body * 0.7 && place.left < sunX + body * 0.7;
            const shown = place && !covered && !(underSun && (holding || place.side === "over")) ? place : null;
            // A name with no room comes up over its point when asked for.
            const chip = Math.max(0, Math.min(width - CHIP, x - CHIP / 2)) - (x - HALF);
            return (
              <button
                key={row.id}
                type="button"
                onClick={(event) => press(event, row)}
                title={shown ? `${fullClock(row.start)} ${row.title}` : undefined}
                aria-label={`${fullClock(row.start)}, ${row.title}${row.done ? ", done" : ""}`}
                data-testid={`arc-${row.id}`}
                data-finished={finished || undefined}
                className="group absolute z-10 h-9 w-9 -translate-x-1/2 -translate-y-1/2 outline-none hover:z-30 focus-visible:z-30"
                style={{ left: x, top: y }}
              >
                <span
                  className={cn(
                    "absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-sun-400 motion-reduce:transition-none",
                    finished ? "border-sun-600 bg-sun-400 dark:border-sun-300" : cn("border-ink-900 dark:border-ink-50", row.isEvent ? "bg-ink-900 dark:bg-ink-50" : "bg-white dark:bg-ink-900"),
                  )}
                />
                {shown ? (
                  <span
                    data-testid="arc-name"
                    className={cn(
                      "absolute flex flex-col leading-tight text-ink-900 dark:text-ink-50",
                      { left: "items-start text-left", center: "items-center text-center", right: "items-end text-right" }[shown.align],
                      finished && "opacity-65",
                    )}
                    style={{ left: shown.left - x + HALF, width: shown.right - shown.left, ...(shown.side === "under" ? { top: shown.top - y + HALF } : { bottom: y - shown.bottom + HALF }) }}
                  >
                    <span className={cn("font-semibold tabular-nums", names ? "text-[17px]" : "text-xs", "whitespace-nowrap")}>{fullClock(row.start)}</span>
                    {names && <span className="line-clamp-2 text-[14px] leading-snug group-hover:underline">{row.title}</span>}
                  </span>
                ) : (
                  <span
                    data-testid="arc-chip"
                    className="pointer-events-none invisible absolute bottom-8 flex flex-col items-center rounded-xl bg-white px-2.5 py-1.5 text-center leading-tight text-ink-900 shadow-pop group-hover:visible group-focus-visible:visible dark:bg-ink-900 dark:text-ink-50"
                    style={{ left: chip, width: CHIP }}
                  >
                    <span className="text-xs font-semibold tabular-nums">{fullClock(row.start)}</span>
                    <span className="line-clamp-2 text-[13px]">{row.title}</span>
                  </span>
                )}
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
