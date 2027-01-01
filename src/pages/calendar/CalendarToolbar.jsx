// @ts-nocheck
/**
 * @file The top of the Calendar page: the shared page header (title,
 * count, search, which calendars show, sort, New task) with a second row
 * under it — Today, step back/forward, the range on show, sync, and the
 * view switch.
 *
 * Stateless: every interactive piece is driven by props from the parent
 * Calendar page.
 */
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useDroppable } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader, { PageSearch, headerIconButton } from "@/components/PageHeader";
import { cn } from "@/lib/utils";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import CalendarVisibilityDropdown from "@/components/calendar/CalendarVisibilityDropdown";
import { turnWait } from "./useEdgeTurn";

const VIEWS = ["day", "week", "month", "year"];
/** How long a carried task is held over an arrow before the page turns. */
export const TURN_AFTER_MS = 700;

/**
 * The back or forward arrow. A task held over it turns the page under the
 * pointer, and again for as long as it stays, each time after twice as long,
 * so it can be set down in another month.
 */
function TurnArrow({ label, onTurn, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: `turn-${label}`, data: { kind: "turn" } });
  const turn = useRef(onTurn);
  turn.current = onTurn;
  useEffect(() => {
    if (!isOver) return undefined;
    let turned = 0;
    let timer;
    const go = () => {
      turn.current();
      turned += 1;
      timer = setTimeout(go, turnWait(turned, TURN_AFTER_MS));
    };
    timer = setTimeout(go, TURN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isOver]);
  return (
    <Button
      ref={setNodeRef}
      aria-label={label}
      title={label}
      variant="ghost"
      size="icon"
      className={cn(headerIconButton, "h-8 w-8 shrink-0", isOver && "bg-sun-300/40 dark:bg-sun-400/25")}
      onClick={onTurn}
    >
      {children}
    </Button>
  );
}

export default function CalendarToolbar({
  view,
  onViewChange,
  // The range on show: words, or in the month the name that opens a picker.
  rangeLabel,
  todayInView,
  // { name, to } of a calendar that needs signing in to again.
  reconnect,
  scopedCount,
  scopedEvents = 0,
  // What the count is of: "in December", "today".
  scopedWhen,
  // "1 of 4" and its arrows while searching.
  matches = null,
  search,
  setSearch,
  showSearch,
  setShowSearch,
  sorts,
  onSortsChange,
  calendarsList,
  hiddenCalendars,
  onHiddenCalendarsChange,
  tags,
  hiddenTags,
  onHiddenTagsChange,
  hideUntagged,
  onHideUntaggedChange,
  // Finished things are hidden.
  hideDone,
  // No calendar is connected: the Shown panel leads to connecting one.
  connect,
  activeIntegration,
  online,
  syncing,
  lastSyncedLabel,
  onSyncNow,
  onPrev,
  onNext,
  onToday,
}) {
  // What is hidden, by name, so a missing task explains itself.
  const hidden = [
    ...calendarsList.filter((calendar) => hiddenCalendars.has(calendar.key)).map((calendar) => calendar.label),
    ...tags.filter((tag) => hiddenTags.has(tag)).map((tag) => `“${tag}”`),
    ...(hideUntagged ? ["everything with no tag"] : []),
  ];
  let named = "";
  if (hidden.length === 1) named = `${hidden[0]} is hidden`;
  else if (hidden.length === 2) named = `${hidden[0]} and ${hidden[1]} are hidden`;
  else if (hidden.length) named = `${hidden.length} things are hidden`;
  const showAll = () => {
    onHiddenCalendarsChange(new Set());
    onHiddenTagsChange(new Set());
    onHideUntaggedChange(false);
  };
  const counted = [
    `${scopedCount} task${scopedCount !== 1 ? "s" : ""}`,
    scopedEvents > 0 && `${scopedEvents} event${scopedEvents !== 1 ? "s" : ""}`,
  ].filter(Boolean).join(", ");
  const said = [`${counted} ${scopedWhen}`, named && `${named[0].toUpperCase()}${named.slice(1)}`, hideDone && view !== "year" && "finished hidden"].filter(Boolean).join(", ");
  return (
    <PageHeader
      title="Calendar"
      sub={named ? (
        // Wraps rather than cuts off: what is hidden has to be read.
        <span className="flex flex-wrap items-baseline gap-x-2 whitespace-normal">
          <span>{said}</span>
          <button type="button" onClick={showAll} className="shrink-0 rounded font-semibold underline underline-offset-2">Show</button>
        </span>
      ) : said}
      below={
        // Where you are and how you're looking at it. Left, in the order
        // every calendar uses: Today, back and forward, then the range
        // they act on. Right: the view.
        // On a phone the view switch drops to its own line, full width.
        <>
        {reconnect && (
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-800 dark:text-ink-200" data-testid="calendar-reconnect">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
            <span className="min-w-0">
              {reconnect.name} needs reconnecting.{" "}
              <Link to={reconnect.to} className="font-semibold underline underline-offset-2">Reconnect</Link>
            </span>
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              // Faint, not off: a press still shows where today is.
              className={cn("mr-1 h-8 shrink-0 rounded-full px-3.5 text-xs", todayInView && "text-ink-500 opacity-60 dark:text-ink-400")}
              onClick={onToday}
              title={todayInView ? "Today is in view" : "Jump to today"}
            >
              Today
            </Button>
            <TurnArrow label="Previous" onTurn={onPrev}>
              <ChevronLeft className="h-4 w-4" />
            </TurnArrow>
            <TurnArrow label="Next" onTurn={onNext}>
              <ChevronRight className="h-4 w-4" />
            </TurnArrow>
            <span className="ml-1.5 flex min-w-0 text-[15px] font-semibold tabular-nums text-ink-900 dark:text-ink-100">
              {rangeLabel}
            </span>
          </div>
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
            {activeIntegration && (
              <div className="inline-flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onSyncNow}
                  disabled={syncing || !online}
                  className="h-8 gap-1 px-2 text-xs text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100"
                  title={online ? "Sync calendars now" : "Calendar sync needs an internet connection"}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
                  <span className="hidden sm:inline">Sync</span>
                </Button>
                <span className="hidden whitespace-nowrap text-[11px] leading-none text-ink-400 dark:text-ink-500 md:inline">
                  {syncing ? "Syncing…" : lastSyncedLabel}
                </span>
              </div>
            )}
            <div className="ds-seg ml-auto flex-1 sm:flex-none">
              {VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => onViewChange(v)}
                  aria-pressed={view === v}
                  className="ds-seg-item flex-1 px-3 py-1 text-xs capitalize sm:flex-none"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
        {matches}
        </>
      }
    >
      <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} />
      <CalendarVisibilityDropdown
        calendars={calendarsList}
        hidden={hiddenCalendars}
        onChange={onHiddenCalendarsChange}
        tags={tags}
        hiddenTags={hiddenTags}
        onHiddenTagsChange={onHiddenTagsChange}
        hideUntagged={hideUntagged}
        onHideUntaggedChange={onHideUntaggedChange}
        view={view}
        connect={connect}
      />
      <MultiSortPanel sorts={sorts} onSortsChange={onSortsChange} page="calendar" />
    </PageHeader>
  );
}
