// @ts-check
/**
 * @file Saving the open note, and saying how that stands. On top of
 * useAutosave: the moment the page is hidden or closed, anything waiting is
 * sent and written down (lib/note-drafts.js), and `state` says whether the
 * words are on their way, saved, or only on this device.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAutosave } from "@/hooks/useAutosave";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { getOfflineEntityHandle } from "@/lib/offlineEntityRegistry";
import { clearDraft, draftFor, sameWords, wordsOfNote, writeDraft } from "@/lib/note-drafts";

const waitingToSync = (/** @type {string} */ id) =>
  getOfflineEntityHandle("Note")?.getPending().some((m) => m.id === id || m.data?._offlineId === id);

/**
 * @param {{ note: any, onSave: (id: string, data: any) => Promise<unknown> }} opts
 */
export function useNoteForm({ note, onSave }) {
  // Words left unsaved when the page was last closed come back with the note.
  const [recovered] = useState(() => draftFor(note));
  const [form, setForm] = useState(() => recovered?.data ?? wordsOfNote(note));
  const online = useOnlineStatus();

  const confirmed = useRef(recovered?.base ?? wordsOfNote(note));
  const [result, setResult] = useState(/** @type {null | "saved" | "failed"} */ (null));
  const gone = useRef(false);
  // A slow save must not answer for a later one.
  const sent = useRef(0);
  const formRef = useRef(form);
  formRef.current = form;

  const save = useCallback(async (/** @type {any} */ data) => {
    const turn = ++sent.current;
    try {
      await onSave(note.id, data);
      clearDraft(note.id, data);
      if (turn !== sent.current) return;
      confirmed.current = data;
      setResult("saved");
    } catch {
      if (turn === sent.current) setResult("failed");
    }
  }, [onSave, note.id]);

  // valid: true unconditionally — a blank note is a legitimate state and
  // must persist as one.
  const { flush, reset } = useAutosave({ payload: form, valid: true, onSave: save });

  useEffect(() => {
    reset(confirmed.current);
    if (recovered) flush();
  }, [note.id]);

  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const leaving = () => {
      if (gone.current || sameWords(formRef.current, confirmed.current)) return;
      writeDraft(note.id, { data: formRef.current, base: confirmed.current, at: Date.now() });
      flushRef.current();
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") leaving(); };
    window.addEventListener("pagehide", leaving);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", leaving);
      document.removeEventListener("visibilitychange", onVisibility);
      // Switching notes or leaving the page: nothing typed is left behind.
      flushRef.current();
    };
  }, [note.id]);

  /** The words as they are, and no more saving: the note is being deleted. */
  const take = useCallback(() => {
    gone.current = true;
    reset(formRef.current);
    clearDraft(note.id);
    return formRef.current;
  }, [reset, note.id]);

  const dirty = !sameWords(form, confirmed.current);
  const onDeviceOnly = !online || waitingToSync(note.id);
  const state = dirty ? (result === "failed" ? "failed" : "saving")
    : result === "saved" ? (onDeviceOnly ? "kept" : "saved")
    : waitingToSync(note.id) ? "kept" : null;

  return { form, setForm, take, flush, state };
}
