// @ts-nocheck
/**
 * @file A task on a board that can be picked up and set down, and what it
 * looks like in the hand. It is chosen along with others as a row of a list
 * is: Shift-press, the Menu's "Choose several", Shift+X, or held and let go
 * again without moving. One of several chosen carries the rest with it.
 */
import { forwardRef, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { DragOverlay, MouseSensor, TouchSensor, useDraggable, useSensor, useSensors } from "@dnd-kit/core";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import FoundIn from "@/components/search/FoundIn";
import { CHOOSE_EVENT, keepMark } from "@/lib/row-keys";
import { cn } from "@/lib/utils";

/**
 * A task that can be picked up. The card stays where it is, faint, while a
 * copy is in the hand. (forwardRef: AnimatePresence measures a leaving
 * one, as in TaskCard.)
 *
 * It is a row to the keyboard too (lib/row-keys.js): j and k go hill by hill.
 * The card has no Delete button, so the Delete key presses the hidden one here.
 */
export const Movable = forwardRef(function Movable({ task, place, cloud, onDelete, partsOf, picked, carrying = false, ...card }, ref) {
  const { onChoose, choosing, chosen } = picked.rowProps(task);
  // Named for where it is too: for a moment after a move the same task is
  // in both places, and with one name between them the one that leaves
  // (or, after a quick Undo, the one that stays) could not be picked up.
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `${place}:${task.id}`, data: { task, place } });
  // The same function each time, so a row takes the mark back only when it is drawn anew.
  const own = useRef(null);
  const setRefs = useCallback((node) => {
    own.current = node;
    setNodeRef(node);
    keepMark(node);
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [setNodeRef, ref]);
  // Shift+X, sent by lib/row-keys.js.
  useEffect(() => {
    const node = own.current;
    const choose = () => onChoose(task);
    node?.addEventListener(CHOOSE_EVENT, choose);
    return () => node?.removeEventListener(CHOOSE_EVENT, choose);
  }, [onChoose, task]);
  /** Choosing, any press on the card picks it; so does a Shift-press at any time. */
  const pickInstead = (e) => {
    // Pop-ups are not inside the card, though their presses pass through here.
    if (!e.currentTarget.contains(e.target) || !(choosing || e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
    onChoose(task, { range: e.shiftKey });
  };
  return (
    <div
      ref={setRefs}
      {...listeners}
      data-row-id={task.id}
      data-chosen={chosen || undefined}
      onClickCapture={pickInstead}
      className={cn(
        "min-w-0 cursor-grab touch-manipulation select-none rounded-2xl data-[marked]:bg-selected",
        // Marked by j and k, or with its calendar open, it stays lit.
        "[&:has([data-row-date][data-state=open])]:bg-selected",
        "[&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-2 [&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-inset [&:not([data-marked]):has([data-row-title]:focus-visible)]:ring-ring",
        chosen && "bg-selected",
        (isDragging || (carrying && chosen)) && "opacity-35",
        cloud && "cloud relative isolate max-w-[19rem] rounded-[1.5rem] px-4 pb-0.5 pt-0.5",
      )}
    >
      <CompactTaskCard task={task} standing noDate={cloud ? "Set a date" : undefined} {...card} onChoose={onChoose} choosing={choosing} chosen={chosen} />
      <FoundIn task={task} parts={partsOf?.(task.id)} className="pb-1 pl-9" />
      {onDelete && <button type="button" hidden data-row-delete aria-label={`Delete ${task.title}`} onClick={() => onDelete(task)} />}
    </div>
  );
});

export const useBoardSensors = () =>
  useSensors(
    // Not the pointer sensor: it takes a finger too, before the hold below is heard.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold on a touch screen, so the page still scrolls under a finger.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

/** A finger that held a card and let go without carrying it anywhere: that chooses it. */
export const heldStill = ({ activatorEvent, delta }) => activatorEvent?.type === "touchstart" && Math.hypot(delta.x, delta.y) < 8;

/** `count`: how many go with it, when it is one of several chosen. */
export function InHand({ task, count = 1 }) {
  return createPortal(
    <DragOverlay dropAnimation={null}>
      {task && (
        <div className="cloud relative isolate w-max max-w-[18rem] cursor-grabbing rounded-[1.4rem] px-5 py-2.5 text-base font-medium shadow-pop">
          <span className="line-clamp-2">{task.title}</span>
          {count > 1 && <span className="text-sm font-normal text-ink-600 dark:text-ink-300">and {count - 1} more</span>}
        </div>
      )}
    </DragOverlay>,
    document.body,
  );
}

/** "Set down here": shown where a task in the hand is over. */
export const landing = "after:pointer-events-none after:absolute after:inset-x-3 after:bottom-3 after:top-1 after:rounded-2xl after:border-2 after:border-dashed after:border-ink-900 dark:after:border-sun-300";
