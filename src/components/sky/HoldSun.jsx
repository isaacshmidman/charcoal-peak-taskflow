// @ts-check
/**
 * @file The sun (or the moon) in the picture of a day, to take hold of.
 * Drag it and the day goes with it: the light of the whole site, the
 * theme if it goes with the day, and what is on at that hour. Let go and
 * it runs back to now. With the keyboard the arrows move it, a quarter of
 * an hour at a time, and Escape lets go.
 */
import { useEffect, useRef, useState } from "react";
import { holdSky, letSkyGo, useSky } from "@/hooks/useSky";
import { fullClock } from "@/lib/day-picture";
import { DAY_MINUTES } from "@/lib/sun";
import { cn } from "@/lib/utils";

const KEY = "sunHeld";
const everHeld = () => { try { return localStorage.getItem(KEY) === "true"; } catch { return true; } };

/**
 * @param {{
 *   x: number | string, y: number, size: number, says: string,
 *   minuteAt: (point: { x: number, y: number }) => number, within: import("react").RefObject<HTMLElement | null>,
 *   hint?: boolean, words?: "left" | "right", onHold?: (holding: boolean) => void, className?: string, children?: import("react").ReactNode,
 * }} props
 *   `x`, `y`: its middle. `minuteAt`: the minute at a point of `within`, in pixels.
 *   `says`: what is on at the minute it is at. `hint`: say over it that it can be dragged, until it has been.
 */
export default function HoldSun({ x, y, size, says, minuteAt, within, hint = false, words = "right", onHold, className, children }) {
  const { minutes, held, opening, up } = useSky();
  const [holding, setHolding] = useState(false);
  const [told, setTold] = useState(everHeld);
  const grip = useRef({ x: 0, y: 0 });
  const mine = useRef(false);

  const hold = (/** @type {boolean} */ next) => {
    if (mine.current === next) return;
    mine.current = next;
    setHolding(next);
    onHold?.(next);
    if (next && !told) {
      setTold(true);
      try { localStorage.setItem(KEY, "true"); } catch { /* it is said again next time */ }
    }
  };
  const drop = () => { if (mine.current) { hold(false); letSkyGo(); } };

  // The page is left, or the window is, with the sun still in the hand.
  useEffect(() => {
    if (!holding) return undefined;
    window.addEventListener("blur", drop);
    return () => window.removeEventListener("blur", drop);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);
  useEffect(() => () => letSkyGo({ at: "once" }), []);

  const point = (/** @type {{ clientX: number, clientY: number }} */ e) => {
    const box = within.current?.getBoundingClientRect();
    return box ? { x: e.clientX - box.left, y: e.clientY - box.top } : null;
  };
  const room = Math.max(44, size);
  const when = fullClock(minutes);

  return (
    <div className={cn("absolute", holding || held ? "z-20" : "z-[9]", className)} style={{ left: x, top: y }}>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Hold the sun and look through the day"
        aria-valuemin={0}
        aria-valuemax={DAY_MINUTES - 1}
        aria-valuenow={minutes}
        aria-valuetext={`${when}. ${says}`}
        title={`Drag the ${up ? "sun" : "moon"} through the day`}
        data-testid="hold-sun"
        data-holding={holding || undefined}
        className="group/sun absolute -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sun-400 focus-visible:ring-offset-2 data-[holding]:cursor-grabbing"
        style={{ width: room, height: room }}
        onPointerDown={(e) => {
          if (e.button) return;
          const at = point(e);
          if (!at) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          // Held where it was taken, so it doesn't jump to the finger.
          const middle = e.currentTarget.getBoundingClientRect();
          grip.current = { x: e.clientX - (middle.left + middle.width / 2), y: e.clientY - (middle.top + middle.height / 2) };
          hold(true);
          holdSky(minutes);
        }}
        onPointerMove={(e) => {
          if (!mine.current) return;
          const at = point(e);
          if (at) holdSky(minuteAt({ x: at.x - grip.current.x, y: at.y - grip.current.y }));
        }}
        onPointerUp={drop}
        onPointerCancel={drop}
        onLostPointerCapture={drop}
        onBlur={drop}
        onKeyDown={(e) => {
          const step = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key];
          if (step) {
            e.preventDefault();
            hold(true);
            holdSky((Math.round(minutes / 15) * 15) + step);
          } else if (e.key === "Escape" && mine.current) {
            e.preventDefault();
            drop();
          }
        }}
      >
        {/* A ring that opens under the pointer: it can be taken hold of. */}
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-ink-900/0 transition-[transform,border-color] duration-200 group-hover/sun:scale-[1.22] group-hover/sun:border-ink-900/40 group-data-[holding]/sun:scale-[1.34] group-data-[holding]/sun:border-ink-900/60 motion-reduce:transition-none dark:group-hover/sun:border-ink-50/50 dark:group-data-[holding]/sun:border-ink-50/70" />
        {children}
      </div>
      {(holding || held) ? (
        <p
          aria-hidden="true"
          data-testid="sun-says"
          className={cn("pointer-events-none absolute w-max max-w-[min(15rem,56vw)] -translate-y-1/2 rounded-[1.1rem] bg-[var(--hill-5)] px-3.5 py-2 leading-tight text-white shadow-pop", words === "left" ? "text-right" : "")}
          style={words === "left" ? { right: room / 2 + 14 } : { left: room / 2 + 14 }}
        >
          <span className="block text-[17px] font-semibold tabular-nums tracking-[-0.015em]">{when}</span>
          {!opening && <span className="line-clamp-2 text-[13px] text-white/80">{says}</span>}
        </p>
      ) : hint && !told ? (
        <p aria-hidden="true" className="pointer-events-none absolute w-max -translate-x-1/2 text-[13px] leading-none text-ink-800 dark:text-ink-200" style={{ bottom: size / 2 + 9 }}>
          Drag the {up ? "sun" : "moon"}
        </p>
      ) : null}
    </div>
  );
}
