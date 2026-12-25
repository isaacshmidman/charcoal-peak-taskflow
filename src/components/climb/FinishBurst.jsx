// @ts-nocheck
/**
 * @file "+60 m", rising from whatever was just ticked, on any page. And
 * when that was the last thing on today's mountain, a banner from the top
 * of it with a way to go and see the view. (On the climb's own page the
 * mountain does the celebrating.)
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { inMetres } from "@/lib/climb/metres";
import { ClearButton } from "@/components/ui/clear-button";
import { partOf, TOP_PATH } from "@/lib/world/parts";
import { HikerMark } from "./Profile";

const COLOURS = ["#ffc02e", "#e2521f", "#ffffff", "#4f9bd9", "#6cc28a"];

/** Where they rise from: the press, kept on the screen. */
const placeOf = (burst) => [Math.max(56, Math.min(window.innerWidth - 56, burst.x)), Math.max(72, burst.y)];

export default function FinishBurst({ burst, onGone }) {
  const still = useReducedMotion();
  const { pathname, search } = useLocation();
  const [banner, setBanner] = useState(null);
  // Once they have been read, the metres go to the climber in the navigation, who is that much higher.
  const [home, setHome] = useState(null);

  useEffect(() => {
    if (!burst) return undefined;
    if (burst.top && partOf(new URLSearchParams(search)).part !== "climb") setBanner(burst);
    setHome(null);
    const off = setTimeout(() => {
      const climber = still ? null : document.querySelector("[data-testid=nav-climb], [data-testid=tab-climb]");
      const box = climber?.getBoundingClientRect();
      if (!box?.width) return;
      const [left, top] = placeOf(burst);
      setHome({ x: box.left + Math.min(26, box.width / 2) - left, y: box.top + box.height / 2 - top - 14 });
      setTimeout(() => climber.animate?.([{ transform: "none" }, { transform: "scale(1.16) translateY(-3px)" }, { transform: "none" }], { duration: 420, easing: "ease-out" }), 430);
    }, 950);
    const timer = setTimeout(onGone, 1450);
    return () => { clearTimeout(off); clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burst?.key]);
  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), 12_000);
    return () => clearTimeout(timer);
  }, [banner]);
  useEffect(() => { setBanner(null); }, [pathname]);

  const flags = useMemo(
    () => (burst ? Array.from({ length: 12 }, (_, i) => {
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
            className="pointer-events-none fixed z-[70]"
            style={{ left: placeOf(burst)[0], top: placeOf(burst)[1] }}
            initial={still ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.6 }}
            animate={still ? { opacity: 1 } : home ? { opacity: 0.9, x: home.x, y: home.y, scale: 0.4 } : { opacity: 1, y: -46, scale: 1 }}
            exit={home ? { opacity: 0 } : { opacity: 0, y: still ? 0 : -78 }}
            transition={home ? { duration: 0.46, ease: [0.5, 0, 0.8, 0.4] } : { type: "spring", stiffness: 260, damping: 18 }}
          >
            {!still && flags.map((flag, i) => (
              <motion.svg
                key={i}
                viewBox="0 0 12 12"
                className="absolute left-0 top-4 h-2.5 w-2.5"
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                animate={{ x: flag.x, y: [0, flag.y, flag.y + 46], opacity: [1, 1, 0], rotate: flag.turn }}
                transition={{ duration: 1.1, ease: "easeOut" }}
              >
                <path d="M1 1 11 6 1 11z" fill={flag.colour} />
              </motion.svg>
            ))}
            <span className="block -translate-x-1/2 whitespace-nowrap rounded-full bg-sun-400 px-3.5 py-1 text-[17px] font-bold tabular-nums tracking-[-0.02em] text-ink-950">
              +{inMetres(burst.metres)}
            </span>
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
