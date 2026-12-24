// @ts-nocheck
/**
 * @file The board by date: the land itself. How far off a hill is says
 * when: the farthest and palest is Later, Today is close by, what is late
 * is the ground underfoot, and what has no date drifts over it all as
 * clouds. Picking a task up and setting it down on another hill (or in
 * the sky) gives it that date.
 *
 * What is far off shows its first few and a button for the rest, so Today
 * is never far down the page.
 */
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RowPresence } from "@/components/ui/row-presence";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import HillSection from "@/components/sky/HillSection";
import { Ridge } from "@/components/sky/Scene";
import SunMoon from "@/components/sky/SunMoon";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { Button } from "@/components/ui/button";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSky } from "@/hooks/useSky";
import { cn } from "@/lib/utils";
import { useSorted } from "./useSorted";

/** How many a far hill shows before "and N more", on a phone and on anything wider. */
const FEW = [3, 8];

/**
 * A task that can be picked up. The card stays where it is, faint, while a
 * copy is in the hand. (forwardRef: AnimatePresence measures a leaving
 * one, as in TaskCard.)
 */
const Movable = forwardRef(function Movable({ task, place, cloud, ...card }, ref) {
  // Named for where it is too: for a moment after a move the same task is
  // in both places, and with one name between them the one that leaves
  // (or, after a quick Undo, the one that stays) could not be picked up.
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `${place}:${task.id}`, data: { task } });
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

/** A group's tasks: all of a near one, the first few of a far one. */
function Standing({ group, className, sorting, cloud = false, ...card }) {
  const phone = useIsMobile();
  const sorted = useSorted(group.tasks, sorting);
  const [all, setAll] = useState(false);
  const few = FEW[phone ? 0 : 1];
  // One over is shown rather than hidden behind a button of its own.
  const short = group.far && !all && sorted.length > few + 1;
  const list = useGrowingList(short ? sorted.slice(0, few) : sorted);
  return (
    <>
      <div className={className}>
        <RowPresence mode="popLayout">
          {list.shown.map((task) => (
            <Movable key={task.id} task={task} place={group.key} cloud={cloud} meta={group.meta} late={group.late} {...card} />
          ))}
        </RowPresence>
      </div>
      {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
      {short && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 rounded py-1 text-[14px] text-ink-700 underline decoration-1 underline-offset-4 outline-none hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/40 dark:text-ink-200 dark:hover:text-ink-50"
        >
          and {sorted.length - few} more
        </button>
      )}
    </>
  );
}

/** "Set down here": shown on the hill a task in the hand is over. */
const landing = "after:pointer-events-none after:absolute after:inset-x-3 after:bottom-3 after:top-1 after:rounded-2xl after:border-2 after:border-dashed after:border-ink-900 dark:after:border-sun-300";

function DateHill({ group, first, last, todayRef, sorting, onBring, ...card }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key, disabled: !group.moveTo });
  const { up } = useSky();
  return (
    <HillSection
      ref={(node) => { setNodeRef(node); if (group.today) todayRef.current = node; }}
      data-testid={`group-${group.key}`}
      aria-label={`${group.title}, ${group.tasks.length} task${group.tasks.length !== 1 ? "s" : ""}`}
      title={group.title}
      sub={group.subtitle}
      count={group.today ? <>{group.tasks.length}<span className="ml-2 inline-block align-[-0.2em]"><SunMoon up={up} size={20} /></span></> : group.tasks.length}
      late={group.late}
      on={group.land}
      seed={group.seed}
      trees={group.land >= 2 ? 16 : 0}
      doing={group.today ? "sign" : undefined}
      spot={0.72}
      last={last}
      aside={group.late && (
        <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => onBring(group.tasks)}>
          Bring to today
        </Button>
      )}
      className={cn(isOver && landing, first && "pt-1")}
    >
      {group.tasks.length ? (
        <Standing
          group={group}
          sorting={sorting}
          className={cn("grid gap-x-8 sm:grid-cols-2", group.far ? "lg:grid-cols-3 xl:grid-cols-4" : "xl:grid-cols-3")}
          {...card}
        />
      ) : (
        <p className="min-h-10 py-2 text-[15px] text-ink-600 dark:text-ink-300">{group.today ? "Clear skies." : "Open ground."}</p>
      )}
    </HillSection>
  );
}

function Clouds({ group, sorting, ...card }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key });
  return (
    <section
      ref={setNodeRef}
      data-testid={`group-${group.key}`}
      aria-label={`${group.title}, ${group.tasks.length} task${group.tasks.length !== 1 ? "s" : ""}`}
      className={cn("on-sky relative px-[var(--gutter)] pt-4 lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-x-8", isOver && landing)}
    >
      <h2 className="pb-1 text-[1.35rem] font-semibold tracking-[-0.025em] text-ink-900 dark:text-ink-50 lg:pt-4">
        {group.title} <span className="ml-1 text-base font-normal tracking-normal tabular-nums text-ink-600 dark:text-ink-300">{group.tasks.length}</span>
      </h2>
      <div className="min-w-0">
        {group.tasks.length ? (
          <Standing group={group} sorting={sorting} cloud className="flex flex-wrap items-start gap-x-6 gap-y-6 pb-1 pt-4" {...card} />
        ) : (
          <p className="py-4 text-[15px] text-ink-700 dark:text-ink-200">Let go here to take its date away.</p>
        )}
      </div>
    </section>
  );
}

/**
 * @param {{
 *   groups: Array<{ key: string, title: string, subtitle?: string, tasks: any[], land: any, seed?: number, far?: boolean, late?: boolean, today?: boolean, meta?: string, moveTo?: boolean }>,
 *   sorting: any, onMove: (task: any, key: string) => void, onBring: (tasks: any[]) => void, ready: boolean,
 * } & Record<string, any>} props  `groups` from the farthest to the nearest. `ready`: the tasks have arrived.
 */
export default function DateBoard({ groups, sorting, onMove, onBring, ready, priorities, ...card }) {
  const phone = useIsMobile();
  const todayRef = useRef(null);
  const [held, setHeld] = useState(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // A short hold on a touch screen, so the page still scrolls under a finger.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

  // On arrival, once: when what is far off fills the screen, start a little
  // way down, where Today is in sight.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!ready || placed.current || !todayRef.current) return;
    placed.current = true;
    const top = todayRef.current.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.82 && window.scrollY === 0) window.scrollTo(0, top - window.innerHeight * 0.55);
  }, [ready]);

  const clouds = groups.find((group) => group.land === "cloud");
  const hills = groups.filter((group) => group.land !== "cloud");
  // The sky opens for a task in the hand even when nothing is in it yet.
  const sky = clouds.tasks.length || held ? clouds : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setHeld(active.data.current?.task || null)}
      onDragCancel={() => setHeld(null)}
      onDragEnd={({ active, over }) => {
        setHeld(null);
        if (over) onMove(active.data.current.task, String(over.id));
      }}
    >
      <div className="relative -mx-[var(--gutter)] flex flex-1 flex-col" data-testid="groupings-board">
        {sky && <Clouds group={sky} sorting={sorting} priorities={priorities} {...card} />}
        <div className={cn("relative flex flex-1 flex-col", sky ? "mt-20 sm:mt-24" : "mt-24 sm:mt-36")}>
          <Ridge behind on={0} seed={11} height={phone ? 66 : 118} />
          {hills.map((group, i) => (
            <DateHill
              key={group.key}
              group={group}
              first={i === 0}
              last={i === hills.length - 1}
              todayRef={todayRef}
              sorting={sorting}
              onBring={onBring}
              priorities={priorities}
              {...card}
            />
          ))}
        </div>
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {held && (
            <div className="cloud relative isolate w-max max-w-[18rem] cursor-grabbing rounded-[1.4rem] px-5 py-2.5 text-base font-medium shadow-pop">
              <span className="line-clamp-2">{held.title}</span>
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
