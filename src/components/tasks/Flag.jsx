// @ts-check
/**
 * @file A task's priority: a little flag in the priority's own colour,
 * after its title, like the one at the top of the mountain. A gray
 * priority (the plain one) is only the flag's outline.
 */
import { cn } from "@/lib/utils";
import { colorFlag } from "@/lib/colors";

/** @param {{ priority?: { name?: string, color?: string } | null, className?: string, silent?: boolean }} props  `silent`: only the picture, where the priority is said beside it */
export default function Flag({ priority, className, silent = false }) {
  if (!priority) return null;
  const color = priority.color || "slate";
  const plain = color === "slate" || !colorFlag[color];
  return (
    <span className={cn("inline-block shrink-0", colorFlag[color] || colorFlag.slate, className)} title={priority.name} data-testid="priority-flag">
      <svg viewBox="0 0 12 15" width="11" height="14" aria-hidden="true" className="inline-block align-[-0.12em]">
        <path d="M1.5 14V1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M1.5 1.8 10.6 4.7 1.5 8z" fill={plain ? "none" : "currentColor"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      {!silent && priority.name && <span className="sr-only"> {priority.name} priority</span>}
    </span>
  );
}
