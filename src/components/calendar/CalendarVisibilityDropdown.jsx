import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useRef } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { headerIconButton } from "@/components/PageHeader";

/** @typedef {import("@/types/tasks").TaskRecord & { parent_id?: string | null, source_calendar_id?: string | null, source_provider?: string | null, source_calendar_name?: string | null, source_color_hex?: string | null }} TaskRecord */
/**
 * @typedef {{ key: string, label: string, color?: string }} CalendarDescriptor
 */

/**
 * Dropdown letting the user hide/show specific calendars (Zephyrly,
 * Google calendars, Apple calendars) in the Calendar nav. Stored as a
 * Set of "hidden keys" in localStorage so the default — all visible —
 * stays cheap and forgiving (an unknown calendar key is implicitly
 * visible). Used to filter tasks in Calendar.jsx and any nav that
 * surfaces external events.
 *
 * Calendar key format:
 *   - Zephyrly-native task (no source_calendar_id): "zephyrly"
 *   - External:                                      "{provider}:{calId}"
 *
 * @param {{
 *   calendars: CalendarDescriptor[],
 *   hidden: Set<string>,
 *   onChange: (next: Set<string>) => void,
 * }} props
 */
export default function CalendarVisibilityDropdown({ calendars, hidden, onChange }) {
  const allShown = !calendars.some((c) => hidden.has(c.key));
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

  /** @param {string} key */
  const toggle = (key) => {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };

  const showAll = () => onChange(new Set());
  const hideAll = () => onChange(new Set(calendars.map((c) => c.key)));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            headerIconButton,
            "relative",
            // Something is hidden: the icon says so by standing out, with a dot.
            !allShown && "text-ink-900 dark:text-ink-100"
          )}
          title="Show / hide calendars"
          aria-label="Show / hide calendars"
        >
          {allShown ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          {!allShown && <span data-testid="calendar-hidden-dot" aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ink-900 dark:bg-ink-100" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-2">
        <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-ink-100 dark:border-night-line">
          <span className="text-xs font-semibold text-ink-700 dark:text-ink-200">Calendars</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={showAll}
              className="text-[11px] text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 px-1.5 py-0.5 rounded hover:bg-ink-100 dark:hover:bg-night-high"
            >
              All
            </button>
            <button
              type="button"
              onClick={hideAll}
              className="text-[11px] text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 px-1.5 py-0.5 rounded hover:bg-ink-100 dark:hover:bg-night-high"
            >
              None
            </button>
          </div>
        </div>
        {others.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 border-b border-ink-100 px-1.5 py-2 hover:bg-selected dark:border-night-line">
            <Checkbox size="sm" checked={onlyMine} onCheckedChange={toggleOnlyMine} aria-label="Only my tasks" />
            <span className="text-xs font-medium text-ink-700 dark:text-ink-200">Only my tasks</span>
          </label>
        )}
        {calendars.length === 0 ? (
          <p className="text-xs text-ink-400 dark:text-ink-500 px-2 py-3 text-center">
            No calendars to filter.
          </p>
        ) : (
          <ul className="max-h-72 overflow-y-auto pt-1">
            {calendars.map((c) => {
              const isHidden = hidden.has(c.key);
              return (
                <li key={c.key}>
                  <label
                    className="flex items-center gap-2 px-1.5 py-1.5 rounded hover:bg-selected cursor-pointer"
                  >
                    <Checkbox
                      size="sm"
                      checked={!isHidden}
                      onCheckedChange={() => toggle(c.key)}
                      aria-label={`Show ${c.label}`}
                    />
                    {c.color ? (
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm shrink-0 border border-ink-200 dark:border-night-line-strong"
                        style={{ backgroundColor: c.color }}
                        aria-hidden
                      />
                    ) : null}
                    <span className="text-xs text-ink-700 dark:text-ink-200 truncate flex-1 min-w-0">
                      {c.label}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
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

