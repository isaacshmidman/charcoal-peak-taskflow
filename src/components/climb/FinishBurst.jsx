// @ts-nocheck
/**
 * @file "+60 m", floating up small beside whatever was just ticked, over its
 * own row only. On a phone it stands at the row's end, over the date, which
 * is done with, so the title can be read. And when that was the last thing on today's mountain, a
 * banner from the top of it with a way to go and see the view. (On the
 * climb's own page the mountain does the celebrating.)
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { inMetres } from "@/lib/climb/metres";
import { ClearButton } from "@/components/ui/clear-button";
import { partOf, TOP_PATH } from "@/lib/world/parts";
import { HikerMark } from "./Profile";

const COLOURS = ["#ffc02e", "#e2521f", "#ffffff", "#4f9bd9", "#6cc28a"];

/** About as wide as the metres are drawn, with their gap. */
const ROOM = 62;
/** Narrower than this is a phone, as the stylesheet's sm: has it. */
const PHONE = 640;

/**
 * Beside the box and level with its middle: before it, where the words aren't,
 * and after it where there is no room. On a phone there are words on both
 * sides of the box, so it goes to the end of the row (`end`), and as wide as
 * the date it covers.
 * @param {{ left: number, right: number, top: number, height: number, end?: { right: number, middle: number, width: number } | null } | null} box
 */
export function beside(box) {
  if (!box) return { left: window.innerWidth / 2, top: window.innerHeight / 2 };
  if (box.end && window.innerWidth < PHONE) {
    return { right: Math.max(4, window.innerWidth - box.end.right), top: Math.max(8, box.end.middle - 9), minWidth: box.end.width, justifyContent: "center" };
  }
  const top = Math.max(8, box.top + box.height / 2 - 9);
  if (box.left >= ROOM) return { right: window.innerWidth - box.left + 6, top };
  return { left: Math.max(8, Math.min(window.innerWidth - 72, box.right + 6)), top };
}

export default function FinishBurst({ burst, onGone }) {
  const still = useReducedMotion();
  const { pathname, search } = useLocation();
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    if (!burst) return undefined;
    if (burst.top && partOf(new URLSearchParams(search)).part !== "climb") setBanner(burst);
    // The climber in the navigation is that much higher, and shows it without anything crossing the page.
    const climber = still ? null : document.querySelector("[data-testid=nav-climb], [data-testid=tab-climb]");
    climber?.animate?.([{ transform: "none" }, { transform: "scale(1.16) translateY(-3px)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
    const timer = setTimeout(onGone, 900);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burst?.key]);
  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), 12_000);
    return () => clearTimeout(timer);
  }, [banner]);
  useEffect(() => { setBanner(null); }, [pathname]);

  // Little flags fly for the last one of the day only: an everyday tick stays calm.
  const flags = useMemo(
    () => (burst?.top ? Array.from({ length: 12 }, (_, i) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const far = 40 + Math.random() * 60;
      return { x: Math.cos(angle) * far, y: Math.sin(angle) * far, turn: Math.random() * 360, colour: COLOURS[i % COLOURS.length] };
    }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst?.key],
  );

  return (
    <>
      <AnimatePresence>
        {burst && (
          <motion.div
            key={burst.key}
            aria-hidden="true"
            data-testid="metres-burst"
            className="pointer-events-none fixed z-[70] flex h-[18px] items-center whitespace-nowrap rounded-full bg-sun-400 px-2 text-xs font-bold tabular-nums text-ink-950"
            style={beside(burst.box)}
            initial={still ? { opacity: 0 } : { opacity: 0, y: 4 }}
            // Over the date it settles on it, or the date would show under it.
            animate={still ? { opacity: 1 } : { opacity: 1, y: burst.box?.end && window.innerWidth < PHONE ? 0 : -5 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
          >
            {!still && flags.map((flag, i) => (
              <motion.svg
                key={i}
                viewBox="0 0 12 12"
                className="absolute left-1/2 top-1 h-2.5 w-2.5"
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                animate={{ x: flag.x, y: [0, flag.y, flag.y + 46], opacity: [1, 1, 0], rotate: flag.turn }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              >
                <path d="M1 1 11 6 1 11z" fill={flag.colour} />
              </motion.svg>
            ))}
            +{inMetres(burst.metres)}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {banner && (
          <motion.div
            role="status"
            data-testid="summit-banner"
            className="dark fixed inset-x-3 bottom-[96px] z-[60] mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-[1.6rem] bg-[var(--hill-5)] py-3 pl-4 pr-2 text-ink-50 shadow-pop sm:bottom-6"
            initial={still ? { opacity: 0 } : { opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: still ? 0 : 40 }}
            transition={{ type: "spring", stiffness: 210, damping: 22 }}
          >
            <HikerMark cheer className="h-11 w-11 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold tracking-[-0.015em]">You climbed {banner.name}</p>
              <p className="text-sm text-ink-300">{inMetres(banner.climbed)}, all of today done.</p>
            </div>
            <Link to={TOP_PATH} className="shrink-0 rounded-full bg-sun-400 px-4 py-2 text-sm font-semibold text-ink-950 outline-none focus-visible:ring-2 focus-visible:ring-white">See the view</Link>
            <ClearButton label="Close" className="dark:text-ink-300" onClick={() => setBanner(null)} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
