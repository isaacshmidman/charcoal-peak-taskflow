// @ts-check
/**
 * @file What the form says under a task's title: what is still missing, or
 * what it can offer (a day read from the words, several tasks from pasted
 * lines, the task that already has this name), or a hint. Beside the hills
 * (a wide screen) a new task keeps the space even when it is empty, so
 * nothing under it moves. On a phone nothing is held empty: the words slide
 * in over the sky of the hills under the title (`floating`).
 */
import { cn } from "@/lib/utils";

const offerClass = "rounded-md bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-800 hover:bg-ink-200 dark:bg-night-raised dark:text-ink-100 dark:hover:bg-night-high";
/** Over the sky each thing said stands on a chip of its own. */
const chipClass = "rounded-xl border border-border-hairline bg-surface-card px-3 py-1.5";
/** An offer there is its own chip, with more to press than it shows. */
const floatingOfferClass = cn(chipClass, "relative font-medium text-ink-800 after:absolute after:-inset-2 dark:text-ink-100");
const linkClass = "font-medium text-ink-800 underline underline-offset-2 dark:text-ink-100";

/**
 * @param {{
 *   reserve?: boolean,
 *   floating?: boolean,
 *   said?: string,           // what has just happened: "Added “Buy milk”."
 *   missing?: string,
 *   offer?: string, onTake?: () => void,
 *   lines?: number, onMakeLines?: () => void,
 *   twin?: string, onOpenTwin?: () => void,
 *   hint?: boolean,
 * }} props
 */
export default function TitleNotes({ reserve = false, floating = false, said = "", missing, offer, onTake, lines = 0, onMakeLines, twin, onOpenTwin, hint }) {
  const offering = !!(offer || lines > 1 || twin);
  const speaking = !!(missing || offering || hint || said);
  if (floating && !speaking) return null;
  const chip = floating ? chipClass : "";
  const offered = floating ? floatingOfferClass : offerClass;
  const words = (
    <>
      {missing ? (
        <p role="alert" className={cn(chip, "text-red-600 dark:text-red-400")}>{missing}</p>
      ) : (
        <>
          {/* mousedown is stopped so the caret stays in the title. */}
          {offer && (
            <button type="button" className={offered} onMouseDown={(e) => e.preventDefault()} onClick={onTake} data-testid="title-offer">
              {offer}
            </button>
          )}
          {lines > 1 && (
            <button type="button" className={offered} onMouseDown={(e) => e.preventDefault()} onClick={onMakeLines}>
              Make {lines} tasks
            </button>
          )}
          {twin && (
            <p className={chip}>
              You have one like this, {twin}.{" "}
              <button type="button" className={linkClass} onClick={onOpenTwin}>Open</button>
            </p>
          )}
          {hint && !offering && <p className={cn(chip, "text-ink-400 dark:text-ink-500")}># adds a tag, ! a priority</p>}
        </>
      )}
      {said && <p role="status" className={chip}>{said}</p>}
    </>
  );
  const row = "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dark:text-ink-400";
  if (floating) {
    return (
      // The strip itself lets a press through to the days under it.
      <div className={cn(row, "pointer-events-none absolute inset-x-3 top-2 z-10 gap-2 [&>*]:pointer-events-auto animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none")}>
        {words}
      </div>
    );
  }
  return <div className={cn(row, reserve ? "mt-1 min-h-6" : speaking && "mt-1")}>{words}</div>;
}
