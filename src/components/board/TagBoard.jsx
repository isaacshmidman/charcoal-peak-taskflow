// @ts-nocheck
/**
 * @file The board by tag: a mountain for each, as tall as what is open
 * under it, and its tasks at its foot. The range is one screen tall; it
 * scrolls sideways when the mountains don't all fit, and a long list
 * scrolls inside its own column. The row ends with a low hill for what has
 * no tag. Carrying a task to another mountain swaps one tag for the other.
 * A mouse can pull the empty land sideways. A side with more behind it
 * fades and has an arrow for a pointer; on a phone it is only shaded, and
 * the next mountain stands at the edge to be swiped to.
 *
 * A tag with nothing open has no mountain: it stands with the others in one
 * line at the foot, where it still takes a task, and where a new one is made.
 * What is late comes first on its mountain.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Flag, Plus } from "lucide-react";
import { DndContext, pointerWithin, useDroppable } from "@dnd-kit/core";
import { RowPresence } from "@/components/ui/row-presence";
import { Peak } from "@/components/sky/Scene";
import { cn } from "@/lib/utils";
import { useGrowingList } from "@/hooks/useGrowingList";
import { hillPath, ridge, treesOn } from "@/lib/sky";
import { useClimb } from "@/components/climb/ClimbContext";
import { expeditionPath } from "@/lib/world/parts";
import { useExpeditions } from "@/hooks/useExpeditions";
import { useSorted } from "./useSorted";
import { useDragAlong } from "./useDragAlong";
import { useIsMobile } from "@/hooks/use-mobile";
import AddHere from "./AddHere";
import { heldStill, InHand, landing, Movable, useBoardSensors } from "./Movable";

/** Each mountain's two faces, so neighbours tell apart. */
const FACES = [3, 2, 4, 2, 3];
const W = 300;
const H = 210;

/** The front of the ground at the mountains' feet, a different stretch of it under each. */
const FEET = [5, 18, 31, 44].map((seed) => {
  const line = ridge({ width: W, y: H - 9, amp: 9, seed });
  // Both ends at one height, so the ground runs on from column to column.
  line.forEach((point, i) => { const t = Math.min(i, line.length - 1 - i) / 8; if (t < 1) point[1] = H - 9 + (point[1] - (H - 9)) * t; });
  return { ground: hillPath(line, H + 2), trees: treesOn(line, { count: 9, height: 30, seed }) };
});

/** What has no tag is kept under this, which no tag can be. */
export const NO_TAG = "";

function TagMountain({ tag, way, tasks, share, index, priorities, sorting, isLate, onAdd, ...card }) {
  const { setNodeRef, isOver } = useDroppable({ id: `tag:${tag}` });
  const none = tag === NO_TAG;
  const name = none ? "No tag" : tag;
  const sorted = useSorted(tasks, sorting);
  const lateFirst = useMemo(() => [...sorted.filter(isLate), ...sorted.filter((task) => !isLate(task))], [sorted, isLate]);
  const list = useGrowingList(lateFirst);
  const face = FACES[index % FACES.length];
  const foot = FEET[index % FEET.length];
  return (
    <section
      ref={setNodeRef}
      data-testid={none ? "group-no-tag" : `group-tag-${tag}`}
      aria-label={`${name}, ${tasks.length} task${tasks.length !== 1 ? "s" : ""}`}
      className={cn("land land-5 dark relative flex w-[80vw] max-w-[21rem] shrink-0 snap-start flex-col sm:w-auto sm:min-w-[15rem] sm:max-w-none sm:flex-1", isOver && landing)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="pointer-events-none absolute bottom-full left-0 h-[8.5rem] w-full overflow-visible sm:h-[12.5rem]">
        {none
          ? <path d={`M20 ${H}Q${W / 2} ${H - 74} ${W - 20} ${H}z`} fill="var(--hill-3)" />
          : <Peak x={W / 2} base={H} width={104 + share * 66} height={52 + share * 148} snow={share > 0.5} lit={`var(--edge-${face})`} shade={`var(--hill-${face})`} />}
      </svg>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute bottom-[calc(100%-1px)] left-0 z-[1] h-[8.5rem] w-full sm:h-[12.5rem]">
        <path d={foot.trees} fill="var(--hill-5)" />
        <path d={foot.ground} fill="var(--hill-5)" />
      </svg>
      <header className="relative z-[2] shrink-0 px-5 pb-1 pt-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-w-0 text-[1.55rem] font-semibold leading-tight tracking-[-0.025em] text-ink-50 [overflow-wrap:anywhere]" title={name}>
            {name} <span className="text-base font-normal tracking-normal tabular-nums text-ink-300">{tasks.length}</span>
          </h3>
          <span className="pt-0.5"><AddHere label={none ? "Add a task with no tag" : `Add a task tagged ${tag}`} onClick={() => onAdd(tag)} /></span>
        </div>
        {way && (
          <Link to={expeditionPath(tag)} aria-label={`The expedition: ${way.at} of ${way.total} steps up`} title="Go to the expedition" className="absolute bottom-full left-1/2 mb-6 flex h-8 -translate-x-1/2 items-center gap-1 rounded-full bg-[var(--hill-5)] px-3 text-sm font-medium tabular-nums text-ink-50 outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring">
            <Flag className="h-3.5 w-3.5 text-sun-300" aria-hidden="true" />{way.at}/{way.total}
          </Link>
        )}
      </header>
      {/* Only up-and-down is held here: a sideways swipe over a list has to
          reach the board. */}
      <div className="min-h-[4.75rem] flex-1 overflow-y-auto overscroll-y-contain px-5 pb-4 [scrollbar-color:var(--border-strong)_transparent]">
        <RowPresence mode="popLayout">
          {list.shown.map((task) => (
            <Movable key={task.id} task={task} place={`tag:${tag}`} priorities={priorities} late={isLate(task)} {...card} />
          ))}
        </RowPresence>
        {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
      </div>
    </section>
  );
}

/** A tag with nothing open: a task can be set down on it, or started on it. */
function QuietTag({ tag, onAdd }) {
  const { setNodeRef, isOver } = useDroppable({ id: `tag:${tag}` });
  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`group-tag-${tag}`}
      aria-label={`${tag}, nothing open. Add a task tagged ${tag}`}
      title={`Add a task tagged ${tag}`}
      onClick={() => onAdd(tag)}
      className={cn(
        "inline-flex h-10 max-w-[12rem] shrink-0 items-center rounded-full border border-border-hairline px-3.5 text-sm text-ink-100 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-500",
        isOver && "border-2 border-dashed !border-sun-300",
      )}
    >
      <span className="truncate">{tag}</span>
    </button>
  );
}

/**
 * "New tag": the button becomes a box for its name. Enter makes it, Escape
 * or leaving it empty puts the button back.
 * @param {{ onCreate: (name: string) => void }} props
 */
export function NewTag({ onCreate }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const button = useRef(null);
  const stop = (refocus) => {
    setNaming(false);
    setName("");
    if (refocus) setTimeout(() => button.current?.focus());
  };
  const make = () => {
    const wanted = name.trim().replace(/^#+/, "").trim();
    if (wanted) onCreate(wanted);
  };
  if (!naming) {
    return (
      <button
        ref={button}
        type="button"
        onClick={() => setNaming(true)}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-current px-3.5 text-sm font-medium text-ink-100 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-500"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />New tag
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => { make(); stop(false); }}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); stop(true); }
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        make();
        stop(true);
      }}
      maxLength={50}
      aria-label="Name of the new tag"
      placeholder="Name it, then Enter"
      className="h-10 w-48 shrink-0 rounded-full border border-border-hairline bg-transparent px-3.5 text-base text-ink-50 outline-none placeholder:text-ink-300 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-500 sm:text-sm"
    />
  );
}

/**
 * `groups` are the mountains, the untagged hill (`tag: NO_TAG`) among them
 * when it has anything. `quiet` names the tags with nothing open, and
 * `onNewTag(name)` makes one; without it there is no line at the foot.
 * `onSwap(task, from, to)` moves a task from one tag to another.
 * @type {import("react").ForwardRefExoticComponent<any>}
 */
const TagBoard = forwardRef(function TagBoard({ groups, quiet = [], onNewTag, onSwap, ...rest }, ref) {
  const { shown } = useClimb();
  const { all } = useExpeditions();
  const sensors = useBoardSensors();
  const [held, setHeld] = useState(null);
  const row = useRef(null);
  const along = useDragAlong();
  const phone = useIsMobile();
  useImperativeHandle(ref, () => row.current);

  // Which sides have more behind them.
  const [more, setMore] = useState({ left: false, right: false });
  const look = () => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
  };
  useEffect(look);
  useEffect(() => {
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const step = (way) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.current.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: still ? "auto" : "smooth" });
  };

  const most = Math.max(1, ...groups.map((group) => group.tasks.length));
  // The untagged hill is there to be set down on while something is in the hand.
  const places = held && !groups.some((group) => group.tag === NO_TAG) ? [...groups, { tag: NO_TAG, tasks: [] }] : groups;
  const { chosen } = rest.picked;
  const carrying = !!held && chosen.some((task) => task.id === held.id);
  const fade = `linear-gradient(to right, ${more.left ? "transparent, #000 4rem" : "#000, #000"}, ${more.right ? "#000 calc(100% - 4rem), transparent" : "#000, #000"})`;
  const arrow = "absolute top-[5.5rem] z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-border-hairline bg-surface-card text-ink-900 shadow-pop outline-none focus-visible:ring-2 focus-visible:ring-sun-500 dark:text-ink-50 sm:top-[7.5rem] [@media(hover:none)]:hidden";

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setHeld(active.data.current?.task || null)}
      onDragCancel={() => setHeld(null)}
      onDragEnd={(event) => {
        setHeld(null);
        const { active, over } = event;
        if (heldStill(event)) {
          rest.picked.rowProps(active.data.current.task).onChoose(active.data.current.task);
          return;
        }
        if (!over) return;
        const from = active.data.current.place.slice(4);
        const to = String(over.id).slice(4);
        if (from !== to) onSwap(active.data.current.task, from, to);
      }}
    >
      <div className="relative -mx-[var(--gutter)] flex min-h-0 flex-1 flex-col">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={row}
            data-testid="groupings-board"
            onScroll={look}
            {...along.handlers}
            // On a phone the next hill keeps its own colours at the edge.
            style={phone ? undefined : { maskImage: fade, WebkitMaskImage: fade }}
            // It snaps to a column on a phone only: with a trackpad or wheel,
            // snapping fights the hand.
            className={cn(
              "relative flex min-h-0 flex-1 snap-x snap-proximity items-stretch overflow-x-auto overscroll-x-contain pt-[9rem] [scrollbar-color:var(--border-strong)_transparent] sm:snap-none sm:pt-[13rem]",
              (more.left || more.right) && "[@media(hover:hover)]:cursor-grab",
              along.dragging && "!cursor-grabbing select-none",
            )}
          >
            {places.map(({ tag, tasks }, index) => (
              <TagMountain key={tag} tag={tag} way={shown ? all.find((e) => e.name === tag) : undefined} tasks={tasks} share={tasks.length / most} index={index} {...rest} carrying={carrying} />
            ))}
          </div>
          {/* A soft shade of the same land, where there is more of it. */}
          {phone && more.left && <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 top-[9rem] w-5 bg-gradient-to-r from-black/25 to-transparent" />}
          {phone && more.right && <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 top-[9rem] w-5 bg-gradient-to-l from-black/25 to-transparent" />}
        </div>
        {more.left && (
          <button type="button" aria-label="Earlier tags" className={cn(arrow, "left-3")} onClick={() => step(-1)}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {more.right && (
          <button type="button" aria-label="More tags" className={cn(arrow, "right-3")} onClick={() => step(1)}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {onNewTag && (
          <div role="group" aria-label="Tags with nothing open" data-testid="quiet-tags" className="land land-5 dark relative z-[2] flex shrink-0 items-center gap-2 overflow-x-auto border-t border-border-hairline px-[var(--gutter)] py-2 [scrollbar-width:none]">
            {quiet.length > 0 && <span className="shrink-0 text-[13px] text-ink-300">Nothing open</span>}
            {quiet.map((tag) => <QuietTag key={tag} tag={tag} onAdd={rest.onAdd} />)}
            <NewTag onCreate={onNewTag} />
          </div>
        )}
      </div>
      <InHand task={held} count={carrying ? chosen.length : 1} />
    </DndContext>
  );
});
export default TagBoard;
