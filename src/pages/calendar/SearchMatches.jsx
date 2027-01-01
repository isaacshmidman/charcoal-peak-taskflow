// @ts-check
/**
 * @file Searching the calendar: "1 of 4", with arrows that go from match to
 * match whatever month, week or day they are in. Typing goes to the first
 * match at or after what is on screen once the words rest; Enter goes on,
 * Shift and Enter back.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns/format";
import { ChevronDown, ChevronUp } from "lucide-react";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { parseTaskTime } from "@/lib/sort-helpers";

/** How long the words rest before the calendar goes to a match. */
export const SETTLE_MS = 500;

/**
 * @param {{ search: string, tasks: Array<Record<string, any>>, from: Date, onGo: (task: Record<string, any>) => void }} options
 *   tasks: the ones the search left. from: the first day on screen.
 */
export function useSearchMatches({ search, tasks, from, onGo }) {
  const words = search.trim();
  const matches = useMemo(() => (words
    ? tasks.filter((task) => task.due_date && !task.parent_id).sort((a, b) =>
      a.due_date.localeCompare(b.due_date) || (parseTaskTime(a.task_time) ?? -1) - (parseTaskTime(b.task_time) ?? -1))
    : []), [words, tasks]);
  // The one gone to, for the words it was found with.
  const [at, setAt] = useState(/** @type {{ words: string, id: string } | null} */ (null));

  let index = at?.words === words ? matches.findIndex((task) => task.id === at.id) : -1;
  const gone = index >= 0;
  if (!gone) {
    const next = matches.findIndex((task) => task.due_date >= toDateStr(from));
    index = next >= 0 ? next : matches.length - 1;
  }

  const go = (/** @type {number} */ to) => {
    const task = matches[to];
    if (!task) return;
    setAt({ words, id: task.id });
    onGo(task);
  };
  const latest = useRef({ go, index });
  latest.current = { go, index };
  const any = matches.length > 0;
  useEffect(() => {
    if (!words || !any) return undefined;
    const timer = setTimeout(() => latest.current.go(latest.current.index), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [words, any]);

  // The first press of an arrow goes to the one counted, not past it.
  const step = (/** @type {1 | -1} */ by) => go(gone ? (index + by + matches.length) % matches.length : index);
  const stepping = useRef(step);
  stepping.current = step;
  useEffect(() => {
    if (!words) return undefined;
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      const target = /** @type {Element} */ (e.target);
      if (e.key !== "Enter" || e.defaultPrevented || !target.closest?.("[data-search-open]") || target.tagName !== "INPUT") return;
      e.preventDefault();
      stepping.current(e.shiftKey ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [words]);

  return { words, total: matches.length, index, current: gone ? matches[index] : null, shown: matches[index] || null, step };
}

const arrow = "flex h-8 w-8 items-center justify-center rounded-full outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ink-900/25 disabled:opacity-40 dark:focus-visible:ring-sun-400/40";

/** @param {{ found: ReturnType<typeof useSearchMatches>, onOpen: (task: Record<string, any>) => void }} props */
export default function SearchMatches({ found, onOpen }) {
  if (!found.words) return null;
  const { total, index, shown } = found;
  return (
    <div className="mt-2 flex min-w-0 items-center gap-1 text-[13px] text-ink-800 dark:text-ink-200" data-testid="calendar-matches" data-print-hide="">
      <span className="shrink-0 font-semibold tabular-nums" role="status">{total ? `${index + 1} of ${total}` : "Nothing found"}</span>
      {total > 0 && (
        <>
          <button type="button" className={arrow} aria-label="Earlier match" title="Earlier match (Shift and Enter)" disabled={total < 2 && !!found.current} onClick={() => found.step(-1)}>
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={arrow} aria-label="Later match" title="Later match (Enter)" disabled={total < 2 && !!found.current} onClick={() => found.step(1)}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
      {shown && (
        <button type="button" className="min-w-0 truncate rounded text-left underline-offset-2 hover:underline" title="Open it" onClick={() => onOpen(shown)}>
          {shown.title || "Untitled"}, {format(fromDateStr(shown.due_date), "EEE, MMM d, yyyy")}
        </button>
      )}
    </div>
  );
}
