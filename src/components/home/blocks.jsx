// @ts-nocheck
/**
 * @file What goes inside each block on Home. Every one is a small view
 * of something another page shows in full, and says where: its heading
 * is the link there (see pages/Home.jsx for which).
 *
 * Everything in a block can be acted on where it is: a task ticked,
 * opened or moved to another day, an event opened, a day on the week's
 * bars or the month's grid opened to see what is on it (DayPeek).
 *
 * The numbers come from lib/home-blocks.js. Nothing is worked out here.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns/format";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import CompactTaskCard from "@/components/tasks/CompactTaskCard";
import { spacedTime } from "@/components/tasks/TaskForm/TimeInput";
import { taskPagePath } from "@/hooks/useTagFilter";
import { fromDateStr } from "@/lib/dates";
import { monthGrid } from "@/lib/home-blocks";
import { cn } from "@/lib/utils";

const quiet = "px-3 pb-4 pt-0.5 text-[13px] text-ink-400 dark:text-ink-500";
const moreLink =
  "block border-t border-border-hairline px-3 py-2 text-[12px] text-ink-500 outline-none transition-colors hover:text-ink-900 focus-visible:underline dark:text-ink-400 dark:hover:text-ink-100";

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
 * A short list of task rows with "and N more" under it.
 * @param {{ tasks: any[], most: number, to: string, empty: string, meta?: "date" | "time", late?: boolean, ui: any, priorities: any[] }} props
 */
export function TaskRows({ tasks, most, to, empty, meta = "date", late = false, ui, priorities }) {
  if (!tasks.length) return <p className={quiet}>{empty}</p>;
  const shown = tasks.slice(0, most);
  const rest = tasks.length - shown.length;
  return (
    <div className="overflow-hidden rounded-b-xl border-t border-border-hairline">
      <div className="divide-y divide-border-hairline">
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

/** Today on the clock: events and timed tasks. */
export function ScheduleBlock({ rows, most = 8, onOpen }) {
  const minute = useMinuteOfDay();
  if (!rows.length) return <p className={quiet}>Nothing on the clock today.</p>;
  // Short of room, what is already over goes first: the rest of the day is what matters.
  const isOver = (row) => row.start != null && (row.end ?? row.start) < minute;
  const ahead = rows.filter((row) => !isOver(row));
  const shown = rows.length <= most ? rows : (ahead.length >= most ? ahead : rows.slice(rows.length - most)).slice(0, most);
  const rest = rows.length - shown.length;
  return (
    <ul className="overflow-hidden rounded-b-xl border-t border-border-hairline">
      {shown.map((row) => (
        <li key={row.id} className="border-b border-border-hairline last:border-b-0">
          <ClockRow row={row} over={isOver(row)} onOpen={onOpen} testid={`home-schedule-${row.id}`} />
        </li>
      ))}
      {rest > 0 && (
        <li>
          <Link to="/Calendar" className={cn(moreLink, "border-t-0")}>
            and {rest} more
          </Link>
        </li>
      )}
    </ul>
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

/** Seven bars: how many tasks fall on each of the next seven days. Each opens its day. */
export function WeekBlock({ days, agendaFor, ui, priorities }) {
  const most = Math.max(1, ...days.map((day) => day.count));
  return (
    <div className="flex h-full min-h-[7.5rem] items-stretch gap-1 px-2.5 pb-2.5 pt-1" role="list" aria-label="Tasks due on each of the next seven days">
      {days.map((day) => {
        const says = `${format(day.date, "EEEE")}: ${day.count} ${day.count === 1 ? "task" : "tasks"}`;
        return (
          <div key={day.key} role="listitem" aria-label={says} data-testid={`home-day-${day.key}`} className="flex min-w-0 flex-1">
            <DayPeek day={day.key} agendaFor={agendaFor} ui={ui} priorities={priorities}>
              <button
                type="button"
                aria-label={`${says}. Show the day`}
                className={cn(
                  "group/day flex h-full w-full min-w-0 flex-col items-center justify-end gap-1 rounded-lg px-1 pb-1 pt-1.5 data-[state=open]:bg-ink-50 dark:data-[state=open]:bg-night-raised",
                  rowHover,
                )}
              >
                <span className={cn("text-[11px] tabular-nums", day.count ? "text-ink-700 dark:text-ink-200" : "text-ink-300 dark:text-ink-600")}>{day.count}</span>
                <span className="flex w-full max-w-[2.5rem] flex-1 items-end">
                  {/* Every bar is the same shape, an empty day's included: only its height and colour say anything. */}
                  <span
                    className={cn(
                      "block w-full rounded-[4px]",
                      // Sun means "now": only today's bar is yellow.
                      day.isToday && day.count
                        ? "bg-sun-400"
                        : day.count
                          ? "bg-ink-200 group-hover/day:bg-ink-300 dark:bg-ink-700 dark:group-hover/day:bg-ink-600"
                          : "bg-ink-100 dark:bg-night-raised",
                    )}
                    style={{ height: day.count ? `${Math.max(10, Math.round((day.count / most) * 100))}%` : "4px" }}
                  />
                </span>
                <span className={cn("text-[11px]", day.isToday ? "font-semibold text-ink-900 dark:text-ink-100" : "text-ink-400 dark:text-ink-500")}>
                  {day.isToday ? "Today" : day.label}
                </span>
              </button>
            </DayPeek>
          </div>
        );
      })}
    </div>
  );
}

/** Tags, busiest first, each a link to its tasks. */
export function TagsBlock({ ranking, most = 8 }) {
  if (!ranking.length) return <p className={quiet}>Tag a task and it is counted here.</p>;
  const shown = ranking.slice(0, most);
  const rest = ranking.length - shown.length;
  return (
    <div className="overflow-hidden rounded-b-xl pb-1.5">
      <ol>
        {shown.map((row) => (
          <li key={row.tag}>
            <Link
              to={taskPagePath("/Active", row.tag)}
              aria-label={`${row.tag}: ${row.count} open ${row.count === 1 ? "task" : "tasks"}`}
              data-testid={`home-tag-${row.tag}`}
              className={cn("flex items-center gap-3 px-3 py-1.5", rowHover)}
            >
              <span className="w-24 shrink-0 truncate text-[13px] text-ink-800 dark:text-ink-200">{row.tag}</span>
              <span className="h-1.5 min-w-0 flex-1 rounded-full bg-ink-100 dark:bg-night-raised">
                <span className="block h-full rounded-full bg-ink-400 dark:bg-ink-400" style={{ width: `${Math.max(4, Math.round(row.share * 100))}%` }} />
              </span>
              <span className="w-6 shrink-0 text-right text-[12px] tabular-nums text-ink-500 dark:text-ink-400">{row.count}</span>
            </Link>
          </li>
        ))}
      </ol>
      {rest > 0 && <p className="px-3 pb-1 pt-1.5 text-[12px] text-ink-400 dark:text-ink-500">and {rest} more under Tags, at the top</p>}
    </div>
  );
}

/**
 * How the week is going: finished, and still to do before it ends; then
 * the last few finished, each still a task that can be opened or unticked.
 */
export function DoneBlock({ progress, recent = [], most = 3, ui, priorities }) {
  const { done, left, total } = progress;
  const share = total ? Math.round((done / total) * 100) : 0;
  const shown = recent.slice(0, most);
  const rest = recent.length - shown.length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 pb-3.5 pt-0.5">
        <p className="flex items-baseline gap-2">
          <span className="text-[1.75rem] font-[650] leading-none tracking-tight tabular-nums text-ink-900 dark:text-ink-100" data-testid="home-done-number">{done}</span>
          <span className="text-[13px] text-ink-500 dark:text-ink-400">{done === 1 ? "task finished" : "tasks finished"}</span>
        </p>
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-100 dark:bg-night-raised"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label="Finished this week, out of everything due by Saturday"
        >
          {/* Sun means "done". */}
          <div className="h-full rounded-full bg-sun-400" style={{ width: `${share}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-ink-400 dark:text-ink-500">
          {left === 0 ? (
            "Nothing else due this week."
          ) : (
            <Link to="/Active" className="rounded outline-none transition-colors hover:text-ink-900 focus-visible:underline dark:hover:text-ink-100">
              {left} still due by Saturday
            </Link>
          )}
        </p>
      </div>
      {shown.length > 0 && (
        <div className="overflow-hidden rounded-b-xl border-t border-border-hairline">
          <div className="divide-y divide-border-hairline" data-testid="home-done-recent">
            {shown.map((task) => (
              <CompactTaskCard
                key={task.id}
                task={task}
                priorities={priorities}
                onToggleDone={ui.toggleDone}
                onEdit={ui.edit}
                onUpdate={ui.update}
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

/** Pinned notes; each opens in Notes. */
export function NotesBlock({ notes, most = 5 }) {
  if (!notes.length) return <p className={quiet}>Pin a note and it appears here.</p>;
  const shown = notes.slice(0, most);
  const rest = notes.length - shown.length;
  return (
    <div className="overflow-hidden rounded-b-xl border-t border-border-hairline">
      <ul className="divide-y divide-border-hairline">
        {shown.map((note) => {
          const edited = note.updated_date ? new Date(note.updated_date) : null;
          return (
            <li key={note.id}>
              <Link
                to={`/Notes?note=${encodeURIComponent(note.id)}`}
                data-testid={`home-note-${note.id}`}
                className={cn("flex min-h-[2.5625rem] items-center gap-3 px-3 py-2", rowHover)}
              >
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-900 dark:text-ink-100">{note.title || "Untitled"}</span>
                {edited && !Number.isNaN(edited.getTime()) && (
                  <span className="shrink-0 text-[11px] tabular-nums text-ink-400 dark:text-ink-500">{format(edited, "MMM d")}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <Link to="/Notes" className={moreLink}>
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
    <div className="flex min-h-0 flex-1 flex-col px-2 pb-2.5 pt-0.5">
      <div className="flex items-center gap-1 px-1 pb-1">
        <p className="mr-auto text-[13px] font-medium text-ink-800 dark:text-ink-200" aria-live="polite" data-testid="home-month-label">{grid.label}</p>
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

      <div className="grid grid-cols-7 text-center text-[11px] text-ink-400 dark:text-ink-500" aria-hidden="true">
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
                className={cn("flex min-h-[2.25rem] flex-col items-center justify-center gap-[3px] rounded-lg data-[state=open]:bg-ink-50 dark:data-[state=open]:bg-night-raised", rowHover)}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full",
                    // Sun means "now".
                    day.isToday ? "bg-sun-400 font-semibold text-ink-900" : "text-ink-700 dark:text-ink-200",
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
            <span key={day.key} aria-hidden="true" className="flex min-h-[2.25rem] flex-col items-center justify-center gap-[3px] text-ink-300 dark:text-ink-700">
              <span className="flex h-6 w-6 items-center justify-center">{day.day}</span>
              <span className="h-1 w-1" />
            </span>
          ),
        )}
      </div>

      {legend.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 px-1 pt-2 text-[11px] text-ink-400 dark:text-ink-500" data-testid="home-month-legend">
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
