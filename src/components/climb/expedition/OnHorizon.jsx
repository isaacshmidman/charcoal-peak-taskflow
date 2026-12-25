// @ts-nocheck
/**
 * @file The next expedition, on Home's horizon: its mountain behind the
 * near hills, with you as far up it as you are, and its name in the sky
 * beside it. Press it to go there. Nothing at all while there is none.
 */
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useClimb } from "@/components/climb/ClimbContext";
import { useExpeditions } from "@/hooks/useExpeditions";
import { timeLeft, whereabouts } from "@/lib/climb/expedition";
import { SHAPES } from "@/lib/climb/mountains";
import { cn } from "@/lib/utils";
import MiniMountain from "./MiniMountain";
import { expeditionPath } from "@/lib/world/parts";

/** The one to show: under way, and its summit day the nearest. */
export function useOnHorizon() {
  const { shown } = useClimb();
  const { all, ready } = useExpeditions();
  return (shown && ready && all.find((way) => !way.stored.reached)) || null;
}

/** @param {{ way: import("@/lib/climb/expedition").Way, phone?: boolean, className?: string, style?: import("react").CSSProperties }} props */
export default function OnHorizon({ way, phone = false, className, style }) {
  const still = useReducedMotion();
  const shape = SHAPES[way.index];
  // The box it is drawn in, at the size it stands there.
  const tall = Math.min(phone ? 82 : 176, (shape.h + 52) * (phone ? 0.5 : 0.86));
  const time = timeLeft(way);
  return (
    <motion.div
      className={cn("absolute bottom-full", className)}
      style={style}
      initial={still ? false : { y: 26, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.1 }}
    >
      <Link
        to={expeditionPath(way.name)}
        data-testid="on-horizon"
        aria-label={`${way.name}: ${whereabouts(way).toLowerCase()}${time ? `, ${time.toLowerCase()}` : ""}`}
        className="group relative block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MiniMountain way={way} style={{ height: tall }} className="w-auto transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none" />
        <span aria-hidden="true" className={cn("on-sky absolute block w-max", phone ? "bottom-full right-0 max-w-[8.5rem] text-right" : "left-[calc(50%+2.4rem)] top-0 max-w-[9.5rem] xl:max-w-[14rem]")}>
          <span className={cn("block truncate font-semibold tracking-[-0.015em] text-ink-900 group-hover:underline dark:text-ink-50", phone ? "text-sm leading-tight" : "text-[17px] leading-snug")}>{way.name}</span>
          <span className={cn("block truncate text-ink-700 dark:text-ink-300", phone ? "text-xs" : "text-sm")}>{time || whereabouts(way)}</span>
        </span>
      </Link>
    </motion.div>
  );
}
