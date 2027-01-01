// @ts-check
/**
 * @file The small card a mouse press on a calendar item shows beside it: what
 * it is, when and where from, and the few things done most. Open (or a double
 * press) is the way to the whole form. Always mounted by the page, so a
 * question it goes on to ask (a repeating task's delete) outlives the card.
 */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns/format";
import { ArrowUpRight, Check, Trash2, Undo2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useTaskActions } from "@/hooks/useTaskActions";
import { meetingLink } from "@/lib/calendar-meeting";
import { sayTime } from "@/lib/clock";
import { fromDateStr } from "@/lib/dates";
import { isExternalEvent, isReadOnlyTask } from "@/lib/task-filters";
import { cn } from "@/lib/utils";

/** Things that answer a press themselves, so one made outside the card still counts. */
const ANSWERS = "button, a, input, [data-chip], [role='button']";

/** "Fri, Dec 18, 2 PM – 3 PM", or with "all day". @param {Record<string, any>} task */
function when(task) {
  const day = task.due_date ? format(fromDateStr(task.due_date), "EEE, MMM d") : "No date";
  if (!task.task_time) return `${day}, all day`;
  const end = task.task_end_time ? ` – ${sayTime(task.task_end_time)}` : "";
  return `${day}, ${sayTime(task.task_time)}${end}`;
}

/** The click that ends a press outside the card only closes it. */
function swallowClick() {
  const stop = (/** @type {Event} */ e) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener("click", stop, { capture: true, once: true });
  // A press that became a drag brings no click: don't wait for the next one.
  window.addEventListener("pointerup", () => setTimeout(() => window.removeEventListener("click", stop, true), 0), { capture: true, once: true });
}

/**
 * @param {{
 *   at: { task: Record<string, any>, box: { left: number, top: number, width: number, height: number } } | null,
 *   onClose: () => void,
 *   onOpen: (task: Record<string, any>) => void,
 * }} props
 */
export default function ChipCard({ at, onClose, onOpen }) {
  const actions = useTaskActions();
  const card = useRef(/** @type {HTMLDivElement | null} */ (null));
  const open = !!at;
  const close = useRef(onClose);
  close.current = onClose;

  // It stands beside a place on the screen, which a scroll takes away.
  useEffect(() => {
    if (!open) return undefined;
    const scrolled = (/** @type {Event} */ e) => { if (!card.current?.contains(/** @type {Node} */ (e.target))) close.current(); };
    window.addEventListener("scroll", scrolled, true);
    return () => window.removeEventListener("scroll", scrolled, true);
  }, [open]);

  const task = at?.task;
  const event = isExternalEvent(task);
  const readOnly = isReadOnlyTask(task);
  const done = task?.status === "done";
  const join = task ? meetingLink(task) : "";
  const from = task?.source_calendar_name || (task?.tags || []).map((/** @type {string} */ tag) => `#${tag}`).join(" ");
  const act = (/** @type {() => void} */ run) => () => { onClose(); run(); };

  return (
    <>
      {at && task && (
        <Popover open onOpenChange={(next) => { if (!next) onClose(); }}>
          {createPortal(
            <PopoverAnchor asChild>
              <span aria-hidden="true" className="pointer-events-none fixed" style={at.box} />
            </PopoverAnchor>,
            document.body,
          )}
          <PopoverContent
            ref={card}
            side="right"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            aria-label={task.title || "Untitled"}
            data-testid="calendar-card"
            className="w-64 p-3"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onPointerDownOutside={(e) => {
              const on = /** @type {Element} */ (e.detail.originalEvent.target);
              if (e.detail.originalEvent.button === 0 && !on.closest?.(ANSWERS)) swallowClick();
            }}
            onDoubleClick={act(() => onOpen(task))}
          >
            <p className={cn("break-words text-[15px] font-semibold leading-snug", done && "line-through opacity-60")}>{task.title || "Untitled"}</p>
            <p className="mt-1 text-[13px] tabular-nums text-ink-600 dark:text-ink-300">{when(task)}</p>
            {from && <p className="truncate text-[13px] text-ink-500 dark:text-ink-400">{from}</p>}
            {join && (
              <Button asChild size="sm" className="mt-2 w-full">
                <a href={join} target="_blank" rel="noopener noreferrer" onClick={onClose}>
                  <Video className="mr-1.5 h-4 w-4" aria-hidden="true" />Join
                </a>
              </Button>
            )}
            <div className="mt-2 flex items-center gap-1">
              {!event && !readOnly && (
                <Button type="button" variant="outline" size="sm" className="h-8 px-2.5" onClick={act(() => actions.toggleDone(task))}>
                  {done ? <Undo2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> : <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />}
                  {done ? "Not done" : "Done"}
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" className="h-8 px-2.5" onClick={act(() => onOpen(task))}>
                <ArrowUpRight className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Open
              </Button>
              {!readOnly && (
                <Button type="button" variant="ghost" size="sm" className="ml-auto h-8 w-8 p-0 text-red-600 dark:text-red-400" aria-label="Delete" title="Delete" onClick={act(() => actions.remove(task))}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {actions.dialogs}
    </>
  );
}
