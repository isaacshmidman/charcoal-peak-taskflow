// @ts-nocheck
/**
 * @file A note as a schedule: the day in slots, each with a start, an end
 * and what's happening then. Shown in place of the note's text while the
 * note's Schedule switch is on (the text is kept, untouched).
 *
 * A schedule can run past midnight, or over several days (up to two
 * weeks): each day after the first has its own heading, the times just keep
 * going, and an end on the next day says so. Give the first day a date and
 * the headings say which days they are; without one, it's any day.
 *
 * Down the left edge runs the sky at each slot's hours, from the real
 * sunrise and sunset where the person is, with the sun (or the moon, once
 * it has set) at now.
 *
 * Times are changed by typing into them (TimeField). As soon as one is
 * finished the schedule adjusts around it (backend/lib/schedule.js): an
 * end moves the slots after it, a start the slots before it, or only the
 * neighbouring slot, per Advanced settings. What else moved shows in a
 * toast with Undo.
 */
import { Fragment, useCallback, useMemo, useRef, useState } from "react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { CalendarDays, MoreHorizontal, Plus, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SunMoon from "@/components/sky/SunMoon";
import { useSky } from "@/hooks/useSky";
import { fromDateStr, toDateStr } from "@/lib/dates";
import {
  DAY,
  MAX_DAYS,
  MAX_SLOT_TEXT,
  changeEnd,
  changeStart,
  dayOf,
  dayOfEnd,
  daysOf,
  momentIn,
  nearestTime,
  removeSlot,
  setDate,
  setDayBounds,
  setDays,
  splitSlot,
} from "@/lib/schedule";
import { dayGradient, sunTimes } from "@/lib/sun";
import { sayMinutes } from "@/lib/clock";
import { sayRange } from "@/lib/schedule-words";
import { useTheme } from "@/lib/ThemeProvider";
import { cn } from "@/lib/utils";
import TimeField from "./TimeField";
import { indexOf } from "./useScheduleEditor";

/**
 * @param {{
 *   schedule: import("@/lib/schedule").Schedule,
 *   editor: ReturnType<typeof import("./useScheduleEditor").useScheduleEditor>,
 *   noteHasText?: boolean,
 *   justBegun?: boolean,  turned on over the words just now, for the first time
 *   onShowText?: () => void,
 * }} props
 */
export default function ScheduleBuilder({ schedule, editor, noteHasText, justBegun, onShowText }) {
  const sky = useSky();
  const { isDark } = useTheme();
  const textRefs = useRef(new Map());

  // Enter in a slot's text moves to the next slot, like a list.
  const focusText = (id) => textRefs.current.get(id)?.focus();

  const now = schedule.now ? momentIn(schedule, sky.now) : null;
  const days = daysOf(schedule);
  // Without a date it is any day, so it gets today's sun.
  const today = toDateStr(sky.now);
  const firstDay = schedule.date || today;
  const sunOn = useCallback((day) => sunTimes(addDays(fromDateStr(firstDay), day)), [firstDay]);
  const headed = days > 1 || Boolean(schedule.date);

  const reshape = (change, done) => {
    const refused = editor.apply(change, { done, quiet: true });
    if (refused) editor.problem(refused);
  };

  return (
    <div className="px-2 pb-8 pt-1 sm:px-3" data-testid="schedule-builder">
      {noteHasText && justBegun && (
        <div role="status" className="mb-2 flex flex-wrap items-center gap-x-3 rounded-lg bg-selected px-3 py-2 text-sm text-ink-700 dark:text-ink-200">
          <p>This note’s text is kept. Turn Schedule off to see it.</p>
          {onShowText && (
            <button type="button" onClick={onShowText} className="min-h-8 font-semibold underline underline-offset-4 [@media(pointer:coarse)]:min-h-10">
              Show it now
            </button>
          )}
        </div>
      )}
      <ol aria-label="Schedule">
        {schedule.slots.map((slot, index) => {
          const day = dayOf(slot.start);
          const opensDay = headed && (index === 0 || dayOf(schedule.slots[index - 1].start) < day);
          return (
          <Fragment key={slot.id}>
          {opensDay && (
            <DayHeading
              day={day}
              days={days}
              schedule={schedule}
              editor={editor}
              onRemove={day > 0 && day === days - 1 ? () => reshape((s) => setDayBounds(s, s.slots[0].start, day * DAY), "It ends at midnight now.") : undefined}
            />
          )}
          <Slot
            slot={slot}
            now={now != null && slot.start <= now && now < slot.end ? now : null}
            sunUp={sky.up}
            sky={{ sun: sunOn, dark: isDark }}
            first={index === 0}
            last={index === schedule.slots.length - 1}
            until={schedule.slots[index + 1]?.start ?? slot.end}
            editor={editor}
            textRef={(el) => {
              if (el) textRefs.current.set(slot.id, el);
              else textRefs.current.delete(slot.id);
            }}
            onNext={() => {
              const nextSlot = schedule.slots[index + 1];
              if (nextSlot) focusText(nextSlot.id);
            }}
          />
          </Fragment>
          );
        })}
      </ol>
      {days < MAX_DAYS && (
        <button
          type="button"
          data-testid="schedule-add-day"
          onClick={() => reshape((s) => setDays(s, days + 1), days === 1 ? "It goes on into the next day." : `It’s ${days + 1} days long.`)}
          className="mt-2 flex h-9 [@media(pointer:coarse)]:h-11 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-500 transition-colors hover:bg-selected hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100"
        >
          <Plus className="h-4 w-4" />
          {days === 1 ? "Go on into the next day" : "Add another day"}
        </button>
      )}
      {noteHasText && !justBegun && (
        <p className="px-2 pt-4 text-xs text-ink-400 dark:text-ink-500">
          This note’s text is kept. Turn Schedule off to see it.
        </p>
      )}
    </div>
  );
}

/**
 * The line a day starts with. The first one also sets which day it is; the
 * last one can be taken off again.
 */
function DayHeading({ day, days, schedule, editor, onRemove }) {
  const [picking, setPicking] = useState(false);
  const date = schedule.date ? addDays(fromDateStr(schedule.date), day) : null;
  // One night that runs over midnight isn't "day 2" of anything.
  const overnight = days === 2 && schedule.slots[schedule.slots.length - 1].end - schedule.slots[0].start <= DAY;
  const name = date ? format(date, "EEEE, MMM d") : day === 0 ? (overnight ? "The first day" : "Day 1") : overnight ? "The next day" : `Day ${day + 1}`;
  const pick = (next, done) => {
    editor.apply((s) => setDate(s, next), { done, quiet: true });
    setPicking(false);
  };
  return (
    <li data-testid="schedule-day" className={cn("flex h-11 items-end gap-2 pb-1.5 pl-4 [@media(pointer:coarse)]:h-14", day > 0 && "mt-1")}>
      <h3 className="text-base font-semibold leading-none tracking-tight text-ink-900 dark:text-ink-100">{name}</h3>
      {day === 0 && (
        <Popover open={picking} onOpenChange={setPicking}>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-testid="schedule-date"
              className="-mb-1 flex h-6 [@media(pointer:coarse)]:h-10 items-center gap-1 rounded-md px-1.5 text-xs text-ink-500 transition-colors hover:bg-selected hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              {date ? "Change the date" : "Set a date"}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-2">
            <Calendar
              mode="single"
              selected={date || undefined}
              defaultMonth={date || undefined}
              onSelect={(picked) => picked && pick(toDateStr(picked), `It starts on ${format(picked, "EEE, MMM d")}.`)}
              showOutsideDays
              fixedWeeks
            />
            {date && (
              <button
                type="button"
                onClick={() => pick(null, "It can be any day now.")}
                className="mt-1 h-8 w-full rounded-md text-xs text-ink-500 hover:bg-selected hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100"
              >
                No date
              </button>
            )}
          </PopoverContent>
        </Popover>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          title="Take this day off"
          data-testid="schedule-remove-day"
          className="-mb-1 ml-auto flex h-7 w-7 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-selected hover:text-ink-900 dark:text-ink-500 dark:hover:text-ink-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

function Slot({ slot, now, sunUp, sky, first, last, until, editor, textRef, onNext }) {
  const isNow = now != null;
  const range = sayRange(slot);
  const later = dayOfEnd(slot.end) - dayOf(slot.start);
  // The hours this row stands for, up to the next one's start, so the sky
  // runs down the page without a break.
  const rail = useMemo(() => dayGradient({ from: slot.start, to: until, ...sky }), [slot.start, until, sky.sun, sky.dark]); // eslint-disable-line react-hooks/exhaustive-deps
  const commitStart = (minutes) => editor.apply((s) => changeStart(s, indexOf(s, slot.id), minutes), { editedId: slot.id });
  const commitEnd = (minutes) => editor.apply((s) => changeEnd(s, indexOf(s, slot.id), minutes), { editedId: slot.id });

  return (
    <li
      data-testid="schedule-slot"
      data-now={isNow ? "true" : undefined}
      aria-current={isNow ? "time" : undefined}
      // On a phone the times fill the width, so what's happening gets a
      // line of its own under them; wider, it all sits on one line.
      className={cn(
        "group relative flex flex-wrap items-center gap-x-2 border-b border-border-hairline py-1 pl-4 pr-0.5 sm:flex-nowrap sm:gap-x-3 [@media(pointer:coarse)]:min-h-11",
        isNow && "bg-selected"
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute -bottom-px left-0 top-0 w-1.5", first && "rounded-t-full", last && "bottom-0 rounded-b-full")}
        style={{ background: rail }}
      />
      {isNow && (
        <SunMoon
          up={sunUp}
          size={18}
          className="absolute -left-1.5 z-10 -translate-y-1/2"
          style={{ top: `${((now - slot.start) / (slot.end - slot.start)) * 100}%` }}
        />
      )}
      <div className="flex shrink-0 items-center text-ink-500 dark:text-ink-400">
        <TimeField
          value={slot.start}
          label={`Start of ${range}`}
          testId="slot-start"
          before={slot.end}
          resolve={(parts) => nearestTime(parts, slot.start, { before: slot.end })}
          validate={(m) => (m >= slot.end ? `The start has to be before the end (${sayMinutes(slot.end)}).` : null)}
          onCommit={commitStart}
          onProblem={editor.problem}
        />
        <span aria-hidden="true" className="px-0.5 text-ink-300 dark:text-ink-600">–</span>
        <TimeField
          end
          after={slot.start}
          value={slot.end}
          label={`End of ${range}`}
          testId="slot-end"
          resolve={(parts) => nearestTime(parts, slot.end)}
          validate={(m) => (m <= slot.start ? `The end has to be after the start (${sayMinutes(slot.start)}).` : null)}
          onCommit={commitEnd}
          onProblem={editor.problem}
        />
        {later > 0 && (
          <span
            data-testid="slot-next-day"
            title={later === 1 ? "Ends the next day" : `Ends ${later} days later`}
            className="ml-0.5 self-start text-[10px] font-semibold leading-none text-ink-500 dark:text-ink-400"
          >
            +{later}
          </span>
        )}
      </div>
      <input
        ref={textRef}
        value={slot.text}
        maxLength={MAX_SLOT_TEXT}
        onChange={(event) => editor.setText(slot.id, event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onNext();
          }
        }}
        aria-label={`What’s happening ${range}`}
        data-testid="slot-text"
        placeholder="Add something"
        enterKeyHint="next"
        // 16px on phones: iOS zooms into any field smaller than that. With
        // no hover on a phone, the empty line says faintly what it's for.
        className={cn(
          "order-last min-w-0 basis-full bg-transparent pb-1 pl-0.5 text-base text-ink-900 outline-none dark:text-ink-100",
          "placeholder:text-ink-300/60 focus:placeholder:text-ink-300 dark:placeholder:text-ink-600/50 dark:focus:placeholder:text-ink-600",
          "sm:order-none sm:flex-1 sm:basis-auto sm:py-1 sm:pl-0 md:text-sm [@media(pointer:coarse)]:h-10",
          "sm:placeholder:text-transparent sm:group-hover:placeholder:text-ink-300 sm:focus:placeholder:text-ink-300",
          "dark:sm:placeholder:text-transparent dark:sm:group-hover:placeholder:text-ink-600 dark:sm:focus:placeholder:text-ink-600"
        )}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More for ${range}`}
            data-testid="slot-menu"
            className="ml-auto flex h-7 w-7 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10 shrink-0 items-center justify-center rounded-md sm:ml-0 text-ink-400 opacity-0 transition-opacity hover:bg-ink-100 hover:text-ink-700 focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 dark:text-ink-500 dark:hover:bg-night-raised dark:hover:text-ink-200 [@media(hover:none)]:opacity-60"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem
            onSelect={() => {
              const refused = editor.apply((s) => splitSlot(s, indexOf(s, slot.id)), { done: "Split in two.", quiet: true });
              if (refused) editor.problem(refused);
            }}
          >
            Split in two
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              const refused = editor.apply((s) => removeSlot(s, indexOf(s, slot.id)), {
                done: slot.text.trim() ? `Removed “${slot.text.trim()}”.` : "Removed the slot.",
              });
              if (refused) editor.problem(refused);
            }}
          >
            Remove slot
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
