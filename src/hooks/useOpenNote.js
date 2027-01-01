// @ts-check
/**
 * @file Which note is open, kept in the address as `?note=<id>`, so a
 * reload, a bookmark or a link opens the same one. Beside the list (a wide
 * screen) some note is always open and choosing another replaces the entry.
 * On a phone the list and a note are two places: opening one is a step, and
 * Back returns to the list. Following a link from one note to another is a
 * step everywhere, so Back returns to the note that led there.
 */
import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

/**
 * @param {{ notes: any[], fallback: any, ready: boolean, roomy: boolean }} opts
 *   `ready`: the list is all here, so an id that isn't in it names nothing.
 *   `fallback`: what to show beside the list when the address names none.
 */
export function useOpenNote({ notes, fallback, ready, roomy }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const wanted = params.get("note");
  const last = useRef(/** @type {any} */ (null));

  let found = wanted ? notes.find((n) => n.id === wanted) : null;
  // A note made offline gets its real id when it syncs; it is still the one open.
  if (!found && wanted?.startsWith("offline_") && last.current?.id === wanted) {
    found = notes.find((n) => n.created_date === last.current.created_date);
  }
  const waiting = Boolean(wanted) && !found && !ready;
  const beside = roomy && !waiting ? notes.find((n) => n.id === last.current?.id) || fallback || null : null;
  const openNote = found || beside;
  if (openNote) last.current = openNote;

  const write = useCallback((/** @type {string | null} */ id, /** @type {{ replace: boolean, state: any }} */ how) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set("note", id);
      else next.delete("note");
      return next;
    }, how);
  }, [setParams]);

  useEffect(() => {
    if (waiting) return;
    if (roomy ? (openNote?.id ?? null) !== wanted && (openNote || ready) : wanted && openNote?.id !== wanted && (openNote || ready)) {
      write(openNote?.id ?? null, { replace: true, state });
    }
  }, [waiting, roomy, openNote, wanted, ready, state, write]);

  const open = (/** @type {string} */ id) => {
    if (id === wanted) return;
    const step = !roomy && !wanted;
    write(id, { replace: !step, state: step ? { noteStep: true } : state });
  };
  /** Go where a link in the open note leads. */
  const follow = (/** @type {string} */ id) => {
    if (id !== wanted) write(id, { replace: false, state: { ...state, noteStep: false } });
  };
  /** Back to the list, on a phone. */
  const close = () => {
    last.current = null;
    if (state?.noteStep) navigate(-1);
    else write(null, { replace: true, state });
  };

  return { openNote, open, close, follow };
}
