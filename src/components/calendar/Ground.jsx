// @ts-nocheck
/**
 * @file The ground under the hours: what a day has at no particular time.
 * It stays at the foot of the calendar while the hours scroll behind it,
 * and rises under a fuller day. A task dragged up off it into the sky gets
 * a time; one set down on it loses its time. No trees grow on it: it stands
 * in front of the hours, and they would grow over what is written there.
 */
import { useContext, useMemo } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useDroppable } from "@dnd-kit/core";
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import { ChipPress } from "./ChipActions";
import { useEmptySlotClick } from "./useEmptySlotClick";
import { COLLAPSED_ALLDAY_VISIBLE, canCollapseAllDay } from "@/lib/allday-collapse";
import { smoothRidge } from "@/lib/sky";
import { cn } from "@/lib/utils";

const ROW = 24;
/** Under the ridge, before the first task; and below the last. */
const LEAD = 13;
const FOOT = 8;
/** What a day with nothing on it still has. */
const BARE = 26;
/** Above the highest ridge. */
const AIR = 8;

/** A day is folded when asked to be, unless what a search is on is in the fold. */
const isFolded = (tasks, collapsed, found) => collapsed && canCollapseAllDay(tasks.length) && !tasks.slice(COLLAPSED_ALLDAY_VISIBLE).some((task) => task.id === found);

function DayGround({ dateStr, tasks, height, priorities, onTaskClick, onToggleDone, collapsed, onExpand, onCreate }) {
  const { setNodeRef, isOver } = useDroppable({ id: `allday-${dateStr}`, data: { kind: "allday", dateStr } });
  const { handlers: createHandlers } = useEmptySlotClick({ onCreate });
  // Collapsing one row costs almost as much as it saves, so a day that
  // small just shows everything (lib/allday-collapse).
  const found = useContext(ChipPress)?.found;
  const visible = isFolded(tasks, collapsed, found) ? tasks.slice(0, COLLAPSED_ALLDAY_VISIBLE) : tasks;
  const hidden = tasks.length - visible.length;
  return (
    <div className="relative flex min-w-0 flex-1 items-end">
      <div
        ref={setNodeRef}
        {...createHandlers}
        data-testid={`calendar-allday-${dateStr}`}
        className={cn("pointer-events-auto w-full space-y-0.5 px-0.5 sm:px-1", isOver && "rounded-t-xl bg-sun-400/25 ring-2 ring-inset ring-ink-50")}
        style={{ height, paddingTop: LEAD }}
      >
        {visible.map((task) => (
          <MiniMiniTaskCard key={task.id} task={task} priorities={priorities} onClick={onTaskClick} onToggleDone={onToggleDone} />
        ))}
        {hidden > 0 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onExpand?.();
            }}
            className="h-5 w-full truncate rounded px-1.5 text-left text-[11px] font-medium leading-5 text-ink-100 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sun-400"
            title={`Show ${hidden} more all-day task${hidden === 1 ? "" : "s"}`}
          >
            {hidden} more
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * @param {{
 *   days: Array<{ dateStr: string, tasks: any[] }>, collapsed: boolean, onCollapsed: (collapsed: boolean) => void,
 *   onCreate?: (dateStr: string) => void, priorities: any[], onTaskClick: any, onToggleDone: any,
 *   foot?: import("react").ReactNode,
 * }} props   foot: what stands under the ground (today's "Still with you")
 */
export default function Ground({ days, collapsed, onCollapsed, onCreate, foot = null, ...card }) {
  const found = useContext(ChipPress)?.found;
  const heights = days.map(({ tasks }) => {
    const rows = isFolded(tasks, collapsed, found) ? COLLAPSED_ALLDAY_VISIBLE + 1 : tasks.length;
    return tasks.length ? LEAD + rows * ROW + FOOT : BARE;
  });
  const top = Math.max(...heights) + AIR;
  const key = heights.join();
  const { hill, rim } = useMemo(() => {
    const columns = heights.length;
    // Level under each day's own tasks, sloping from one to the next.
    const points = [[0, top - heights[0]]];
    heights.forEach((high, i) => points.push([(i + 0.12) * 100, top - high], [(i + 0.88) * 100, top - high]));
    points.push([columns * 100, top - heights[columns - 1]]);
    return { rim: smoothRidge(points, top), hill: smoothRidge(points.map(([x, y]) => [x, y + 4]), top) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, top]);
  const canCollapse = days.some(({ tasks }) => canCollapseAllDay(tasks.length));

  return (
    <div
      data-testid="calendar-ground"
      // Never more than half the window: past that it scrolls in itself.
      className="land land-4 dark pointer-events-none sticky bottom-0 z-30 max-h-[50dvh] overflow-y-auto overflow-x-hidden overscroll-contain !bg-transparent"
    >
      <div className="flex" style={{ height: top }}>
      <div className="relative w-12 shrink-0">
        <div className="absolute inset-x-0 bottom-0 border-t-4 border-[var(--rim-4)] bg-[var(--hill-4)]" style={{ height: heights[0] }} />
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center pt-2 text-center text-[11px] font-medium leading-tight text-ink-100" style={{ height: heights[0] }}>
          {/* Only offered when some day has enough for it to hide anything. */}
          {canCollapse ? (
            <button
              type="button"
              onClick={() => onCollapsed(!collapsed)}
              className="pointer-events-auto inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-200 outline-none transition-colors hover:bg-selected hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400"
              aria-label={collapsed ? "Expand all-day" : "Collapse all-day"}
            >
              {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          ) : null}
          {heights[0] >= (canCollapse ? 58 : 44) || !canCollapse ? <span className={heights[0] < 44 ? "whitespace-nowrap text-[9px]" : ""}>{heights[0] < 44 ? "" : <>Any<br />time</>}</span> : null}
        </div>
      </div>
      <div className="relative flex min-w-0 flex-1">
        <svg viewBox={`0 0 ${heights.length * 100} ${top}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d={rim} fill="var(--rim-4)" />
          <path d={hill} fill="var(--hill-4)" />
        </svg>
        {days.map(({ dateStr, tasks }, i) => (
          <DayGround
            key={dateStr}
            dateStr={dateStr}
            tasks={tasks}
            height={heights[i]}
            collapsed={collapsed}
            onExpand={() => onCollapsed(false)}
            onCreate={onCreate ? () => onCreate(dateStr) : undefined}
            {...card}
          />
        ))}
      </div>
      </div>
      {foot && <div className="pointer-events-auto bg-[var(--hill-4)] px-[var(--gutter)] pb-1">{foot}</div>}
    </div>
  );
}
