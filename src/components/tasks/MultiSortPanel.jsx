import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sliders, X, Plus, ChevronRight, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { headerIconButton } from "@/components/PageHeader";
import NavTip from "@/components/nav/NavTip";

/**
 * @typedef {{ value: string, label: string, scope?: string, hideOnScope?: string[], group?: string }} SortOption
 */

/** @type {SortOption[]} */
export const SORT_OPTIONS = [
  { value: "none", label: "Nothing" },
  { value: "time_asc", label: "Time, earliest first", scope: "today", group: "time" },
  { value: "date_asc", label: "Date, soonest first", hideOnScope: ["calendar"], group: "date" },
  { value: "date_desc", label: "Date, latest first", hideOnScope: ["calendar"], group: "date" },
  { value: "deleted_asc", label: "Deleted, oldest first", scope: "deleted", group: "deleted" },
  { value: "deleted_desc", label: "Deleted, newest first", scope: "deleted", group: "deleted" },
  { value: "completed_first", label: "Finished first", hideOnScope: ["notes"], group: "completion" },
  { value: "uncompleted_first", label: "Unfinished first", hideOnScope: ["notes"], group: "completion" },
  // All-day sort is calendar-only — on the timed grid the start time
  // already does the work. In Day/Week views it changes whether all-day
  // entries are listed before or after timed ones; in Month/Year cells
  // it changes where in the per-day stack they land.
  { value: "all_day_first", label: "All-day first", scope: "calendar", group: "all_day" },
  { value: "all_day_last", label: "All-day last", scope: "calendar", group: "all_day" },
  { value: "priority_asc", label: "Priority, highest first", group: "priority" },
  { value: "priority_desc", label: "Priority, lowest first", group: "priority" },
  { value: "tag_az", label: "Tag, A to Z", group: "tag" },
  // Hidden on "deleted" too: trash rows are snapshots, and imported
  // calendar events never reach the trash — so neither sort can act there.
  { value: "recurrence", label: "How it repeats", hideOnScope: ["notes", "deleted"], group: "recurrence" },
  // Sorts by the user-configured calendar order (Settings → Calendar order).
  // Hidden on the calendar page itself — that page shows everything by
  // calendar already and has its own visibility dropdown.
  { value: "calendar_order", label: "Calendar order", hideOnScope: ["calendar", "notes", "deleted"], group: "calendar_order" },
];

/** @param {string} value */
const groupOf = (value) => SORT_OPTIONS.find((o) => o.value === value)?.group;

const MAX_SORTS = 5;

/** The first order in a word or two, for the button's own name. */
const SORTED_BY = { time: "time", date: "date", deleted: "date deleted", completion: "what's finished", all_day: "all-day", priority: "priority", tag: "tag", recurrence: "how it repeats", calendar_order: "calendar" };

/** Each page's own order, as its file starts it. */
const USUAL = {
  today: ["time_asc", "priority_asc"],
  active: ["date_asc", "priority_asc"],
  groupings: ["date_asc", "priority_asc"],
  completed: ["date_desc"],
  deleted: ["deleted_desc"],
};

/** What "date" means where it isn't the day a task is due. */
const COMPLETED_LABELS = { date_asc: "Date finished, oldest first", date_desc: "Date finished, newest first" };

/** @param {string[]} sorts */
const chosen = (sorts) => sorts.filter((value) => value !== "none").join();

/**
 * @param {{
 *   sorts: string[],
 *   onSortsChange: (sorts: string[]) => void,
 *   page?: string,
 * }} props
 */
export default function MultiSortPanel({ sorts, onSortsChange, page = "default" }) {
  const [open, setOpen] = useState(false);
  const [expandedIndex, setExpandedIndex] = useState(-1);

  const availableOptions = SORT_OPTIONS.filter(
    (opt) => (!opt.scope || opt.scope === page) && (!opt.hideOnScope || !opt.hideOnScope.includes(page))
  );
  const labelFor = (value) =>
    (page === "completed" && COMPLETED_LABELS[value]) || SORT_OPTIONS.find((o) => o.value === value)?.label || "Nothing";
  const usual = USUAL[page];
  const first = sorts.find((value) => value !== "none");
  const ordered = first ? `Sorted by ${SORTED_BY[groupOf(first)]}` : "Not sorted";

  /**
   * @param {number} index
   * @param {string} value
   */
  const setSortAt = (index, value) => {
    const next = [...sorts];
    next[index] = value;
    onSortsChange(next);
    // Collapse this row after selection
    setExpandedIndex(-1);
  };

  /** @param {number} index */
  const removeSortAt = (index) => {
    const next = sorts.filter((_, i) => i !== index);
    onSortsChange(next.length ? next : ["none"]);
    setExpandedIndex(-1);
  };

  const addSort = () => {
    if (sorts.length >= MAX_SORTS) return;
    const next = [...sorts, "none"];
    onSortsChange(next);
    setExpandedIndex(next.length - 1);
  };

  /** @param {number} index */
  const toggleRow = (index) => {
    setExpandedIndex((cur) => (cur === index ? -1 : index));
  };

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setExpandedIndex(-1);
      }}
    >
      <NavTip label={ordered} end>
        <DropdownMenuTrigger asChild>
          <Button aria-label={ordered} variant="ghost" size="icon" className={headerIconButton}>
            <Sliders className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
      </NavTip>
      <DropdownMenuContent
        align="end"
        className="w-80 p-3 max-h-[calc(100vh-6rem)] overflow-y-auto"
      >
        <div className="space-y-2">
          {sorts.map((value, index) => {
            const isExpanded = expandedIndex === index;
            const usedGroups = new Set(
              sorts
                .map((v, i) => (i === index ? null : v))
                .filter((v) => v && v !== "none")
                .map((v) => groupOf(v))
                .filter(Boolean)
            );
            return (
              <div key={index} className="rounded-lg border border-border-hairline bg-surface-card">
                <div className="flex items-center gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggleRow(index)}
                    className="flex-1 flex items-center gap-2 text-left min-w-0"
                  >
                    {/* Read as a sentence: "First by date, soonest first", "then by …". */}
                    <span className="flex-1 truncate text-xs text-ink-500 dark:text-ink-400">
                      <span className="font-semibold text-ink-900 dark:text-ink-100">{index === 0 ? "First" : "then"} by </span>
                      {value === "none" ? "nothing yet" : labelFor(value).charAt(0).toLowerCase() + labelFor(value).slice(1)}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-ink-400 dark:text-ink-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-ink-400 dark:text-ink-500 shrink-0" />
                    )}
                  </button>
                  {sorts.length > 1 && (
                    <button aria-label="Remove sort"
                      type="button"
                      onClick={() => removeSortAt(index)}
                      className="p-1 text-ink-300 dark:text-ink-600 hover:text-red-400 dark:hover:text-red-300 transition-colors"
                      title="Remove sort"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {isExpanded && (
                  <div className="px-2 pb-2 space-y-1">
                    {availableOptions.map((opt) => {
                      const isSelected = value === opt.value;
                      const isUsedElsewhere =
                        opt.value !== "none" && opt.group && usedGroups.has(opt.group) && !isSelected;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => !isUsedElsewhere && setSortAt(index, opt.value)}
                          disabled={isUsedElsewhere}
                          className={cn(
                            "w-full text-left px-3 py-1.5 text-xs rounded transition-colors",
                            isSelected
                              ? "bg-primary text-primary-foreground font-medium"
                              : isUsedElsewhere
                                ? "text-ink-300 dark:text-ink-600 cursor-not-allowed opacity-40 bg-ink-50 dark:bg-night-raised"
                                : "text-ink-900 dark:text-ink-100 hover:bg-ink-100 dark:hover:bg-night-high"
                          )}
                        >
                          {labelFor(opt.value)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {sorts.length < MAX_SORTS && (
            <button
              type="button"
              onClick={addSort}
              className="w-full rounded-lg border border-border-hairline bg-surface-card px-2 py-1.5 text-xs font-semibold text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 hover:border-ink-200 dark:hover:border-night-line-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" /> Add sort
            </button>
          )}

          {usual && chosen(sorts) !== chosen(usual) && (
            <button
              type="button"
              onClick={() => { onSortsChange([...usual]); setExpandedIndex(-1); }}
              className="w-full rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-900 underline decoration-1 underline-offset-4 dark:text-ink-100"
            >
              Usual order
            </button>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
