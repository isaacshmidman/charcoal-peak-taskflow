/**
 * @file A small label under a picture in the navigation, saying what it is
 * and which key does the same. It appears after a third of a second, for
 * the pointer and the keyboard alike, and is for the eyes only: the button
 * keeps its own name. Once the button is pressed the label goes, so it isn't
 * in the way of what opened under it, and stays away until the pointer (or
 * the caret) has left.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * @param {{ label: string, keys?: string, end?: boolean, side?: "below" | "left", className?: string, children: import("react").ReactNode }} props
 *   `end`: lined up with the right edge, for what stands at the screen's edge.
 *   `side="left"`: beside the button, for one in a row that clips what hangs below
 */
export default function NavTip({ label, keys, end = false, side = "below", className, children }) {
  const [pressed, setPressed] = useState(false);
  return (
    <span
      className={cn("group/tip relative inline-flex shrink-0", className)}
      onPointerDownCapture={() => setPressed(true)}
      onClickCapture={() => setPressed(true)}
      onPointerLeave={() => setPressed(false)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(":hover")) setPressed(false); }}
    >
      {children}
      {!pressed && <span
        aria-hidden="true"
        data-testid="nav-tip"
        className={cn(
          "pointer-events-none invisible absolute transition-[opacity,visibility] duration-100 z-50 flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-ink-900 px-2 py-1 text-xs font-medium text-white opacity-0 dark:border dark:border-night-line-bold dark:bg-night-high",
          "group-hover/tip:visible group-hover/tip:opacity-100 group-hover/tip:[transition-delay:333ms] group-has-[:focus-visible]/tip:visible group-has-[:focus-visible]/tip:opacity-100 group-has-[:focus-visible]/tip:[transition-delay:333ms]",
          "group-has-[[data-state=open]]/tip:hidden [@media(hover:none)]:hidden",
          side === "left" ? "right-full top-1/2 mr-1.5 -translate-y-1/2" : cn("top-full mt-1.5", end ? "right-0" : "left-1/2 -translate-x-1/2"),
        )}
      >
        {label}
        {keys && <kbd className="rounded border border-white/25 px-1 font-sans text-[11px] text-ink-200">{keys}</kbd>}
      </span>}
    </span>
  );
}
