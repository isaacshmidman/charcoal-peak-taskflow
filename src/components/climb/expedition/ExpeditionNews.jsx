// @ts-nocheck
/**
 * @file A camp or the top of an expedition reached by ticking something on
 * another page: a flag comes down from the top of the screen and says so,
 * with a way to go and look. On the expedition's own page the mountain says it.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ClearButton } from "@/components/ui/clear-button";
import { useExpeditions } from "@/hooks/useExpeditions";
import { inMetres } from "@/lib/climb/metres";
import * as sound from "@/lib/climb/sound";
import MiniMountain from "./MiniMountain";
import { expeditionPath, partOf } from "@/lib/world/parts";

/** @param {{ justPressed: () => boolean }} props  `justPressed`: whether the person did something here a moment ago */
export default function ExpeditionNews({ justPressed }) {
  const still = useReducedMotion();
  const { pathname, search } = useLocation();
  const { all, ready } = useExpeditions();
  const before = useRef(null);
  const [news, setNews] = useState(null);

  useEffect(() => {
    const was = before.current;
    before.current = ready ? new Map(all.map((way) => [way.id, way])) : null;
    if (!was || !ready || !justPressed() || partOf(new URLSearchParams(window.location.search)).part === "way") return;
    // More of it done and no more to do: a step taken, not one thrown away.
    const got = all.find((way) => {
      const then = was.get(way.id);
      return then && way.at > then.at && way.total === then.total && !way.stored.reached && (way.atTop || way.camp > then.camp);
    });
    if (!got) return;
    if (got.atTop) sound.top();
    setNews({ way: got, top: got.atTop });
  }, [all, ready, justPressed]);

  useEffect(() => {
    if (!news) return undefined;
    const timer = setTimeout(() => setNews(null), 12_000);
    return () => clearTimeout(timer);
  }, [news]);
  useEffect(() => { setNews(null); }, [pathname, search]);

  return (
    <AnimatePresence>
      {news && (
        <motion.div
          role="status"
          data-testid="expedition-news"
          className="dark fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-[1.6rem] bg-[var(--hill-5)] py-3 pl-4 pr-2 text-ink-50 shadow-pop sm:top-[calc(var(--header-height)+0.25rem)]"
          initial={still ? { opacity: 0 } : { opacity: 0, y: -80, rotate: -2 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          exit={{ opacity: 0, y: still ? 0 : -60 }}
          transition={{ type: "spring", stiffness: 190, damping: 17 }}
        >
          <MiniMountain way={news.way} className="h-12 w-auto shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold tracking-[-0.015em]">{news.top ? `The top of ${news.way.name}!` : `Camp ${news.way.camp} on ${news.way.name}`}</p>
            <p className="text-sm text-ink-300">{news.top ? "Every step is done. The flag is yours to plant." : `${inMetres(news.way.up(news.way.at))} up, ${news.way.left} to go.`}</p>
          </div>
          <Link to={expeditionPath(news.way.name)} className="shrink-0 rounded-full bg-sun-400 px-4 py-2 text-sm font-semibold text-ink-950 outline-none focus-visible:ring-2 focus-visible:ring-white">{news.top ? "Plant it" : "Look"}</Link>
          <ClearButton label="Close" className="dark:text-ink-300" onClick={() => setNews(null)} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
