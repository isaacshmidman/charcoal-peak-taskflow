// @ts-check
/**
 * @file The air over the pages (engine: climb/engine/air.js), for as long
 * as it is wanted (Settings → Appearance) and movement is. It keeps to the
 * picture: over the whole of a page that is all picture, and only over
 * the part beside a page of paper.
 */
import { lazy, Suspense, useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";
import { airShown, subscribeToAirShown } from "@/lib/climb/shown";
import { cn } from "@/lib/utils";

const AirCanvas = lazy(() => import("./AirCanvas"));

/** @param {{ beside: boolean }} props  `beside`: the page is paper, with the picture beside it */
export default function Air({ beside }) {
  const shown = useSyncExternalStore(subscribeToAirShown, airShown, airShown);
  const still = useReducedMotion();
  if (!shown || still) return null;
  return (
    <div aria-hidden="true" data-testid="air" className={cn("pointer-events-none fixed inset-y-0 left-0 z-[6] overflow-hidden", beside ? "hidden w-[var(--picture)] lg:block" : "right-0")}>
      <Suspense fallback={null}><AirCanvas /></Suspense>
    </div>
  );
}
