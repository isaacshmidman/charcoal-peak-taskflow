import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS, isMacLike } from "@/lib/shortcuts";
import { usePref } from "@/lib/device-prefs";
import { canUndoMore, forgetUndos, rememberUndo, takeUndo } from "@/lib/undo-history";

/**
 * The app's one message, bottom left.
 *
 *   showDeleteToast({ label: "“Buy milk” deleted", onUndo })
 *
 * With Undo it stays seven seconds, without five (`duration` can only make
 * that longer), and it waits while pointed at, focused or out of sight.
 * `action: { label, run }` adds one more button. `onGone` hears that it was
 * dismissed or timed out, not replaced.
 *
 * `z` (or Mod+Z) is Undo, and works again for the one before, message or no
 * message (lib/undo-history.js).
 */

let _setToast = null;
let lastId = 0;

const WITH_UNDO_MS = 7000;
const PLAIN_MS = 5000;
const UNDONE_MS = 2000;
/** A second press this soon after "Undone" is a double click, not another undo. */
const DOUBLE_MS = 400;

/** @param {{ label: string, onUndo?: (() => any) | null, hideUndo?: boolean, duration?: number, action?: { label: string, run: () => any } | null, onGone?: () => void }} toast */
export function showDeleteToast({ label, onUndo, hideUndo = false, duration, action = null, onGone }) {
  if (!_setToast) return;
  const way = onUndo && !hideUndo ? rememberUndo(label, onUndo) : null;
  const least = way ? WITH_UNDO_MS : PLAIN_MS;
  _setToast({ id: ++lastId, label, wayId: way?.id ?? null, action, onGone, duration: Math.max(duration ?? least, least) });
}

const button = "shrink-0 text-[13px] font-semibold text-sun-400 transition-colors hover:text-sun-300";

export default function DeleteToast() {
  const [toast, setToast] = useState(null);
  const toastRef = useRef(null);
  toastRef.current = toast;
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const leftRef = useRef({ id: 0, ms: 0 });
  const undoneAt = useRef(0);
  const singleKeys = usePref("singleKeys") === "on";

  useEffect(() => {
    _setToast = (next) => {
      // A new message isn't the one that was pointed at or focused.
      setPointed(false);
      setFocused(false);
      setToast(next);
    };
    return () => {
      _setToast = null;
      // Signed out: nobody else gets to undo these.
      forgetUndos();
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === "hidden");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const dismiss = () => {
    toastRef.current?.onGone?.();
    setToast(null);
  };

  const paused = pointed || focused || hidden;
  useEffect(() => {
    if (!toast) return undefined;
    if (leftRef.current.id !== toast.id) leftRef.current = { id: toast.id, ms: toast.duration };
    if (paused) return undefined;
    const started = Date.now();
    const timer = setTimeout(dismiss, leftRef.current.ms);
    return () => {
      clearTimeout(timer);
      // Never so little that it vanishes as the pointer leaves.
      leftRef.current.ms = Math.max(1000, leftRef.current.ms - (Date.now() - started));
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast?.id, paused]);

  /** Run one way back: the one on the message, or else the latest there is. */
  const undo = () => {
    const shown = toastRef.current;
    const way = (shown?.wayId != null && takeUndo(shown.wayId)) || takeUndo();
    if (!way) return;
    undoneAt.current = Date.now();
    // Said first, so anything the undo itself has to say comes after.
    _setToast?.({
      id: ++lastId,
      label: way.id === shown?.wayId ? "Undone" : `Undone: ${way.label}`,
      wayId: null,
      again: canUndoMore(),
      duration: UNDONE_MS,
    });
    const failed = () => showDeleteToast({ label: "That couldn't be undone", action: { label: "Try again", run: way.run } });
    try {
      Promise.resolve(way.run()).catch(failed);
    } catch {
      failed();
    }
  };

  useShortcutEvent(SHORTCUT_EVENTS.undoDelete, undo);

  const keys = singleKeys ? "z" : isMacLike() ? "Command Z" : "Control Z";

  return (
    // Stays in the page, so what appears in it is read out.
    <div className="pointer-events-none fixed bottom-20 left-4 z-50" aria-live="polite" data-testid="delete-toast-region">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            // Flicked to either side, it goes.
            drag="x"
            dragSnapToOrigin
            onDragEnd={(_, { offset, velocity }) => { if (Math.abs(offset.x) > 80 || Math.abs(velocity.x) > 500) dismiss(); }}
            onPointerEnter={() => setPointed(true)}
            onPointerLeave={() => setPointed(false)}
            onFocus={() => setFocused(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
            className="pointer-events-auto flex max-w-[calc(100vw-2rem)] touch-pan-y items-center gap-3 rounded-full bg-ink-900 py-2 pl-5 pr-2 shadow-pop dark:border dark:border-night-line-bold dark:bg-night-high sm:max-w-md"
            data-testid="delete-toast"
          >
            <span className="min-w-0 py-1 text-[13px] font-medium text-white dark:text-ink-100">
              {toast.label}
              {toast.wayId != null && <span className="sr-only">. Press {keys} to undo.</span>}
            </span>
            {toast.wayId != null && (
              <button type="button" onClick={undo} className={button} data-testid="delete-toast-undo">
                Undo
              </button>
            )}
            {toast.again && (
              <button
                type="button"
                onClick={() => { if (Date.now() - undoneAt.current >= DOUBLE_MS) undo(); }}
                className={button}
                aria-label="Undo the one before"
                data-testid="delete-toast-undo-again"
              >
                Undo
              </button>
            )}
            {toast.action && (
              <button type="button" onClick={() => { setToast(null); toast.action.run(); }} className={button}>
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss message"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
