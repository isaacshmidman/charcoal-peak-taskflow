// @ts-nocheck
/**
 * @file The day as the arc the sun takes across the sky, left to right:
 * the sun where it is now (the moon once it has set), and a point for
 * each thing with a time, today's tasks and calendar events. On Home, and
 * small under Today's title on a phone.
 *
 * The sun can be dragged along it (sky/HoldSun.jsx). At sunset the moon
 * slides over it, and past either end of the arc it goes on down behind the
 * hills, through the night to midnight (lib/day-path.js).
 */
import { useMemo, useState } from "react";
import HoldSun from "@/components/sky/HoldSun";
import { SkyBody } from "@/components/sky/Scene";
import { useSize } from "@/hooks/useSize";
import { useSky } from "@/hooks/useSky";
import { dayPath, moonOver, takeAlong } from "@/lib/day-path";
import { clock, daySpan, fullClock, labelSides, onAt } from "@/lib/day-picture";
import { cn } from "@/lib/utils";

/**
 * @param {{ rows: any[], onOpen: (task: any) => void, height: number, floor: number, names?: boolean, body?: number, className?: string }} props
 *   `names`: the title with each time; otherwise the time alone. `floor`:
 *   how far under it the land has to be gone behind, in pixels.
 */
export default function DayArc({ rows, onOpen, height, floor, names = false, body = 40, className }) {
  const [ref, { width }] = useSize();
  const { minutes, real, held, sun, up } = useSky();
  const [holding, setHolding] = useState(false);
  const timed = useMemo(() => rows.filter((row) => row.start != null), [rows]);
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

  const points = timed.map((row) => ({ row, at: path.point(path.along(row.start)), over: (row.end ?? row.start) < minutes }));
  const labelWidth = names ? 148 : 50;
  // The sun has its own room: a label that would sit on it is left out.
  const sides = labelSides(points.map(({ at }) => at[0]), labelWidth);
  // "Drag the sun" goes over it, where no label has to be read through.
  const clearOver = !points.some(({ at: [x] }, i) => sides[i] === "over" && x > sunX - labelWidth - 40 && x < sunX + labelWidth + 40);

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
            says={onAt(timed, minutes)}
            over={{ width, lowest: height + (names ? 0 : -14) }}
            gone={Math.max(0, Math.min(1, (down - 0.25) / 0.4))}
            hint={clearOver}
            onHold={setHolding}
          />
          {points.map(({ row, at: [x, y], over }, i) => {
            const underSun = Math.abs(x - sunX) < body * 0.7 + (names ? 60 : 16) && Math.abs(x - sunX) < body;
            // What it says is put away while the sun goes over it.
            const covered = held && x + labelWidth > sunX - body * 0.7 && x - (names ? 20 : labelWidth / 2) < sunX + body * 0.7 && sides[i] === "under" && sunY > y - body * 0.2;
            const label = covered || (underSun && (holding || sides[i] === "over")) ? null : sides[i];
            const toRight = x > width - labelWidth * 0.6;
            const toLeft = x < labelWidth * 0.5;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => onOpen(row.task)}
                title={`${fullClock(row.start)} ${row.title}`}
                aria-label={`${fullClock(row.start)}, ${row.title}`}
                data-testid={`arc-${row.id}`}
                className="group absolute z-10 h-9 w-9 -translate-x-1/2 -translate-y-1/2 outline-none"
                style={{ left: x, top: y }}
              >
                <span
                  className={cn(
                    "absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-900 transition-transform group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-sun-400 motion-reduce:transition-none dark:border-ink-50",
                    row.isEvent || over ? "bg-ink-900 dark:bg-ink-50" : "bg-white dark:bg-ink-900",
                    over && "opacity-60",
                  )}
                />
                {label && (
                  <span
                    className={cn(
                      "absolute flex flex-col leading-tight text-ink-900 dark:text-ink-50",
                      label === "under" ? (underSun ? "top-[calc(50%+var(--clear))]" : "top-7") : names ? "bottom-9" : "bottom-7",
                      toRight ? "right-1 items-end text-right" : toLeft ? "left-1 items-start text-left" : names ? "left-3 items-start text-left" : "left-1/2 -translate-x-1/2 items-center",
                      over && "opacity-65",
                    )}
                    style={{ "--clear": `${body * 0.62}px`, width: names ? labelWidth - 14 : undefined }}
                  >
                    <span className={cn("font-semibold tabular-nums", names ? "text-[17px]" : "text-xs")}>{clock(row.start)}</span>
                    {names && <span className="line-clamp-2 text-[14px] leading-snug group-hover:underline">{row.title}</span>}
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
