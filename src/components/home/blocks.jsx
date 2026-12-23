// @ts-nocheck
/**
 * @file What goes inside each block on Home. Every one is a small view
 * of something another page shows in full, and says where: its heading
 * is the link there (see pages/Home.jsx for which).
 *
 * Everything in a block can be acted on where it is: a task ticked,
 * opened or moved to another day, an event opened, a day on the week's
 * hills or the month's grid opened to see what is on it (DayPeek).
 *
 * The page is a landscape, and each block is a part of it: tasks stand on
 * their hill, the week is a ridge as high as each day is full, a tag is a
 * mountain as tall as its work, a finished task is a lit window, a pinned
 * note is a cloud, the schedule is a path through the day.
 *
 * The numbers come from lib/home-blocks.js. Nothing is worked out here.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns/format";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Peak, Village } from "@/components/sky/Scene";
import { hillPath, ridge } from "@/lib/sky";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { spacedTime } from "@/components/tasks/TaskForm/TimeInput";
import { taskPagePath } from "@/hooks/useTagFilter";
import { fromDateStr } from "@/lib/dates";
import { monthGrid } from "@/lib/home-blocks";
import { cn } from "@/lib/utils";

const quiet = "pt-1 text-[15px] text-ink-500 dark:text-ink-400";
const moreLink =
  "mt-1 inline-block rounded py-1 text-[14px] text-ink-600 underline decoration-1 underline-offset-4 outline-none hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/40 dark:text-ink-200 dark:hover:text-ink-50";
/** The block's own hill, a shade lighter: what is drawn on it is drawn in this. */
const LIT = "rgb(var(--land-edge-c))";
const SHADE = "color-mix(in srgb, rgb(var(--land-edge-c)) 48%, rgb(var(--land-c)))";

/** The current minute of the day, kept current, so "already over" is true as the day goes on. */
function useMinuteOfDay() {
  const read = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
  const [minute, setMinute] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setMinute(read()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return minute;
}

/**
 * Tasks standing on the hill, with "and N more" after them. A wide block
 * has them side by side.
 * @param {{ tasks: any[], most: number, to: string, empty: string, meta?: "date" | "time", late?: boolean, wide?: boolean, ui: any, priorities: any[] }} props
 */
export function TaskRows({ tasks, most, to, empty, meta = "date", late = false, wide = false, ui, priorities }) {
  if (!tasks.length) return <p className={quiet}>{empty}</p>;
  const shown = tasks.slice(0, most);
  const rest = tasks.length - shown.length;
  return (
    <div>
      <div className={cn("grid gap-x-8", wide && "sm:grid-cols-2 xl:grid-cols-4")}>
        {shown.map((task) => (
          <CompactTaskCard
            key={task.id}
            task={task}
            priorities={priorities}
            onToggleDone={ui.toggleDone}
            onEdit={ui.edit}
            onUpdate={ui.update}
            meta={meta}
            late={late}
            standing
          />
        ))}
      </div>
      {rest > 0 && (
        <Link to={to} className={moreLink}>
          and {rest} more
        </Link>
      )}
    </div>
  );
}

const rowHover =
  "outline-none transition-colors hover:bg-ink-50 focus-visible:bg-ink-50 dark:hover:bg-night-raised dark:focus-visible:bg-night-raised";

/**
 * One thing on the clock: when, a bar of its calendar's colour, what it
 * is. Pressing it opens it, a task or an event alike.
 */
function ClockRow({ row, over = false, onOpen, testid }) {
  const sub = row.isEvent ? row.calendar || "Calendar" : "Task";
  return (
    <button
      type="button"
      onClick={() => onOpen(row.task)}
      data-testid={testid}
      className={cn("flex w-full items-stretch gap-3 px-3 py-2 text-left", rowHover, over && "opacity-50")}
    >
      <span className="w-[4.25rem] shrink-0 pt-px text-[12px] tabular-nums text-ink-500 dark:text-ink-400">
        {row.start == null ? "All day" : spacedTime(row.time)}
      </span>
      {/* The calendar's own colour for an event; plain ink for a task. */}
      <span
        aria-hidden="true"
        className={cn("w-0.5 shrink-0 rounded-full", !(row.isEvent && row.color) && "bg-ink-300 dark:bg-ink-600")}
        style={row.isEvent && row.color ? { backgroundColor: row.color } : undefined}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink-900 dark:text-ink-100">{row.title || "Untitled"}</span>
        <span className="block truncate text-[11px] text-ink-400 dark:text-ink-500">
          {sub}
          {row.start != null && row.endTime ? ` · until ${spacedTime(row.endTime)}` : ""}
        </span>
      </span>
    </button>
  );
}

/**
 * Today on the clock, events and timed tasks: a path through the day with
 * a stop at each. What is behind you is fainter.
 */
export function ScheduleBlock({ rows, most = 8, wide = false, onOpen }) {
  const minute = useMinuteOfDay();
  if (!rows.length) return <p className={quiet}>Nothing on the clock today.</p>;
  // Short of room, what is already over goes first: the rest of the day is what matters.
  const isOver = (row) => row.start != null && (row.end ?? row.start) < minute;
  const ahead = rows.filter((row) => !isOver(row));
  const shown = rows.length <= most ? rows : (ahead.length >= most ? ahead : rows.slice(rows.length - most)).slice(0, most);
  const rest = rows.length - shown.length;
  return (
    <div>
      <ul className={cn("grid gap-x-8", wide && "sm:grid-cols-2 xl:grid-cols-4")}>
        {shown.map((row, i) => (
          <li key={row.id} className="relative">
            {/* The path on to the next stop. */}
            {!wide && i < shown.length - 1 && (
              <span aria-hidden="true" className="absolute left-[4.85rem] top-[1.55rem] h-full border-l-2 border-dotted border-ink-500 opacity-70 dark:border-ink-300" />
            )}
            <button
              type="button"
              onClick={() => onOpen(row.task)}
              data-testid={`home-schedule-${row.id}`}
              className={cn("group relative flex w-full items-start py-2 text-left outline-none", isOver(row) && "opacity-60")}
            >
              <span className="w-[4.4rem] shrink-0 whitespace-nowrap pt-0.5 text-[13px] font-medium tabular-nums text-ink-700 dark:text-ink-200">
                {row.start == null ? "All day" : spacedTime(row.time)}
              </span>
              {/* The calendar's own colour for an event; an open ring for a task. */}
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2",
                  row.isEvent ? "border-white/70 bg-ink-700 dark:bg-ink-200" : "border-ink-700 bg-surface-card dark:border-ink-100",
                )}
                style={row.isEvent && row.color ? { backgroundColor: row.color } : undefined}
              />
              <span className="min-w-0 flex-1 pl-3">
                <span className="line-clamp-2 text-[17px] font-medium leading-[1.3] text-ink-900 underline-offset-4 group-hover:underline group-focus-visible:underline dark:text-ink-50 sm:text-base">{row.title || "Untitled"}</span>
                <span className="block truncate text-[13px] text-ink-500 dark:text-ink-300">
                  {[row.isEvent ? row.calendar || "Calendar" : "Task", row.start != null && row.endTime ? `until ${spacedTime(row.endTime)}` : ""].filter(Boolean).join(", ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <Link to="/Calendar" className={moreLink}>
          and {rest} more
        </Link>
      )}
    </div>
  );
}

/**
 * What is on one day, in a small panel that opens from the day itself (a
 * bar of the week, a day of the month): its events and open tasks, each
 * usable where it is, a way to add a task on that day, and the way to the
 * calendar's own view of it.
 *
 * `children` is the one element that opens it.
 *
 * @param {{ day: string, agendaFor: (day: string) => { tasks: any[], events: any[] }, ui: any, priorities: any[], children: import("react").ReactElement }} props
 */
export function DayPeek({ day, agendaFor, ui, priorities, children }) {
  const [open, setOpen] = useState(false);
  const agenda = open ? agendaFor(day) : null;
  const nothing = agenda && agenda.tasks.length + agenda.events.length === 0;
  // Opening a task's form takes over from the panel.
  const openTask = (task) => { setOpen(false); ui.edit(task); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[19rem] max-w-[calc(100vw-2rem)] p-0" data-testid={`home-peek-${day}`}>
        <h3 className="px-3 pb-2 pt-3 text-[13px] font-semibold text-ink-900 dark:text-ink-100">{format(fromDateStr(day), "EEEE, MMMM d")}</h3>
        {nothing ? (
          <p className="px-3 pb-3 text-[13px] text-ink-400 dark:text-ink-500">Nothing on this day.</p>
        ) : (
          agenda && (
            <div className="max-h-64 divide-y divide-border-hairline overflow-y-auto border-t border-border-hairline">
              {agenda.events.map((row) => (
                <ClockRow key={row.id} row={row} onOpen={openTask} />
              ))}
              {agenda.tasks.map((task) => (
                <CompactTaskCard
                  key={task.id}
                  task={task}
                  priorities={priorities}
                  onToggleDone={ui.toggleDone}
                  onEdit={openTask}
                  onUpdate={ui.update}
                  meta="time"
                />
              ))}
            </div>
          )
        )}
        <div className="flex items-center justify-between gap-2 border-t border-border-hairline px-1.5 py-1.5">
          <Button type="button" variant="ghost" className="h-8 gap-1.5 px-2 text-[13px]" onClick={() => { setOpen(false); ui.openNew({ due_date: day }); }}>
            <Plus className="h-3.5 w-3.5" />
            New task
          </Button>
          <Link
            to={`/Calendar?date=${day}&view=day`}
            className="rounded px-2 py-1 text-[12px] text-ink-500 outline-none transition-colors hover:text-ink-900 focus-visible:underline dark:text-ink-400 dark:hover:text-ink-100"
          >
            Open in Calendar
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A smooth ridge through points, filled down to `floor`. @param {Array<[number, number]>} points @param {number} floor */
function ridgeThrough(points, floor) {
  const line = points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    const mid = (px + x) / 2;
    return `C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  });
  return `M${points[0][0]} ${points[0][1]}${line.join("")}V${floor}H${points[0][0]}Z`;
}

/** How high the ridge stands on a day, in percent of the drawing: a day with nothing is a valley. */
const heightOf = (count, most) => (count ? 26 + (count / most) * 54 : 9);

/**
 * The next seven days as a ridge: the more there is on a day, the higher
 * it stands. The sun is over today. Each day opens (DayPeek).
 */
export function WeekBlock({ days, agendaFor, ui, priorities }) {
  const most = Math.max(1, ...days.map((day) => day.count));
  const highs = days.map((day) => heightOf(day.count, most));
  // A dip between one day and the next, so each day is a hill of its own.
  const points = [[0, 100 - highs[0] * 0.7]];
  highs.forEach((high, i) => {
    points.push([(i + 0.5) * 100, 100 - high]);
    points.push([(i + 1) * 100, 100 - Math.min(high, highs[i + 1] ?? high) * 0.78]);
  });
  return (
    <div className="relative flex min-h-[11rem] flex-1 flex-col">
      <div className="pointer-events-none absolute inset-x-0 bottom-7 top-0" aria-hidden="true">
        <svg viewBox="0 0 700 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path d={ridgeThrough(points, 100)} fill={LIT} />
          <path d={ridgeThrough(points.map(([x, y], i) => [i ? x + 8 : 0, Math.min(99, y + 7)]), 100)} fill={SHADE} />
        </svg>
      </div>
      <div className="relative flex flex-1 items-stretch" role="list" aria-label="Tasks due on each of the next seven days">
        {days.map((day, i) => {
          const says = `${format(day.date, "EEEE")}: ${day.count} ${day.count === 1 ? "task" : "tasks"}`;
          return (
            <div key={day.key} role="listitem" aria-label={says} data-testid={`home-day-${day.key}`} className="flex min-w-0 flex-1">
              <DayPeek day={day.key} agendaFor={agendaFor} ui={ui} priorities={priorities}>
                <button
                  type="button"
                  aria-label={`${says}. Show the day`}
                  className="group/day flex w-full min-w-0 flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <span className="relative w-full flex-1">
                    <span
                      className={cn(
                        "absolute left-1/2 flex h-7 min-w-7 -translate-x-1/2 items-center justify-center rounded-full px-1 text-[15px] font-semibold tabular-nums transition-colors",
                        // Sun means "now": only today has it.
                        day.isToday ? "bg-sun-400 text-ink-900" : "text-ink-900 group-hover/day:bg-surface-card group-data-[state=open]/day:bg-surface-card dark:text-ink-50",
                      )}
                      style={{ bottom: `calc(${highs[i]}% + 4px)` }}
                    >
                      {day.count}
                    </span>
                  </span>
                  <span className={cn("h-7 shrink-0 pt-1.5 text-[13px] leading-none underline-offset-4 group-hover/day:underline", day.isToday ? "font-semibold text-ink-900 dark:text-ink-50" : "text-ink-600 dark:text-ink-300")}>
                    {day.isToday ? "Today" : day.label}
                  </span>
                </button>
              </DayPeek>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Tags, busiest first: a mountain each, as tall as its open work, and each a link to its tasks. */
export function TagsBlock({ ranking, most = 8 }) {
  if (!ranking.length) return <p className={quiet}>Tag a task and its mountain stands here.</p>;
  const shown = ranking.slice(0, most);
  const rest = ranking.length - shown.length;
  return (
    <div className="flex flex-1 flex-col">
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(4.6rem,1fr))] gap-y-5">
        {shown.map((row) => (
          <li key={row.tag} className="min-w-0">
            <Link
              to={taskPagePath("/Active", row.tag)}
              aria-label={`${row.tag}: ${row.count} open ${row.count === 1 ? "task" : "tasks"}`}
              data-testid={`home-tag-${row.tag}`}
              className="group/tag block rounded-lg text-center outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="block h-[6.5rem] w-full overflow-visible transition-transform duration-200 [transform-origin:bottom] group-hover/tag:scale-y-105 motion-reduce:transition-none">
                <Peak x={50} base={100} width={52 + row.share * 26} height={22 + row.share * 76} snow={row.share > 0.55} lit={LIT} shade={SHADE} />
              </svg>
              <span className="block truncate border-t-2 px-1 pt-1.5 text-[14px] text-ink-800 underline-offset-4 group-hover/tag:underline dark:text-ink-100" style={{ borderColor: LIT }}>
                {row.tag} <span className="tabular-nums text-ink-500 dark:text-ink-300">{row.count}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {rest > 0 && <p className="pt-3 text-[13px] text-ink-500 dark:text-ink-400">and {rest} more under Tags, at the top</p>}
    </div>
  );
}

/** The street's hill, and how many houses fit along it. */
const STREET = ridge({ width: 560, y: 72, amp: 16, seed: 21 });
const STREET_FILL = hillPath(STREET, 112);
const HOMES = 14;

/**
 * How the week is going: a street with a window lit for each task
 * finished, out of everything due before the week ends; then the last few
 * finished, each still a task that can be opened or unticked.
 */
export function DoneBlock({ progress, recent = [], most = 3, wide = false, ui, priorities }) {
  const { done, left, total } = progress;
  const shown = recent.slice(0, most);
  const rest = recent.length - shown.length;
  const homes = Math.min(HOMES, Math.max(5, total));
  // One window a task while they fit, and a share of the street after that.
  const lights = total <= HOMES ? done : Math.max(done ? 1 : 0, Math.round((done / total) * homes));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="flex items-baseline gap-2">
        <span className="text-[2.1rem] font-semibold leading-none tracking-tight tabular-nums text-ink-900 dark:text-ink-50" data-testid="home-done-number">{done}</span>
        <span className="text-[15px] text-ink-600 dark:text-ink-200">{done === 1 ? "task finished" : "tasks finished"}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label="Finished this week, out of everything due by Saturday"
        className="-mt-1 max-w-[26rem]"
      >
        <svg viewBox="0 24 560 88" aria-hidden="true" className="block w-full [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
          <defs><linearGradient id="home-street" x1="0" x2="0" y1="0" y2="1"><stop offset=".15" style={{ stopColor: LIT }} /><stop offset="1" style={{ stopColor: LIT, stopOpacity: 0 }} /></linearGradient></defs>
          <Village line={STREET} homes={homes} lights={lights} from={50} to={510} size={1.25} fill={LIT} />
          <path d={STREET_FILL} fill="url(#home-street)" />
        </svg>
      </div>
      <p className="pt-1 text-[14px] text-ink-600 dark:text-ink-300">
        {left === 0 ? (
          "Nothing else due this week."
        ) : (
          <Link to="/Active" className="rounded underline-offset-4 outline-none hover:underline focus-visible:underline">
            {left} still due by Saturday
          </Link>
        )}
      </p>
      {shown.length > 0 && (
        <div className="pt-2">
          <div data-testid="home-done-recent" className={cn("grid gap-x-8", wide && "sm:grid-cols-2 xl:grid-cols-4")}>
            {shown.map((task) => (
              <CompactTaskCard
                key={task.id}
                task={task}
                priorities={priorities}
                onToggleDone={ui.toggleDone}
                onEdit={ui.edit}
                onUpdate={ui.update}
                standing
              />
            ))}
          </div>
          {rest > 0 && (
            <Link to="/Completed" className={moreLink}>
              and {rest} more
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** Pinned notes, each a cloud that opens in Notes. */
export function NotesBlock({ notes, most = 5 }) {
  if (!notes.length) return <p className={quiet}>Pin a note and it floats here.</p>;
  const shown = notes.slice(0, most);
  const rest = notes.length - shown.length;
  return (
    <div>
      <ul className="flex flex-wrap gap-x-4 gap-y-7 pt-6">
        {shown.map((note, i) => {
          const edited = note.updated_date ? new Date(note.updated_date) : null;
          return (
            <li key={note.id} className={cn("isolate min-w-0 max-w-full", i % 3 === 1 && "mt-2")}>
              <Link
                to={`/Notes?note=${encodeURIComponent(note.id)}`}
                data-testid={`home-note-${note.id}`}
                className="cloud relative block min-w-[8.5rem] max-w-[18rem] rounded-[1.4rem] px-5 pb-2 pt-1.5 outline-none transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-sun-400 motion-reduce:transition-none"
              >
                <span className="block truncate text-[15px] font-medium underline-offset-4">{note.title || "Untitled"}</span>
                {edited && !Number.isNaN(edited.getTime()) && (
                  <span className="block text-[12px] leading-tight tabular-nums text-[var(--cloud-quiet)]">{format(edited, "MMM d")}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <Link to="/Notes" className={cn(moreLink, "mt-3")}>
          and {rest} more
        </Link>
      )}
    </div>
  );
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const monthArrow =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-500 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:bg-selected dark:text-ink-400 dark:hover:text-ink-100";

/** What a day's mark says, for someone who can't see it. */
function daySays(day) {
  const parts = [format(fromDateStr(day.key), "EEEE, MMMM d")];
  if (day.isToday) parts.push("today");
  if (day.count) parts.push(`${day.count} ${day.count === 1 ? "task" : "tasks"} ${day.late ? "overdue" : "due"}`);
  if (day.hasEvent) parts.push("has events");
  return parts.join(", ");
}

/**
 * A month at a glance. Every day opens (DayPeek), and the arrows turn
 * to another month.
 *
 * A mark under a day always means the same thing, and the line under
 * the grid says which: a dot is tasks due that day (red once the day has
 * passed with any still open), a ring is a day with only calendar events.
 */
export function MonthBlock({ open, todayStart, eventsOn, agendaFor, ui, priorities }) {
  const [offset, setOffset] = useState(0);
  const grid = useMemo(() => monthGrid(open, todayStart, offset, eventsOn), [open, todayStart, offset, eventsOn]);
  const days = grid.weeks.flat().filter((day) => day.inMonth);
  const legend = [
    days.some((day) => day.count && !day.late) && { key: "due", mark: "bg-ink-400 dark:bg-ink-400", text: "Tasks due" },
    days.some((day) => day.late) && { key: "late", mark: "bg-red-500 dark:bg-red-400", text: "Overdue" },
    days.some((day) => day.hasEvent && !day.count) && { key: "event", mark: "border border-ink-400 dark:border-ink-400", text: "Events" },
  ].filter(Boolean);

  return (
    <div className="-mx-1 flex min-h-0 max-w-[34rem] flex-1 flex-col">
      <div className="flex items-center gap-1 px-1 pb-1">
        <p className="mr-auto text-[15px] font-medium text-ink-800 dark:text-ink-100" aria-live="polite" data-testid="home-month-label">{grid.label}</p>
        {!grid.isThisMonth && (
          <button
            type="button"
            className="mr-0.5 rounded-md px-2 py-1 text-[12px] text-ink-500 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:bg-selected dark:text-ink-400 dark:hover:text-ink-100"
            onClick={() => setOffset(0)}
          >
            This month
          </button>
        )}
        <button type="button" className={monthArrow} aria-label="Previous month" title="Previous month" onClick={() => setOffset((value) => value - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button type="button" className={monthArrow} aria-label="Next month" title="Next month" onClick={() => setOffset((value) => value + 1)}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-[13px] text-ink-500 dark:text-ink-300" aria-hidden="true">
        {WEEKDAYS.map((name) => (
          <span key={name} className="pb-1">{name.slice(0, 2)}</span>
        ))}
      </div>
      <div className="grid flex-1 auto-rows-fr grid-cols-7 text-[12px] tabular-nums">
        {grid.weeks.flat().map((day) =>
          day.inMonth ? (
            <DayPeek key={day.key} day={day.key} agendaFor={agendaFor} ui={ui} priorities={priorities}>
              <button
                type="button"
                data-testid={`home-month-${day.key}`}
                data-due={day.count || undefined}
                data-late={day.late || undefined}
                data-event={day.hasEvent || undefined}
                aria-label={daySays(day)}
                className={cn("flex min-h-[2.5rem] flex-col items-center justify-center gap-[3px] rounded-xl data-[state=open]:bg-selected", "outline-none transition-colors hover:bg-selected focus-visible:bg-selected")}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-[14px]",
                    // Sun means "now".
                    day.isToday
                      ? "bg-sun-400 font-semibold text-ink-900"
                      : day.count || day.hasEvent
                        ? "bg-[rgb(var(--land-edge-c))] font-medium text-ink-900 dark:text-ink-50"
                        : "text-ink-600 dark:text-ink-300",
                  )}
                >
                  {day.day}
                </span>
                <span
                  className={cn(
                    "h-1 w-1 rounded-full",
                    day.late
                      ? "bg-red-500 dark:bg-red-400"
                      : day.count
                        ? "bg-ink-400 dark:bg-ink-400"
                        : day.hasEvent
                          ? "border border-ink-400 dark:border-ink-400"
                          : "bg-transparent",
                  )}
                />
              </button>
            </DayPeek>
          ) : (
            // Another month's days only fill the week out: no number to press, no mark.
            <span key={day.key} aria-hidden="true" className="flex min-h-[2.5rem] flex-col items-center justify-center gap-[3px] opacity-40">
              <span className="flex h-7 w-7 items-center justify-center text-[14px]">{day.day}</span>
              <span className="h-1 w-1" />
            </span>
          ),
        )}
      </div>

      {legend.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 px-1 pt-2 text-[13px] text-ink-500 dark:text-ink-300" data-testid="home-month-legend">
          {legend.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", item.mark)} />
              {item.text}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
