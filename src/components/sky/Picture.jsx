// @ts-check
/**
 * @file What a page puts on the picture beside it: Today's day, the path
 * up the tasks, Settings' own list. Only on a wide screen, where there is
 * a picture beside the page (elsewhere the page shows it another way).
 */
import { cn } from "@/lib/utils";

/** @param {{ children: import("react").ReactNode, className?: string, label?: string }} props */
export default function Picture({ children, className, label }) {
  return (
    <aside
      aria-label={label}
      className={cn("on-sky fixed bottom-0 left-0 top-[var(--header-height)] z-10 hidden w-[var(--picture)] overflow-hidden lg:block", className)}
    >
      {children}
    </aside>
  );
}
