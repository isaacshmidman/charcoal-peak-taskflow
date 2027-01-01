// @ts-check
/**
 * @file A task just added is lit where it lands, and scrolled to if that is
 * out of sight. A long list is drawn that far first, and a folded heading
 * over it is opened.
 *
 *   const added = useLightAdded(rows, reach, open);
 *   added(task.id);
 */
import { useCallback, useEffect, useState } from "react";
import { lightRow } from "@/lib/light-row";

/** Longer than this and it didn't come to this page (it was for another day). */
const GIVE_UP_MS = 2000;

/**
 * @param {({ id: string } | undefined)[]} rows  the page's rows in the order drawn; an entry that isn't a task is undefined
 * @param {(n: number) => void} reach  draw at least the first `n` (useGrowingList)
 * @param {(id: string) => boolean} [open]  open whatever hides it; true if something had to be
 */
export function useLightAdded(rows, reach, open) {
  const [id, setId] = useState(/** @type {string | null} */ (null));

  useEffect(() => {
    if (!id) return;
    const at = rows.findIndex((row) => row?.id === id);
    if (at < 0) {
      open?.(id);
      return;
    }
    reach(at + 1);
    lightRow(id);
    setId(null);
  }, [id, rows, reach, open]);

  useEffect(() => {
    if (!id) return undefined;
    const timer = setTimeout(() => setId(null), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [id]);

  return useCallback((/** @type {string | undefined} */ made) => { if (made) setId(made); }, []);
}
