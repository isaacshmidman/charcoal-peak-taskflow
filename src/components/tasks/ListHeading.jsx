// @ts-check
/**
 * @file A heading inside a list of tasks: its name and how many are under it.
 * Pressing it folds them away, or brings them back (not while searching, when
 * all are open). It stays at the top of the page while its tasks go by. A heading that stands for
 * one day (or for no date) has a plus that starts a task there.
 */
import { forwardRef } from "react";
import { motion } from "framer-motion";
import { ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { rowLeaves, rowStays } from "@/components/tasks/TaskCard/rowLeave";

/**
 * @type {React.ForwardRefExoticComponent<{
 *   label: string, count: number, folded: boolean,
 *   onFold?: () => void, onAdd?: () => void, addLabel?: string,
 * } & React.RefAttributes<HTMLHeadingElement>>}
 */
const ListHeading = forwardRef(function ListHeading({ label, count, folded, onFold, onAdd, addLabel }, ref) {
  return (
    // With its last row gone it leaves as a row does.
    <motion.h2 ref={ref} initial={false} animate={{ opacity: rowStays.opacity, height: rowStays.height }} exit={rowLeaves()} className="sticky top-[var(--stick-top,var(--header-height))] z-20 flex items-end gap-1 !border-t-0 bg-surface-page px-1 pb-0.5 pt-3 text-[13px] font-medium text-ink-500 dark:text-ink-400">
      <button
        type="button"
        aria-expanded={!folded}
        aria-disabled={!onFold || undefined}
        onClick={onFold}
        className={cn("flex min-h-8 min-w-0 items-center gap-1.5 rounded pr-2 text-left [@media(pointer:coarse)]:min-h-11", onFold ? "hover:text-ink-900 dark:hover:text-ink-100" : "cursor-default")}
      >
        <span className="truncate">{label}</span>
        <span className="font-normal tabular-nums">{count}</span>
        {onFold && <ChevronRight aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none", !folded && "rotate-90")} />}
      </button>
      {onAdd && (
        <button
          type="button"
          aria-label={addLabel}
          title={addLabel}
          onClick={onAdd}
          className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-selected hover:text-ink-900 dark:hover:text-ink-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </motion.h2>
  );
});

export default ListHeading;
