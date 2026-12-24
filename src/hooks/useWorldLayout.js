// @ts-nocheck
/**
 * @file What this person put where on the mountain (backend/world-layout.js),
 * and changing it. Like Home's arrangement (useHomeLayout.js): the last one
 * this device saw is there at once, a change shows at once, and is put back,
 * with a line saying so, if it couldn't be saved.
 */
import { useCallback, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { tidyArrangement } from "@/lib/world/world";

const KEY = ["worldLayout"];

export function useWorldLayout() {
  const queryClient = useQueryClient();
  const { data = null } = useQuery({
    queryKey: KEY,
    queryFn: () => apiClient.worldLayout.get(),
    initialData: () => { const kept = apiClient.worldLayout.kept?.(); return kept ? kept.layout : undefined; },
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    retry: false,
  });
  const latest = useRef(0);
  const waiting = useRef(0);
  const confirmed = useRef(null);

  const save = useCallback(async (next) => {
    const turn = ++latest.current;
    // An answer already on its way is about how it was before.
    await queryClient.cancelQueries({ queryKey: KEY });
    if (waiting.current === 0) confirmed.current = queryClient.getQueryData(KEY) ?? null;
    waiting.current += 1;
    queryClient.setQueryData(KEY, next);
    try {
      const kept = await apiClient.worldLayout.set(next);
      confirmed.current = kept;
      if (turn === latest.current) queryClient.setQueryData(KEY, kept);
      return true;
    } catch {
      if (turn === latest.current) {
        queryClient.setQueryData(KEY, confirmed.current);
        showDeleteToast({ label: "Couldn’t save your mountain. Check your connection and try again.", hideUndo: true, duration: 5000 });
      }
      return false;
    } finally {
      waiting.current -= 1;
    }
  }, [queryClient]);

  return { arrangement: useMemo(() => tidyArrangement(data), [data]), arranged: Boolean(data), save };
}
