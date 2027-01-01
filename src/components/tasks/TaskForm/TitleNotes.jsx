// @ts-check
/**
 * @file What the form says under a task's title: what is still missing, or
 * what it can offer (a day read from the words, several tasks from pasted
 * lines, the task that already has this name), or a hint. A new task keeps
 * the space even when it is empty, so nothing under it moves.
 */
import { cn } from "@/lib/utils";

const offerClass = "rounded-md bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-800 hover:bg-ink-200 dark:bg-night-raised dark:text-ink-100 dark:hover:bg-night-high";
const linkClass = "font-medium text-ink-800 underline underline-offset-2 dark:text-ink-100";

/**
 * @param {{
 *   reserve: boolean,
 *   missing?: string,
 *   offer?: string, onTake?: () => void,
 *   lines?: number, onMakeLines?: () => void,
 *   twin?: string, onOpenTwin?: () => void,
 *   hint?: boolean,
 * }} props
 */
export default function TitleNotes({ reserve, missing, offer, onTake, lines = 0, onMakeLines, twin, onOpenTwin, hint }) {
  const offering = !!(offer || lines || twin);
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dark:text-ink-400", reserve ? "mt-1 min-h-6" : missing && "mt-1")}>
      {missing ? (
        <p role="alert" className="text-red-600 dark:text-red-400">{missing}</p>
      ) : (
        <>
          {/* mousedown is stopped so the caret stays in the title. */}
          {offer && (
            <button type="button" className={offerClass} onMouseDown={(e) => e.preventDefault()} onClick={onTake} data-testid="title-offer">
              {offer}
            </button>
          )}
          {lines > 1 && (
            <button type="button" className={offerClass} onMouseDown={(e) => e.preventDefault()} onClick={onMakeLines}>
              Make {lines} tasks
            </button>
          )}
          {twin && (
            <p>
              You have one like this, {twin}.{" "}
              <button type="button" className={linkClass} onClick={onOpenTwin}>Open</button>
            </p>
          )}
          {hint && !offering && <p className="text-ink-400 dark:text-ink-500"># adds a tag, ! a priority</p>}
        </>
      )}
    </div>
  );
}
