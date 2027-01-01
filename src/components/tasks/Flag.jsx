// @ts-check
/**
 * @file A task's priority: a little flag in the priority's own colour,
 * after its title, like the one at the top of the mountain. A gray
 * priority (the plain one) is only the flag's outline.
 */
import { cn } from "@/lib/utils";
import { colorFlag } from "@/lib/colors";
import { Found } from "@/components/search/Found";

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

/**
 * A title that can run to a second line, with its flag after it. The flag
 * stays with the last word, so it never starts a line alone. (A very long
 * last word, such as a link, still has to be free to break.)
 * @param {{ title: string, priority?: { name?: string, color?: string } | null, silent?: boolean }} props
 */
export function FlaggedTitle({ title, priority, silent = false }) {
  if (!priority) return <Found text={title} />;
  const flag = <Flag priority={priority} className="ml-1.5" silent={silent} />;
  const at = title.lastIndexOf(" ") + 1;
  if (title.length - at > 18) return <><Found text={title} />{flag}</>;
  return <><Found text={title} to={at} /><span className="whitespace-nowrap"><Found text={title} from={at} />{flag}</span></>;
}
