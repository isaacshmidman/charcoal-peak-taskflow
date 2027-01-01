// @ts-check
/**
 * @file A note made here and left with nothing in it is quietly gone once
 * you are elsewhere: another note, the list, or another page. No copy is
 * kept, as there is nothing to keep.
 */
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { isOnline } from "@/lib/offlineCache";
import { isBlankNote } from "@/lib/note-list";
import { blankIds, notBlank } from "@/lib/blank-notes";
import { asBorn } from "@/lib/born-tags";

/** @param {string | null} openId @param {boolean} ready  the list is here */
export function useDiscardBlankNotes(openId, ready) {
  const queryClient = useQueryClient();
  const { remove } = useOfflineEntityMutation("Note");
  const open = useRef(openId);
  open.current = openId;
  const here = useRef(true);

  const discard = useRef(async (/** @type {string} */ _id) => {});
  discard.current = async (id) => {
    if (!blankIds().includes(id)) return;
    const note = /** @type {any[]} */ (queryClient.getQueryData(["notes"]) || []).find((n) => n.id === id);
    notBlank(id);
    if (!isBlankNote(asBorn(note))) return;
    // It may have been written in from somewhere else since: ask first.
    if (isOnline() && !id.startsWith("offline_")) {
      try {
        const fresh = await apiClient.entities.Note.get(id);
        if (!isBlankNote(asBorn(fresh))) return;
      } catch {
        return;
      }
    }
    await remove(id).catch(() => {});
  };

  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  useEffect(() => {
    if (!openId) return undefined;
    // A beat later: an effect run again at once hasn't left the note.
    return () => { setTimeout(() => { if (!here.current || open.current !== openId) discard.current(openId); }, 0); };
  }, [openId]);

  // Any left from before a reload.
  const swept = useRef(false);
  useEffect(() => {
    if (!ready || swept.current) return;
    swept.current = true;
    blankIds().filter((id) => id !== open.current).forEach((id) => discard.current(id));
  }, [ready]);
}
