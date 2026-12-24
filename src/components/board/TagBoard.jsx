// @ts-nocheck
/**
 * @file The board by tag: a mountain for each, as tall as what is open
 * under it, and its tasks at its foot. The range is one screen tall; it
 * scrolls sideways when the mountains don't all fit, and a long list
 * scrolls inside its own column.
 */
import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { Flag } from "lucide-react";
import { RowPresence } from "@/components/ui/row-presence";
import { Peak } from "@/components/sky/Scene";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { useGrowingList } from "@/hooks/useGrowingList";
import { hillPath, ridge, treesOn } from "@/lib/sky";
import { useClimb } from "@/components/climb/ClimbContext";
import { expeditionPath } from "@/components/climb/expedition/paths";
import { useExpeditions } from "@/hooks/useExpeditions";
import { useSorted } from "./useSorted";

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

function TagMountain({ tag, way, tasks, share, index, priorities, sorting, isLate, ...card }) {
  const list = useGrowingList(useSorted(tasks, sorting));
  const face = FACES[index % FACES.length];
  const foot = FEET[index % FEET.length];
  return (
    <section
      data-testid={`group-tag-${tag}`}
      aria-label={`${tag}, ${tasks.length} task${tasks.length !== 1 ? "s" : ""}`}
      className="land land-5 dark relative flex w-[80vw] max-w-[21rem] shrink-0 snap-start flex-col sm:w-auto sm:min-w-[15rem] sm:max-w-none sm:flex-1"
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="pointer-events-none absolute bottom-full left-0 h-[8.5rem] w-full overflow-visible sm:h-[12.5rem]">
        <Peak x={W / 2} base={H} width={104 + share * 66} height={52 + share * 148} snow={share > 0.5} lit={`var(--edge-${face})`} shade={`var(--hill-${face})`} />
      </svg>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute bottom-[calc(100%-1px)] left-0 z-[1] h-[8.5rem] w-full sm:h-[12.5rem]">
        <path d={foot.trees} fill="var(--hill-5)" />
        <path d={foot.ground} fill="var(--hill-5)" />
      </svg>
      <header className="relative z-[2] shrink-0 px-5 pb-1 pt-1.5">
        <h3 className="truncate text-[1.55rem] font-semibold leading-tight tracking-[-0.025em] text-ink-50" title={tag}>
          {tag} <span className="text-base font-normal tracking-normal tabular-nums text-ink-300">{tasks.length}</span>
        </h3>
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
            <CompactTaskCard key={task.id} task={task} priorities={priorities} late={isLate(task)} standing {...card} />
          ))}
        </RowPresence>
        {list.more && <div ref={list.markerRef} aria-hidden="true" className="h-px" data-testid="list-more" />}
      </div>
    </section>
  );
}

/** @type {import("react").ForwardRefExoticComponent<any>} */
const TagBoard = forwardRef(function TagBoard({ groups, ...rest }, ref) {
  const { shown } = useClimb();
  const { all } = useExpeditions();
  const most = Math.max(1, ...groups.map((group) => group.tasks.length));
  return (
    <div
      ref={ref}
      data-testid="groupings-board"
      // It snaps to a column on a phone only: with a trackpad or wheel,
      // snapping fights the hand.
      className="relative -mx-[var(--gutter)] flex min-h-0 flex-1 snap-x snap-proximity items-stretch overflow-x-auto overscroll-x-contain pt-[9rem] [scrollbar-color:var(--border-strong)_transparent] sm:snap-none sm:pt-[13rem]"
    >
      {groups.map(({ tag, tasks }, index) => (
        <TagMountain key={tag} tag={tag} way={shown ? all.find((e) => e.name === tag) : undefined} tasks={tasks} share={tasks.length / most} index={index} {...rest} />
      ))}
    </div>
  );
});
export default TagBoard;
