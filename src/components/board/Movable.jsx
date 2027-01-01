// @ts-nocheck
/** @file A task on a board that can be picked up and set down, and what it looks like in the hand. */
import { forwardRef } from "react";
import { createPortal } from "react-dom";
import { DragOverlay, PointerSensor, TouchSensor, useDraggable, useSensor, useSensors } from "@dnd-kit/core";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { cn } from "@/lib/utils";

/**
 * A task that can be picked up. The card stays where it is, faint, while a
 * copy is in the hand. (forwardRef: AnimatePresence measures a leaving
 * one, as in TaskCard.)
 */
export const Movable = forwardRef(function Movable({ task, place, cloud, ...card }, ref) {
  // Named for where it is too: for a moment after a move the same task is
  // in both places, and with one name between them the one that leaves
  // (or, after a quick Undo, the one that stays) could not be picked up.
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `${place}:${task.id}`, data: { task, place } });
  const setRefs = (node) => {
    setNodeRef(node);
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };
  return (
    <div ref={setRefs} {...listeners} className={cn("min-w-0 cursor-grab touch-manipulation select-none", isDragging && "opacity-35", cloud && "cloud relative isolate max-w-[19rem] rounded-[1.5rem] px-4 pb-0.5 pt-0.5")}>
      <CompactTaskCard task={task} standing noDate={cloud ? "Set a date" : undefined} {...card} />
    </div>
  );
});

export const useBoardSensors = () =>
  useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // A short hold on a touch screen, so the page still scrolls under a finger.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

export function InHand({ task }) {
  return createPortal(
    <DragOverlay dropAnimation={null}>
      {task && (
        <div className="cloud relative isolate w-max max-w-[18rem] cursor-grabbing rounded-[1.4rem] px-5 py-2.5 text-base font-medium shadow-pop">
          <span className="line-clamp-2">{task.title}</span>
        </div>
      )}
    </DragOverlay>,
    document.body,
  );
}

/** "Set down here": shown where a task in the hand is over. */
export const landing = "after:pointer-events-none after:absolute after:inset-x-3 after:bottom-3 after:top-1 after:rounded-2xl after:border-2 after:border-dashed after:border-ink-900 dark:after:border-sun-300";
