// @ts-check
/**
 * @file Picking several rows of a list to act on at once. Escape, the
 * browser's Back, or acting on them ends it.
 *
 *   const picked = useChoosing(tasks);   // as the list draws them, in order
 *   <TaskCard {...picked.rowProps(task)} />
 *   <ChooseBar picked={picked} actions={actions} />
 *
 * A press picks a row or lets it go; a Shift-press takes every row from the
 * last one pressed to this one. `picked.all()` takes the lot, and so does
 * Ctrl or Cmd A while choosing. `picked.start()` begins with none picked,
 * for a menu that says "Choose several".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackCloses } from "@/hooks/useBackCloses";
import { isModalOpen } from "@/lib/shortcuts";

/** Where Ctrl or Cmd A means the words, not the rows. */
const TYPING = "input, textarea, select, [contenteditable='true']";

/**
 * @template {{ id: string }} T
 * @param {T[]} tasks  the ones on the page
 */
export function useChoosing(tasks) {
  // null: not choosing. Empty: choosing, and nothing picked yet.
  const [ids, setIds] = useState(/** @type {Set<string> | null} */ (null));
  // One that has left the page is no longer picked.
  const chosen = useMemo(() => (ids?.size ? tasks.filter((task) => ids.has(task.id)) : []), [tasks, ids]);
  const active = !!ids && (ids.size === 0 || chosen.length > 0);
  const onPage = useRef(tasks);
  onPage.current = tasks;
  /** The last row pressed: where a Shift-press counts from. */
  const from = useRef(/** @type {string | null} */ (null));

  const clear = useCallback(() => { from.current = null; setIds(null); }, []);
  const start = useCallback(() => { from.current = null; setIds((was) => was ?? new Set()); }, []);
  const all = useCallback(() => setIds(new Set(onPage.current.map((task) => task.id))), []);

  const choose = useCallback((/** @type {{ id: string }} */ task, /** @type {{ range?: boolean }} */ { range = false } = {}) => {
    const anchor = from.current;
    from.current = task.id;
    setIds((was) => {
      const next = new Set(was);
      const list = onPage.current;
      const a = range ? list.findIndex((row) => row.id === anchor) : -1;
      const b = list.findIndex((row) => row.id === task.id);
      if (a >= 0 && b >= 0) {
        for (const row of list.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(row.id);
        return next;
      }
      if (!next.delete(task.id)) next.add(task.id);
      return next.size ? next : null;
    });
  }, []);

  useBackCloses(active, clear);
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.defaultPrevented || isModalOpen()) return;
      if (e.key === "Escape") clear();
      else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "a") {
        if (/** @type {Element} */ (e.target)?.closest?.(TYPING)) return;
        e.preventDefault();
        all();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, clear, all]);

  /** @param {{ id: string }} task */
  const rowProps = (task) => ({ onChoose: choose, choosing: active, chosen: !!ids?.has(task.id) });
  return { chosen, active, clear, start, all, everything: active && chosen.length === tasks.length, rowProps };
}
