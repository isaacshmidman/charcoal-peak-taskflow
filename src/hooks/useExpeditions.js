// @ts-nocheck
/**
 * @file Every expedition (lib/climb/expedition.js), and what can be done
 * with one: set off on it, change it, or make it an ordinary tag again.
 */
import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useClimb } from "@/components/climb/ClimbContext";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { toDateStr } from "@/lib/dates";
import { expeditionsOf } from "@/lib/climb/expedition";

const NONE = [];

/** @returns {{ tags: any[], ready: boolean, all: import("@/lib/climb/expedition").Way[], today: string }} */
export function useExpeditions() {
  const { tasks, ready, todayStart } = useClimb();
  const { data: tags = NONE, isSuccess } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });
  const all = useMemo(() => expeditionsOf(tags, tasks, todayStart), [tags, tasks, todayStart]);
  return { tags, ready: ready && isSuccess, all, today: toDateStr(todayStart) };
}

export function useExpeditionChanges() {
  const queryClient = useQueryClient();
  const saved = useOfflineEntityMutation("SavedTag");

  /** Make a tag an expedition, saving the tag first if it isn't yet. */
  const setOff = useCallback(async (name, expedition) => {
    const expedition_json = JSON.stringify({ v: 1, by: "", reached: "", ...expedition });
    const there = (queryClient.getQueryData(["savedTags"]) || []).find((tag) => tag.name === name);
    if (there) await saved.update(there.id, { expedition_json });
    else await saved.create({ name, expedition_json });
  }, [queryClient, saved]);

  const change = useCallback((way, changes) => saved.update(way.id, { expedition_json: JSON.stringify({ ...way.stored, ...changes }) }), [saved]);
  /** Its tag and its tasks stay as they are. */
  const giveUp = useCallback((way) => saved.update(way.id, { expedition_json: "" }), [saved]);

  return { setOff, change, giveUp };
}
