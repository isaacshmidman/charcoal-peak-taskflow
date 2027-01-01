import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { headerIconButton } from "@/components/PageHeader";
import { usePref, writePref } from "@/lib/device-prefs";
import { useIsMobile } from "@/hooks/use-mobile";
import { settingsPath } from "@/lib/settings-sections";

/** @typedef {import("@/types/tasks").TaskRecord & { parent_id?: string | null, source_calendar_id?: string | null, source_provider?: string | null, source_calendar_name?: string | null, source_color_hex?: string | null }} TaskRecord */
/**
 * @typedef {{ key: string, label: string, color?: string }} CalendarDescriptor
 */

const row = "flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 hover:bg-selected max-sm:py-2.5";
const heading = "text-xs font-semibold text-ink-700 dark:text-ink-200";
const words = "min-w-0 flex-1 truncate text-xs text-ink-700 dark:text-ink-200";
const section = "border-t border-ink-100 pt-1.5 dark:border-night-line";
const small = "rounded px-1.5 py-0.5 text-[11px] text-ink-500 outline-none hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ink-500 dark:text-ink-400 dark:hover:bg-night-high dark:hover:text-ink-100";
/** The three sizes offered by name; + and - go one further, to a taller still. */
const HOUR_SIZES = [["small", "Small"], ["normal", "Normal"], ["tall", "Tall"]];

/**
 * One thing that can be shown or not. With `onOnly`, pointing at it offers
 * "Only"; pressing that again (`isOnly`) shows everything.
 */
function Choice({ label, checked, onChange, name = label, children = null, onOnly = undefined, isOnly = false }) {
  return (
    <div className="group/choice flex items-center">
      <label className={cn(row, "min-w-0 flex-1")}>
        <Checkbox size="sm" checked={checked} onCheckedChange={onChange} aria-label={name} />
        {children}
        <span className={words}>{label}</span>
      </label>
      {onOnly && (
        <button
          type="button"
          onClick={onOnly}
          aria-label={`Only ${label}`}
          aria-pressed={isOnly}
          title={isOnly ? "Show all again" : `Show only ${label}`}
          className={cn(small, "shrink-0 max-sm:px-3 max-sm:py-2", isOnly ? "bg-selected" : "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/choice:opacity-100")}
        >
          Only
        </button>
      )}
    </div>
  );
}

/**
 * The calendar's "Shown" panel: which calendars (Zephyrly, Google, Apple)
 * and which tags are on it, whether finished things, week numbers and
 * weekends are, and how tall the hours are. Beside its button on a computer,
 * a sheet from the foot on a phone. Everything stays on this device. Hidden
 * calendars and tags are kept as sets of what is hidden, so the default, all
 * visible, stays cheap and forgiving: one not seen before is shown.
 *
 * Calendar key format:
 *   - Zephyrly-native task (no source_calendar_id): "zephyrly"
 *   - External:                                      "{provider}:{calId}"
 *
 * @param {{
 *   calendars: CalendarDescriptor[],
 *   hidden: Set<string>,
 *   onChange: (next: Set<string>) => void,
 *   tags?: string[],
 *   hiddenTags?: Set<string>,
 *   onHiddenTagsChange?: (next: Set<string>) => void,
 *   hideUntagged?: boolean,
 *   onHideUntaggedChange?: (hidden: boolean) => void,
 *   view?: string,
 *   connect?: boolean,
 * }} props   connect: nothing is connected yet, so lead to it
 */
export default function CalendarVisibilityDropdown({ calendars, hidden, onChange, tags = [], hiddenTags = new Set(), onHiddenTagsChange, hideUntagged = false, onHideUntaggedChange, view, connect = false }) {
  const [open, setOpen] = useState(false);
  const showDone = usePref("calendarDone") === "shown";
  const weekNumbers = usePref("weekNumbers") === "on";
  const hourSize = usePref("hourSize");
  const weekends = usePref("weekends") === "shown";
  const phone = useIsMobile();
  const allShown = showDone && !hideUntagged && !calendars.some((c) => hidden.has(c.key)) && !tags.some((tag) => hiddenTags.has(tag));
  const others = calendars.filter((c) => c.key !== "zephyrly");
  const onlyMine = others.length > 0 && !hidden.has("zephyrly") && others.every((c) => hidden.has(c.key));
  // What was hidden before "Only my tasks", to put back exactly.
  const before = useRef(/** @type {Set<string>} */ (new Set()));
  const toggleOnlyMine = () => {
    if (onlyMine) {
      onChange(new Set(before.current));
      return;
    }
    before.current = new Set(hidden);
    onChange(new Set(others.map((c) => c.key)));
  };

  /** @param {Set<string>} set @param {string} key */
  const flipped = (set, key) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  };

  const isOnlyCalendar = (/** @type {string} */ key) => !hidden.has(key) && calendars.length > 1 && calendars.every((c) => c.key === key || hidden.has(c.key));
  const onlyCalendar = (/** @type {string} */ key) => onChange(new Set(isOnlyCalendar(key) ? [] : calendars.filter((c) => c.key !== key).map((c) => c.key)));
  // Only one tag means the untagged go too, which has a line of its own then.
  const isOnlyTag = (/** @type {string} */ tag) => hideUntagged && !hiddenTags.has(tag) && tags.every((each) => each === tag || hiddenTags.has(each));
  const onlyTag = (/** @type {string} */ tag) => {
    const again = isOnlyTag(tag);
    onHiddenTagsChange?.(new Set(again ? [] : tags.filter((each) => each !== tag)));
    onHideUntaggedChange?.(!again);
  };

  const trigger = (
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            headerIconButton,
            "relative",
            // Something is hidden: the icon says so by standing out, with a dot.
            !allShown && "text-ink-900 dark:text-ink-100"
          )}
          title="Shown on the calendar"
          aria-label="Shown on the calendar"
        >
          {allShown ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          {!allShown && <span data-testid="calendar-hidden-dot" aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ink-900 dark:bg-ink-100" />}
        </Button>
  );

  const panel = (
    <>
        <div>
          <div className="flex items-center justify-between px-1.5 pb-1">
            <span className={heading}>Calendars</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => onChange(new Set())} className={small} aria-label="Show all calendars">All</button>
              <button type="button" onClick={() => onChange(new Set(calendars.map((c) => c.key)))} className={small} aria-label="Hide all calendars">None</button>
            </div>
          </div>
          {others.length > 0 && <Choice label="Only my tasks" checked={onlyMine} onChange={toggleOnlyMine} />}
          {calendars.map((c) => (
            <Choice key={c.key} label={c.label} name={`Show ${c.label}`} checked={!hidden.has(c.key)} onChange={() => onChange(flipped(hidden, c.key))} onOnly={calendars.length > 1 ? () => onlyCalendar(c.key) : undefined} isOnly={isOnlyCalendar(c.key)}>
              {c.color ? (
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border border-ink-200 dark:border-night-line-strong"
                  style={{ backgroundColor: c.color }}
                  aria-hidden
                />
              ) : null}
            </Choice>
          ))}
          {connect && (
            <Link to={settingsPath("calendars")} onClick={() => setOpen(false)} className={cn(row, "text-xs font-medium text-ink-900 underline underline-offset-2 dark:text-ink-100")}>
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              Connect a calendar
            </Link>
          )}
        </div>

        {tags.length > 0 && (
          <div className={section}>
            <div className="flex items-center justify-between px-1.5 pb-1">
              <span className={heading}>Tags</span>
              {(hideUntagged || tags.some((tag) => hiddenTags.has(tag))) && (
                <button type="button" onClick={() => { onHiddenTagsChange?.(new Set()); onHideUntaggedChange?.(false); }} className={small} aria-label="Show all tags">All</button>
              )}
            </div>
            {tags.map((tag) => (
              <Choice key={tag} label={tag} name={`Show tag ${tag}`} checked={!hiddenTags.has(tag)} onChange={() => onHiddenTagsChange?.(flipped(hiddenTags, tag))} onOnly={() => onlyTag(tag)} isOnly={isOnlyTag(tag)} />
            ))}
            {hideUntagged && <Choice label="No tag" name="Show things with no tag" checked={false} onChange={() => onHideUntaggedChange?.(false)} />}
          </div>
        )}

        <div className={section}>
          {view !== "year" && (
            <Choice label="Finished tasks" checked={showDone} onChange={() => writePref("calendarDone", showDone ? "hidden" : "shown")} />
          )}
          {(view === "week" || view === "month") && (
            <Choice label="Week numbers" checked={weekNumbers} onChange={() => writePref("weekNumbers", weekNumbers ? "off" : "on")} />
          )}
          {view === "week" && (
            <Choice label="Weekends" checked={weekends} onChange={() => writePref("weekends", weekends ? "hidden" : "shown")} />
          )}
          {(view === "week" || view === "day") && (
            <div className="flex items-center gap-2 px-1.5 py-1" title="+ and - change this too">
              <span className={words}>Hours</span>
              <div role="group" aria-label="Hours" className="ds-seg">
                {HOUR_SIZES.map(([size, label]) => (
                  <button key={size} type="button" aria-pressed={hourSize === size} onClick={() => writePref("hourSize", size)} className="ds-seg-item px-2 py-1 text-[11px] max-sm:px-3 max-sm:py-2">
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
    </>
  );

  if (phone) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className="bottom-0 left-0 top-auto block max-h-[85dvh] max-w-none translate-x-0 translate-y-0 space-y-1.5 overflow-y-auto overscroll-contain rounded-t-3xl p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-left-0 data-[state=open]:slide-in-from-top-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
        >
          <DialogTitle className="px-1.5 pb-1 text-base">Shown</DialogTitle>
          {panel}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" aria-label="Shown" className="max-h-[var(--radix-popover-content-available-height)] w-64 space-y-1.5 overflow-y-auto overscroll-contain p-2">
        {panel}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Build the unique-calendars list from tasks. Skipping subtasks. Stable
 * order: Zephyrly first, then external grouped by provider, alpha within.
 * @param {TaskRecord[]} tasks
 * @returns {CalendarDescriptor[]}
 */
export function deriveCalendars(tasks) {
  const map = /** @type {Map<string, CalendarDescriptor>} */ (new Map());
  for (const t of tasks || []) {
    if (t.parent_id) continue;
    const calId = t.source_calendar_id || "";
    const provider = t.source_provider || "";
    const key = calId ? `${provider}:${calId}` : "zephyrly";
    if (map.has(key)) continue;
    if (!calId) {
      map.set(key, { key, label: "Zephyrly", color: "" });
    } else {
      map.set(key, {
        key,
        label: t.source_calendar_name || calId,
        color: t.source_color_hex || "",
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.key === "zephyrly") return -1;
    if (b.key === "zephyrly") return 1;
    return a.label.localeCompare(b.label);
  });
}
