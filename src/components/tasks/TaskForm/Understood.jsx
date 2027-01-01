// @ts-check
/**
 * @file What has been understood from a title's words, in one quiet line
 * under it: a day, a time, a repeat, tags, a flag. Pressing one turns it
 * back into plain words.
 */
import { X } from "lucide-react";
import Flag from "@/components/tasks/Flag";
import { cn } from "@/lib/utils";
import { keepCaret } from "./keep-caret.js";

/**
 * @typedef {{ key: string, label: string, priority?: any, press: () => void }} Said
 * @param {{ said: Said[], className?: string }} props
 */
export default function Understood({ said, className }) {
  if (!said.length) return null;
  return (
    <div role="group" aria-label="Read from the title" data-testid="title-understood" onMouseDown={keepCaret} className={cn("flex min-h-6 flex-wrap items-center gap-1.5", className)}>
      {said.map((piece) => (
        <button
          key={piece.key}
          type="button"
          onClick={piece.press}
          title="Keep as plain words"
          className="relative inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-ink-100 py-0.5 pl-2 pr-1.5 text-xs font-medium text-ink-800 after:absolute after:-inset-y-2 after:inset-x-0 hover:bg-ink-200 dark:bg-night-raised dark:text-ink-100 dark:hover:bg-night-high"
        >
          {piece.priority && <Flag silent priority={piece.priority} />}
          <span dir="auto" className="truncate">{piece.label}</span>
          <X aria-hidden="true" className="h-3 w-3 shrink-0 text-ink-400 dark:text-ink-500" />
          <span className="sr-only">, keep as plain words</span>
        </button>
      ))}
    </div>
  );
}
