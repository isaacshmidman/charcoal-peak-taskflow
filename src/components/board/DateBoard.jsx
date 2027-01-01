// @ts-nocheck
/**
 * @file The board by date: the land itself. How far off a hill is says
 * when: the farthest and palest is Later, Today is close by, what is late
 * is the ground underfoot, and what has no date drifts over it all as
 * clouds. Picking a task up and setting it down on another hill (or in
 * the sky) gives it that date. The plus by a hill's name starts a task there.
 *
 * What is far off shows its first few and a button for the rest, so Today
 * is never far down the page.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RowPresence } from "@/components/ui/row-presence";
import { DndContext, pointerWithin, useDroppable } from "@dnd-kit/core";
import { ChevronUp } from "lucide-react";
import HillSection from "@/components/sky/HillSection";
import { Ridge } from "@/components/sky/Scene";
import SunMoon from "@/components/sky/SunMoon";
import { Button } from "@/components/ui/button";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSky } from "@/hooks/useSky";
import { cn } from "@/lib/utils";
import { useSorted } from "./useSorted";
import AddHere from "./AddHere";
import { InHand, landing, Movable, useBoardSensors } from "./Movable";

/** How many a far hill shows before "and N more", on a phone and on anything wider. */
const FEW = [3, 8];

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

function DateHill({ group, first, last, todayRef, sorting, onBring, onAdd, ...card }) {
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
      stickyName
      beside={group.day && <AddHere label={`Add a task: ${group.title}`} onClick={() => onAdd(group.day)} />}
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
 *   groups: Array<{ key: string, title: string, subtitle?: string, tasks: any[], land: any, seed?: number, far?: boolean, late?: boolean, today?: boolean, meta?: string, moveTo?: boolean, day?: string }>,
 *   sorting: any, onMove: (task: any, key: string) => void, onBring: (tasks: any[]) => void, ready: boolean,
 *   onAdd: (day: string) => void, onDrag: () => void,
 * } & Record<string, any>} props  `groups` from the farthest to the nearest. `ready`: the tasks have arrived.
 * `day`: what a task made on that hill is dated. `onDrag`: something was picked up.
 */
export default function DateBoard({ groups, sorting, onMove, onBring, onAdd, onDrag, ready, priorities, ...card }) {
  const phone = useIsMobile();
  const todayRef = useRef(null);
  const [held, setHeld] = useState(null);
  const sensors = useBoardSensors();
  const boardRef = useRef(null);

  // On arrival, once: when what is far off fills the screen, start a little
  // way down, where Today is in sight. `above` is then where the page was
  // left, under which header, until it is scrolled.
  const placed = useRef(false);
  const [above, setAbove] = useState(null);
  useLayoutEffect(() => {
    if (!ready || placed.current || !todayRef.current) return;
    placed.current = true;
    const top = todayRef.current.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.82 && window.scrollY === 0) {
      window.scrollTo(0, top - window.innerHeight * 0.55);
      const head = document.querySelector('[data-testid="groupings-page"] .ds-page-head');
      if (window.scrollY > 0) setAbove({ at: window.scrollY, edge: head?.getBoundingClientRect().bottom ?? 0 });
    }
  }, [ready]);
  useEffect(() => {
    if (!above) return undefined;
    const onScroll = () => { if (Math.abs(window.scrollY - above.at) > 4) setAbove(null); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [above]);

  // A hill's name stays in view just under the header, however tall that is.
  useLayoutEffect(() => {
    const head = document.querySelector('[data-testid="groupings-page"] .ds-page-head');
    if (!head || typeof ResizeObserver === "undefined") return undefined;
    const size = new ResizeObserver(() => boardRef.current?.style.setProperty("--stick-top", `calc(var(--header-height) + ${head.offsetHeight}px)`));
    size.observe(head);
    return () => size.disconnect();
  }, []);

  const later = groups.some((group) => (group.key === "future" || group.key === "noDue") && group.tasks.length);

  const clouds = groups.find((group) => group.land === "cloud");
  const hills = groups.filter((group) => group.land !== "cloud");
  // The sky opens for a task in the hand even when nothing is in it yet.
  const sky = clouds.tasks.length || held ? clouds : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => { setHeld(active.data.current?.task || null); onDrag(); }}
      onDragCancel={() => setHeld(null)}
      onDragEnd={({ active, over }) => {
        setHeld(null);
        if (over) onMove(active.data.current.task, String(over.id));
      }}
    >
      {above && later && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="fixed left-1/2 z-30 h-8 -translate-x-1/2 rounded-full bg-surface-card shadow-pop"
          style={{ top: above.edge - 4 }}
          onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
        >
          <ChevronUp className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Later, further up
        </Button>
      )}
      <div ref={boardRef} className="relative -mx-[var(--gutter)] flex flex-1 flex-col" data-testid="groupings-board">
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
              onAdd={onAdd}
              priorities={priorities}
              {...card}
            />
          ))}
        </div>
      </div>
      <InHand task={held} />
    </DndContext>
  );
}
