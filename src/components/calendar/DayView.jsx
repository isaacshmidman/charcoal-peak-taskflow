// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { isSameDay } from "date-fns/isSameDay";
import Company from "@/components/company/Company";
import { Ridge } from "@/components/sky/Scene";
import { useMedia } from "@/hooks/useMedia";
import Ground from "./Ground";
import { cn } from "@/lib/utils";
import MiniMiniTaskCard from "./MiniMiniTaskCard";
import { parseTaskTime, compareTaskTime } from "@/lib/sort-helpers";
import { gapAt, layoutTimedTasks, timedOnDay } from "@/lib/calendar-layout";
import { sayHour } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";
import TwoPane from "@/components/ui/two-pane";
import { CALENDAR_PANEL_HEIGHT } from "./panel";
import { useEmptySlotClick } from "./useEmptySlotClick";
import SlotGhost, { GapNote } from "./SlotGhost";
import { useHourHeight } from "./hours";
import { useHourScroll } from "./useHourScroll";
import NowLine from "./NowLine";
import { gridLine, useHourSky } from "./useHourSky";
import TimedEventBlock from "./TimedEventBlock";
import LateList from "./LateList";
import { isOverdue } from "@/lib/task-views";
import { isExternalEvent } from "@/lib/task-filters";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const ALLDAY_WIDTH_KEY = "calendar_day_allday_width";
const ALLDAY_COLLAPSE_KEY = "calendar_day_allday_collapsed";
const MIN_ALLDAY_W = 96;

function TimedDropZone({ dateStr, hourHeight, children }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `timed-${dateStr}`,
    data: { kind: "timed", dateStr, hourHeight },
  });
  return (
    <div
      ref={setNodeRef}
      className={cn("relative", isOver && "bg-sun-100/60 dark:bg-sun-400/10")}
      style={{ height: HOURS.length * hourHeight }}
    >
      {children}
    </div>
  );
}

function AllDayColumn({ dateStr, allDayTasks, priorities, onTaskClick, onToggleDone, onCreate, free, addLine, late }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `allday-${dateStr}`,
    data: { kind: "allday", dateStr },
  });
  const { handlers: createHandlers } = useEmptySlotClick({ onCreate });
  return (
    <div
      ref={setNodeRef}
      {...createHandlers}
      data-testid={`calendar-allday-${dateStr}`}
      className={cn("relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden")}
    >
      {/* A little of the sky, and the hill it all stands on. */}
      <div aria-hidden="true" className="relative h-[7.5rem] shrink-0" style={{ background: "linear-gradient(var(--sky-top), var(--sky-low))" }}>
        <Ridge behind on={1} seed={8} height={74} width={420} className="!bottom-0" />
        <Ridge on={4} seed={6} height={46} width={420} trees={14} treeHeight={34} className="!bottom-0" />
        <Company doing="lookout" on={4} seed={6} height={46} width={420} spot={0.34} size={0.72} pressable={false} style={{ bottom: -14 }} />
      </div>
      <div className={cn("flex-1 px-4 pb-4 pt-1", isOver && "bg-sun-400/20 ring-2 ring-inset ring-ink-50")}>
      <h3 className="mb-2 text-[1.45rem] font-semibold tracking-[-0.02em] text-ink-50">Any time</h3>
      {free && <p className="text-[15px] text-ink-200">A free day</p>}
      {allDayTasks.length === 0 ? null : (
        <div className="space-y-1">
          {allDayTasks.map((task) => (
            <MiniMiniTaskCard
              key={task.id}
              task={task}
              priorities={priorities}
              onClick={onTaskClick}
              onToggleDone={onToggleDone}
            />
          ))}
        </div>
      )}
      {/* A press in the line or on its hint isn't one on the empty column. */}
      {addLine && <div data-no-create="" className="mt-1">{addLine}</div>}
      {late}
      </div>
    </div>
  );
}

/**
 * Day view — 24-hour vertical timeline (left) + all-day list (right).
 */
export default function DayView({
  anchorDate,
  tasks,
  priorities,
  onTaskClick,
  onToggleDone,
  // (dateStr, minutesAfterMidnight | null) — clicking empty time or the
  // all-day area opens a new task there (useEmptySlotClick).
  onCreateAt,
  // { dateStr, start, end } while a task is dragged over a timed column.
  dropPreview,
  // (task, endMinutes) — dragging an event's bottom edge.
  onResizeEnd,
  // (dateStr, start, end) — a stretch of empty hours drawn by dragging.
  onDrawAt,
  onResizeStart,
  // The tasks are in, so where to scroll to can be settled.
  ready = true,
  // Something is being carried: another day keeps the scroll where it is.
  carrying = false,
  // Nothing at all is on this day, and that is known for sure.
  free = false,
  // The one line that adds a task to this day, under Any time.
  addLine = null,
}) {
  const timedScrollRef = useRef(null);
  const hourHeight = useHourHeight("day");
  const sky = useHourSky(anchorDate);
  const dateStr = toDateStr(anchorDate);
  const createTimed = onCreateAt ? (minutes) => onCreateAt(dateStr, minutes) : undefined;
  const createAllDay = onCreateAt ? () => onCreateAt(dateStr, null) : undefined;
  const drawTimed = onDrawAt ? (start, end) => onDrawAt(dateStr, start, end) : undefined;
  const timedSlot = useEmptySlotClick({ onCreate: createTimed, onDraw: drawTimed, hourHeight });
  const useSideAllDay = useMedia("(min-width: 640px)");

  const [allDayCollapsed, setAllDayCollapsed] = useState(() => {
    try {
      const stored = localStorage.getItem(ALLDAY_COLLAPSE_KEY);
      if (stored === "1") return true;
      if (stored === "0") return false;
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(ALLDAY_COLLAPSE_KEY, allDayCollapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [allDayCollapsed]);

  const { timedTasks, allDayTasks } = useMemo(() => {
    const timed = [];
    const allDay = [];
    for (const t of tasks) {
      if (t.parent_id) continue;
      if (t.due_date !== dateStr) continue;
      if (parseTaskTime(t.task_time) != null) timed.push(t);
      else allDay.push(t);
    }
    timed.sort((a, b) => compareTaskTime(a.task_time, b.task_time, "asc"));
    return { timedTasks: timed, allDayTasks: allDay };
  }, [tasks, dateStr]);

  // Today's day also has what is left from before, to drag into an hour.
  const lateTasks = useMemo(() => {
    const now = new Date();
    if (!isSameDay(anchorDate, now)) return [];
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return tasks.filter((t) => !t.parent_id && t.status !== "done" && !isExternalEvent(t) && isOverdue(t, todayStart));
  }, [tasks, anchorDate]);
  const late = lateTasks.length ? <LateList tasks={lateTasks} priorities={priorities} onTaskClick={onTaskClick} onToggleDone={onToggleDone} /> : null;

  const fromNightBefore = useMemo(() => timedOnDay(tasks, dateStr).fromNightBefore, [tasks, dateStr]);
  const laidOutTimed = useMemo(() => layoutTimedTasks(timedTasks, fromNightBefore), [timedTasks, fromNightBefore]);

  const isToday = isSameDay(anchorDate, new Date());
  const nowMinutes = isToday
    ? new Date().getHours() * 60 + new Date().getMinutes()
    : null;

  useHourScroll(timedScrollRef, {
    range: dateStr,
    ready,
    hold: carrying,
    now: nowMinutes,
    first: timedTasks.length ? parseTaskTime(timedTasks[0].task_time) : null,
    hourHeight,
  });

  // Hours | all day: the app's one two-column block (ui/two-pane.jsx),
  // the same as Notes. The all-day column is the sized one, on the right;
  // it catches at 30 / 50 / 70% and double-click halves the view. On a
  // phone there's no room for it, so all-day items are the ground at the
  // foot of the hours instead (Ground.jsx), as in the week.
  const timedColumn = (
      <div ref={timedScrollRef} data-print-scroll="" className="relative min-h-0 flex-1 overflow-y-auto">
        {/* With no room for the column beside the hours, said over them. */}
        {free && !useSideAllDay && (
          <p className="pointer-events-none sticky top-2 z-20 mx-auto -mb-7 h-7 w-fit rounded-full bg-surface-card px-3 text-[15px] leading-7 text-ink-800 dark:text-ink-100">A free day</p>
        )}
        {/* The hours, on the sky they really have. */}
        <div style={{ background: sky.background }}>
        {/* A little room above midnight, so the "12 AM" label — centred on
            its line like every other hour — isn't cut in half by the top
            of the grid. It carries the gutter's rule so that still runs
            unbroken to the top. */}
        <div aria-hidden="true" className="relative h-2.5">
          <div className="absolute inset-y-0 left-12 w-px bg-white/35 dark:bg-white/[0.08]" />
        </div>
        <TimedDropZone dateStr={dateStr} hourHeight={hourHeight}>
          {/* The vertical rule sits at the gutter's edge, lining up with
              the ground's own, so the grid reads as one column either way. */}
          <div className="pointer-events-none absolute bottom-0 left-12 top-0 w-px bg-white/35 dark:bg-white/[0.08]" />

          {HOURS.map((h) => (
            <div key={h}>
              {/* Label centred on the line, right-aligned so the gap to
                  the grid is the same for "1 AM" and "12 PM". */}
              <div
                className={cn("absolute left-0 w-12 -translate-y-1/2 select-none whitespace-nowrap pr-2 text-right text-[11px]", sky.label(h))}
                style={{ top: h * hourHeight }}
              >
                {sayHour(h)}
              </div>
              <div
                className={cn("absolute left-12 right-0 border-t", gridLine)}
                style={{ top: h * hourHeight }}
              />
            </div>
          ))}

          {isToday && <NowLine hourHeight={hourHeight} className="left-12 right-1" />}

          {/* Timed tasks. Empty space in this layer is the click-to-create
              target; the ghost shows where a click would land. */}
          <div
            className="absolute top-0 left-12 right-1 bottom-0 select-none"
            data-testid={`calendar-timed-${dateStr}`}
            {...timedSlot.handlers}
          >
            <SlotGhost minutes={timedSlot.hoverMinutes} hourHeight={hourHeight} />
            {timedSlot.drawn && <SlotGhost variant="draw" minutes={timedSlot.drawn.start} endMinutes={timedSlot.drawn.end} hourHeight={hourHeight} />}
            {dropPreview?.dateStr === dateStr && (
              <SlotGhost variant="drop" minutes={dropPreview.start} endMinutes={dropPreview.end} hourHeight={hourHeight} />
            )}
            <GapNote gap={timedSlot.hoverMinutes == null ? null : gapAt(laidOutTimed, timedSlot.hoverMinutes)} hourHeight={hourHeight} />
            {laidOutTimed.map((layout) => (
              <TimedEventBlock
                key={layout.began ? `${layout.task.id}-rest` : layout.task.id}
                layout={layout}
                hourHeight={hourHeight}
                minHeight={24}
                priorities={priorities}
                onTaskClick={onTaskClick}
                onToggleDone={onToggleDone}
                onResize={onResizeEnd}
                onResizeStart={onResizeStart}
              />
            ))}
          </div>
        </TimedDropZone>
        </div>
        {!useSideAllDay && (
          <Ground
            days={[{ dateStr, tasks: allDayTasks }]}
            collapsed={allDayCollapsed}
            onCollapsed={setAllDayCollapsed}
            onCreate={createAllDay}
            priorities={priorities}
            onTaskClick={onTaskClick}
            onToggleDone={onToggleDone}
            foot={late}
          />
        )}
      </div>
  );

  return (
    <TwoPane
      className={cn(CALENDAR_PANEL_HEIGHT, "-mx-[var(--gutter)]")}
      endClassName="dark land land-4"
      storageKey={ALLDAY_WIDTH_KEY}
      sized="end"
      narrow="start"
      minSize={MIN_ALLDAY_W}
      defaultSize={300}
      dividerTitle="Drag to resize — catches at 30 / 50 / 70%. Double-click for 50/50."
      start={timedColumn}
      end={
        useSideAllDay ? (
          <AllDayColumn
            dateStr={dateStr}
            allDayTasks={allDayTasks}
            priorities={priorities}
            onTaskClick={onTaskClick}
            onToggleDone={onToggleDone}
            onCreate={createAllDay}
            free={free}
            addLine={addLine}
            late={late}
          />
        ) : null
      }
    />
  );
}
