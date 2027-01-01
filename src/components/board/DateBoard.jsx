// @ts-nocheck
/**
 * @file The board by date: the land itself. How far off a hill is says
 * when: the farthest and palest is Later, Today is close by, what is late
 * is the ground underfoot, and what has no date drifts over it all as
 * clouds. Picking a task up and setting it down on another hill (or in
 * the sky) gives it that date. The plus by a hill's name opens a line on the
 * hill to type a task into, and the name itself moves all of them at once.
 *
 * A hill shows its first six and a button for the rest, so Today is never
 * far down the page. What was moved or made while the page is open shows
 * too, wherever it sorts, so nothing vanishes as it arrives.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { RowPresence } from "@/components/ui/row-presence";
import { DndContext, pointerWithin, useDroppable } from "@dnd-kit/core";
import HillSection from "@/components/sky/HillSection";
import { Ridge } from "@/components/sky/Scene";
import SunMoon from "@/components/sky/SunMoon";
import QuickLine from "@/components/tasks/QuickLine";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useGrowingList } from "@/hooks/useGrowingList";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSky } from "@/hooks/useSky";
import { cn } from "@/lib/utils";
import { useSorted } from "./useSorted";
import AddHere from "./AddHere";
import { openingScroll } from "./opening";
import { heldStill, InHand, landing, Movable, useBoardSensors } from "./Movable";

/** How many a hill shows before "N more". */
const FEW = 6;

/** A group's tasks: the first six, and the rest in place when asked for. */
function Standing({ group, className, sorting, landed, cloud = false, ...card }) {
  const sorted = useSorted(group.tasks, sorting);
  const [all, setAll] = useState(false);
  const box = useRef(null);
  // One over is shown rather than hidden behind a button of its own.
  const first = all || sorted.length <= FEW + 1 ? sorted : sorted.filter((task, i) => i < FEW || landed?.(task));
  const hidden = sorted.length - first.length;
  const list = useGrowingList(first);
  const open = (e) => {
    const next = sorted.find((task) => !first.includes(task));
    setAll(true);
    // By keyboard the button goes from under the focus, which moves on.
    if (e.detail === 0) setTimeout(() => box.current?.querySelector(`[data-row-id="${next.id}"] [data-row-title]`)?.focus());
  };
  return (
    <>
      <div ref={box} className={className}>
        <RowPresence mode="popLayout">
          {list.shown.map((task) => (
            <Movable key={task.id} task={task} place={group.key} cloud={cloud} meta={group.meta} late={group.late} {...card} />
          ))}
        </RowPresence>
      </div>
      {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
      {hidden > 0 && (
        <button
          type="button"
          onClick={open}
          aria-label={`${hidden} more: ${group.title}`}
          className="mt-1 min-h-9 rounded py-1 text-[14px] text-ink-700 underline decoration-1 underline-offset-4 outline-none hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/40 dark:text-ink-200 dark:hover:text-ink-50"
        >
          {hidden} more
        </button>
      )}
    </>
  );
}

/** A hill's name, and what can be done with everything on it. */
function HillName({ group, onMoveAll }) {
  if (!group.tasks.length) return group.title;
  // The arrow stays with the last word, so it never starts a line alone.
  const at = group.title.lastIndexOf(" ") + 1;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Move everything: ${group.title}`}
          // Not the bare name: "Today" is also a button in every date pop-up.
          aria-label={`${group.title}: move all`}
          className="group/name -mx-1 rounded-md px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {group.title.slice(0, at)}
          <span className="whitespace-nowrap">
            {group.title.slice(at)}
            {/* It keeps its room unseen, so nothing moves under the pointer. A finger has no hover. */}
            <ChevronDown className="-mr-1 inline-block h-4 w-4 align-[-0.05em] opacity-0 group-hover/name:opacity-70 group-focus-visible/name:opacity-70 group-data-[state=open]/name:opacity-70 [@media(hover:none)]:opacity-60" aria-hidden="true" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" aria-label={group.title}>
        {group.key !== "tom" && <DropdownMenuItem onSelect={() => onMoveAll(group, "tomorrow")}>Move all to tomorrow</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => onMoveAll(group)}>Move all to…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DateHill({ group, first, last, todayRef, sorting, landed, onBring, onAdd, onMoveAll, line, ...card }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key, disabled: !group.moveTo });
  const { up } = useSky();
  // The line to type a task into, opened by the plus and closed back to it.
  const [typing, setTyping] = useState(false);
  const plus = useRef(null);
  const add = (e) => {
    plus.current = e.currentTarget;
    e.currentTarget.closest("section")?.querySelector('[data-testid="quick-line-input"]')?.focus();
    setTyping(true);
  };
  const done = () => {
    setTyping(false);
    // Closed by Escape, the caret goes back where it came from; pressed away from, it stays where it went.
    setTimeout(() => { if (document.activeElement === document.body) plus.current?.focus({ preventScroll: true }); });
  };
  return (
    <HillSection
      ref={(node) => { setNodeRef(node); if (group.today) todayRef.current = node; }}
      data-testid={`group-${group.key}`}
      aria-label={`${group.title}, ${group.tasks.length} task${group.tasks.length !== 1 ? "s" : ""}`}
      title={group.title}
      heading={<HillName group={group} onMoveAll={onMoveAll} />}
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
      beside={group.day && <AddHere label={`Add a task: ${group.title}`} onClick={add} />}
      aside={group.late && (
        <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => onBring(group.tasks)}>
          Bring to today
        </Button>
      )}
      className={cn(isOver && landing, first && "pt-1")}
    >
      {typing && (
        <div className="pb-2">
          <QuickLine {...line} priorities={card.priorities} day={group.day} onClose={done} onMore={onAdd} />
        </div>
      )}
      {group.tasks.length ? (
        <Standing
          group={group}
          sorting={sorting}
          landed={landed}
          className={cn("grid gap-x-8 sm:grid-cols-2", group.far ? "lg:grid-cols-3 xl:grid-cols-4" : "xl:grid-cols-3")}
          {...card}
        />
      ) : (
        <p className="min-h-10 py-2 text-[15px] text-ink-600 dark:text-ink-300">{group.today ? "Clear skies." : "Open ground."}</p>
      )}
    </HillSection>
  );
}

function Clouds({ group, sorting, landed, onMoveAll, ...card }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key });
  return (
    <section
      ref={setNodeRef}
      data-testid={`group-${group.key}`}
      aria-label={`${group.title}, ${group.tasks.length} task${group.tasks.length !== 1 ? "s" : ""}`}
      className={cn("on-sky relative px-[var(--gutter)] pt-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-8", isOver && landing)}
    >
      <h2 className="pb-1 text-[1.35rem] font-semibold tracking-[-0.025em] text-ink-900 dark:text-ink-50 lg:pt-4">
        <HillName group={group} onMoveAll={onMoveAll} /> <span className="ml-1 text-base font-normal tracking-normal tabular-nums text-ink-600 dark:text-ink-300">{group.tasks.length}</span>
      </h2>
      <div className="min-w-0">
        {group.tasks.length ? (
          <Standing group={group} sorting={sorting} landed={landed} cloud className="flex flex-wrap items-start gap-x-6 gap-y-6 pb-1 pt-4" {...card} />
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
 *   onAdd: (seed: object) => void, onDrag: () => void,
 *   line: { actions: any, tags?: string[] },
 *   onMoveAll: (group: any, to?: "tomorrow") => void,
 *   landed?: (task: any) => boolean,
 * } & Record<string, any>} props  `groups` from the farthest to the nearest. `ready`: the tasks have arrived.
 * `day`: what a task made on that hill is dated. `line`: what the line on a hill adds with; `onAdd`: its "More". `onDrag`: something was picked up.
 * `landed`: it came to its hill while the page was open, so it is shown.
 */
export default function DateBoard({ groups, sorting, onMove, onMoveAll, onBring, onAdd, line, onDrag, ready, priorities, landed, ...card }) {
  const phone = useIsMobile();
  const todayRef = useRef(null);
  const [held, setHeld] = useState(null);
  const sensors = useBoardSensors();
  const boardRef = useRef(null);

  // On arrival, once: when what is far off fills the screen, start further
  // down, at the top of a hill with Today in sight. "Later" goes back up.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!ready || placed.current || !todayRef.current) return;
    placed.current = true;
    if (window.scrollY !== 0) return;
    const hills = [...boardRef.current.querySelectorAll('[data-testid^="group-"]')];
    const head = document.querySelector('[data-testid="groupings-page"] .ds-page-head');
    const top = openingScroll({
      tops: hills.map((hill) => hill.getBoundingClientRect().top),
      today: hills.indexOf(todayRef.current),
      head: head?.getBoundingClientRect().bottom ?? 0,
      // A phone's navigation covers the foot of the window.
      view: window.innerHeight - (phone ? 72 : 0),
      ridge: phone ? 34 : 50,
      most: document.documentElement.scrollHeight - window.innerHeight,
    });
    if (top) window.scrollTo(0, top);
  }, [ready]);

  // A hill's name stays in view just under the header, however tall that is.
  useLayoutEffect(() => {
    const head = document.querySelector('[data-testid="groupings-page"] .ds-page-head');
    if (!head || typeof ResizeObserver === "undefined") return undefined;
    const size = new ResizeObserver(() => boardRef.current?.style.setProperty("--stick-top", `calc(var(--header-height) + ${head.offsetHeight}px)`));
    size.observe(head);
    return () => size.disconnect();
  }, []);

  const clouds = groups.find((group) => group.land === "cloud");
  const hills = groups.filter((group) => group.land !== "cloud");
  // The sky opens for a task in the hand even when nothing is in it yet.
  const sky = clouds.tasks.length || held ? clouds : null;
  const { chosen } = card.picked;
  const carrying = !!held && chosen.some((task) => task.id === held.id);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => { setHeld(active.data.current?.task || null); onDrag(); }}
      onDragCancel={() => setHeld(null)}
      onDragEnd={(event) => {
        setHeld(null);
        const { active, over } = event;
        if (heldStill(event)) card.picked.rowProps(active.data.current.task).onChoose(active.data.current.task);
        else if (over) onMove(active.data.current.task, String(over.id));
      }}
    >
      <div ref={boardRef} className="relative -mx-[var(--gutter)] flex flex-1 flex-col" data-testid="groupings-board">
        {sky && <Clouds group={sky} sorting={sorting} landed={landed} onMoveAll={onMoveAll} priorities={priorities} {...card} carrying={carrying} />}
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
              landed={landed}
              onMoveAll={onMoveAll}
              onBring={onBring}
              onAdd={onAdd}
              line={line}
              priorities={priorities}
              {...card}
              carrying={carrying}
            />
          ))}
        </div>
      </div>
      <InHand task={held} count={carrying ? chosen.length : 1} />
    </DndContext>
  );
}
