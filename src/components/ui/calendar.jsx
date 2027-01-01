import * as React from "react"
import { QueryClientContext } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker, useDayPicker } from "react-day-picker"
import { format } from "date-fns/format"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { useWeekStart } from "@/lib/device-prefs"
import { useSwipe } from "@/components/calendar/useSwipe"
import MonthGrid from "@/components/calendar/MonthGrid"
import { isExternalEvent } from "@/lib/task-filters"
import { toDateStr } from "@/lib/dates"

/** @typedef {import("react").ComponentProps<typeof DayPicker>} CalendarProps */

/** How many open tasks each day has, and what opens the months. */
const Marks = React.createContext({ open: /** @type {Map<string, number>} */ (new Map()), choose: () => {} })

/** The open tasks a day, from what the app already holds: nothing is fetched for a dot. */
function useOpenDays() {
  const client = React.useContext(QueryClientContext)
  return React.useMemo(() => {
    const days = /** @type {Map<string, number>} */ (new Map())
    for (const task of /** @type {any[]} */ (client?.getQueryData(["tasks"]) || [])) {
      if (!task.due_date || task.parent_id || task.status === "done" || isExternalEvent(task)) continue
      days.set(task.due_date, (days.get(task.due_date) || 0) + 1)
    }
    return days
  }, [client])
}

/** A day's number, with a small dot and its count in words when something is open on it. */
function DayContent({ date, activeModifiers }) {
  const count = React.useContext(Marks).open.get(toDateStr(date))
  return (
    <>
      {date.getDate()}
      {count ? (
        <>
          <span
            aria-hidden="true"
            data-testid="day-dot"
            className={cn(
              "absolute bottom-[5px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-ink-400 [[aria-selected=true]_&]:bg-chosen-foreground",
              // Today's sun dot stands beside it.
              activeModifiers.today && "-ml-1.5"
            )}
          />
          <span className="sr-only">, {count} open {count === 1 ? "task" : "tasks"}</span>
        </>
      ) : null}
    </>
  )
}

/** The month's name, which opens the year's twelve months. */
function CaptionLabel({ id, displayMonth }) {
  const { classNames } = useDayPicker()
  const { choose } = React.useContext(Marks)
  return (
    <button
      type="button"
      onClick={choose}
      title="Choose a month"
      data-month-name=""
      className={cn(classNames.caption_label, "rounded-full px-2 py-0.5 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40")}
    >
      <span id={id} aria-live="polite">{format(displayMonth, "MMMM yyyy")}</span>
    </button>
  )
}

/**
 * The pop-up month for picking a date.
 *
 * Two marks, and they never compete:
 *   - the day you PICKED is the only filled one (ink, as one picked out of a
 *     few is everywhere), and it keeps that fill on hover and focus;
 *   - TODAY is a small sun dot under its number. Not a fill: two filled
 *     days in two colours read as two selections.
 *
 * A day with open tasks has a small ink dot. A sideways swipe turns the month,
 * and pressing its name offers the year's twelve.
 *
 * @param {CalendarProps & { month?: Date, defaultMonth?: Date, onMonthChange?: (month: Date) => void }} props
 */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  month,
  defaultMonth,
  onMonthChange,
  ...props
}) {
  const weekStartsOn = useWeekStart()
  const open = useOpenDays()
  const [own, setOwn] = React.useState(() => month || defaultMonth || new Date())
  const shown = month || own
  const turn = (next) => {
    setOwn(next)
    onMonthChange?.(next)
  }
  const [choosing, setChoosing] = React.useState(false)
  const box = React.useRef(/** @type {HTMLDivElement | null} */ (null))
  const marks = React.useMemo(() => ({ open, choose: () => setChoosing(true) }), [open])
  const swipe = useSwipe((dir) => turn(new Date(shown.getFullYear(), shown.getMonth() + dir, 1)))
  // The row behind a pop-up has swipes of its own: this one stays here.
  const stay = (handler) => (e) => {
    e.stopPropagation()
    handler(e)
  }
  return (
    <Marks.Provider value={marks}>
    <div
      ref={box}
      className="relative [touch-action:pan-y_pinch-zoom]"
      onTouchStart={stay(swipe.onTouchStart)}
      onTouchEnd={stay(swipe.onTouchEnd)}
      onTouchCancel={swipe.onTouchCancel}
    >
    <DayPicker
      weekStartsOn={weekStartsOn}
      showOutsideDays={showOutsideDays}
      month={shown}
      onMonthChange={turn}
      // Kept in the layout while the months are over it, so nothing resizes.
      className={cn("p-3", choosing && "invisible", className)}
      classNames={{
        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
        month: "space-y-3",
        caption: "flex justify-center pt-1 relative items-center",
        caption_label: "text-sm font-semibold",
        nav: "space-x-1 flex items-center",
        nav_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-7 w-7 p-0 text-ink-500 dark:text-ink-400"
        ),
        nav_button_previous: "absolute left-0",
        nav_button_next: "absolute right-0",
        table: "w-full border-collapse",
        head_row: "flex",
        head_cell: "w-9 text-[11px] font-medium text-ink-400 dark:text-ink-500",
        row: "flex w-full mt-1",
        // Only a range paints the cell behind its days. A single pick is
        // one filled day and nothing else.
        cell: cn(
          "relative p-0 text-center text-sm focus-within:relative focus-within:z-20",
          props.mode === "range" &&
            "[&:has([aria-selected])]:bg-selected [&:has(>.day-range-end)]:rounded-r-lg [&:has(>.day-range-start)]:rounded-l-lg first:[&:has([aria-selected])]:rounded-l-lg last:[&:has([aria-selected])]:rounded-r-lg"
        ),
        // No text colour here: these class lists are joined, not merged, so
        // a colour on the day would outrank the paler one on outside days.
        day: "relative inline-flex h-9 w-9 items-center justify-center rounded-lg p-0 text-sm tabular-nums transition-colors hover:bg-selected focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-900/25 dark:focus-visible:ring-sun-400/40",
        day_range_start: "day-range-start",
        day_range_end: "day-range-end",
        day_selected: "!bg-chosen !text-chosen-foreground font-semibold",
        day_today:
          "font-semibold after:absolute after:bottom-[5px] after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-sun-500 aria-selected:after:bg-sun-400 dark:after:bg-sun-400",
        day_outside: "day-outside text-ink-400 dark:text-ink-500",
        day_disabled: "text-ink-400 dark:text-ink-500 opacity-50",
        day_range_middle: "!bg-transparent !text-ink-900 dark:!text-ink-100 !font-normal",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        DayContent,
        CaptionLabel,
        IconLeft: ({ className: iconClassName, ...iconProps }) => (
          <ChevronLeft className={cn("h-4 w-4", iconClassName)} {...iconProps} />
        ),
        IconRight: ({ className: iconClassName, ...iconProps }) => (
          <ChevronRight className={cn("h-4 w-4", iconClassName)} {...iconProps} />
        ),
      }}
      {...props} />
    {choosing && (
      <div className="absolute inset-0 overflow-y-auto p-3" data-testid="calendar-months">
        <MonthGrid
          value={shown}
          onPick={(next) => {
            turn(next)
            setChoosing(false)
            // Back on the name that opened them.
            requestAnimationFrame(() => /** @type {HTMLElement | null} */ (box.current?.querySelector("[data-month-name]"))?.focus())
          }}
        />
      </div>
    )}
    </div>
    </Marks.Provider>
  );
}
Calendar.displayName = "Calendar"

export { Calendar }
