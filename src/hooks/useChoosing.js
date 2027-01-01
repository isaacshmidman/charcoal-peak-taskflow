// @ts-check
/**
 * @file Picking several rows of a list to act on at once. Escape, the
 * browser's Back, or acting on them ends it.
 *
 *   const picked = useChoosing(tasks);
 *   <TaskCard {...picked.rowProps(task)} />
 *   <ChooseBar picked={picked} actions={actions} />
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useBackCloses } from "@/hooks/useBackCloses";
import { isModalOpen } from "@/lib/shortcuts";

/**
 * @template {{ id: string }} T
 * @param {T[]} tasks  the ones on the page
 */
export function useChoosing(tasks) {
  const [ids, setIds] = useState(() => /** @type {Set<string>} */ (new Set()));
  // One that has left the page is no longer picked.
  const chosen = useMemo(() => tasks.filter((task) => ids.has(task.id)), [tasks, ids]);
  const active = chosen.length > 0;
  const clear = useCallback(() => setIds(new Set()), []);
  const choose = useCallback((/** @type {{ id: string }} */ task) => {
    setIds((was) => {
      const next = new Set(was);
      if (!next.delete(task.id)) next.add(task.id);
      return next;
    });
  }, []);

  useBackCloses(active, clear);
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === "Escape" && !e.defaultPrevented && !isModalOpen()) clear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, clear]);

  /** @param {{ id: string }} task */
  const rowProps = (task) => ({ onChoose: choose, choosing: active, chosen: ids.has(task.id) });
  return { chosen, active, clear, rowProps };
}
