import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS, isMacLike } from "@/lib/shortcuts";
import { usePref } from "@/lib/device-prefs";
import { canUndoMore, forgetUndos, keepForRedo, rememberUndo, takeRedo, takeUndo } from "@/lib/undo-history";
import { cn } from "@/lib/utils";

/**
 * The app's one message, bottom left.
 *
 *   showDeleteToast({ label: "“Buy milk” deleted", onUndo, undone: "“Buy milk” is back" })
 *
 * `undone` is what the message says after Undo (else just "Undone"). With
 * `onRedo`, Mod+Shift+Z does it again; both must be safe to run in turns.
 *
 * It is one line: a long name in curly quotes is cut, never the words round
 * it. On a computer it stands at the foot's left, under the picture; on a
 * phone just above the bar.
 *
 * With Undo it stays seven seconds, without five (`duration` can only make
 * that longer), and it waits while pointed at, focused or out of sight.
 * `action: { label, run }` adds one more button (`also` a second, which
 * leaves the message up and reads `done` once `run` says it worked). `onGone` hears that it was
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

/**
 * @param {{ label: string, onUndo?: (() => any) | null, onRedo?: (() => any) | null, undone?: string,
 *   hideUndo?: boolean, duration?: number, action?: { label: string, run: () => any } | null,
 *   also?: { label: string, done?: string, run: () => any } | null, onGone?: () => void }} toast
 */
export function showDeleteToast({ label, onUndo, onRedo, undone, hideUndo = false, duration, action = null, also = null, onGone }) {
  if (!_setToast) return;
  const way = onUndo && !hideUndo ? rememberUndo(label, onUndo, { redo: onRedo, undone }) : null;
  const least = way ? WITH_UNDO_MS : PLAIN_MS;
  _setToast({ id: ++lastId, label, wayId: way?.id ?? null, action, also, onGone, duration: Math.max(duration ?? least, least) });
}

const button = "inline-flex shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-sun-400 transition-colors hover:text-sun-300 max-sm:min-h-12 max-sm:min-w-16 max-sm:px-3 max-sm:text-[15px]";

/**
 * The words on one line. Names (in curly quotes) give way first; a sentence
 * with no name in it wraps rather than losing its end.
 */
function Words({ label }) {
  const parts = label.split(/(“[^”]*”)/).filter(Boolean);
  if (!parts.some((part) => part.startsWith("“"))) return label;
  return parts.map((part, i) => (part.startsWith("“") ? (
    <span key={i} className="flex min-w-[3.5rem] shrink-[100]">
      “<span className="truncate">{part.slice(1, -1)}</span>”
    </span>
  ) : (
    <span key={i} className="min-w-0 whitespace-pre-wrap">{part}</span>
  )));
}

export default function DeleteToast() {
  const [toast, setToast] = useState(null);
  const toastRef = useRef(null);
  toastRef.current = toast;
  /** The message whose second button has done its work. */
  const [ran, setRan] = useState(0);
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

  // What stands at the foot on a phone (the offline mark) makes room for it.
  const up = !!toast;
  useEffect(() => {
    document.documentElement.classList.toggle("toast-up", up);
    return () => document.documentElement.classList.remove("toast-up");
  }, [up]);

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

  /** Say what happened, then do it, so anything it has to say itself comes after. */
  const act = (said, run, couldNot) => {
    _setToast?.({ id: ++lastId, ...said });
    const failed = () => showDeleteToast({ label: couldNot, action: { label: "Try again", run } });
    try {
      Promise.resolve(run()).catch(failed);
    } catch {
      failed();
    }
  };

  /** Run one way back: the one on the message, or else the latest there is. */
  const undo = () => {
    const shown = toastRef.current;
    const way = (shown?.wayId != null && takeUndo(shown.wayId)) || takeUndo();
    if (!way) return;
    undoneAt.current = Date.now();
    keepForRedo(way);
    act(
      { label: way.undone || "Undone", wayId: null, again: canUndoMore(), duration: UNDONE_MS },
      way.run,
      "That couldn't be undone",
    );
  };

  /** Do again what was last undone, with its Undo back. */
  const redo = () => {
    const way = takeRedo();
    if (!way?.redo) return;
    const back = rememberUndo(way.label, way.run, { redo: way.redo, undone: way.undone, again: true });
    act({ label: way.label, wayId: back.id, duration: WITH_UNDO_MS }, way.redo, "That couldn't be done again");
  };

  useShortcutEvent(SHORTCUT_EVENTS.undoDelete, undo);
  useShortcutEvent(SHORTCUT_EVENTS.redo, redo);

  const keys = singleKeys ? "z" : isMacLike() ? "Command Z" : "Control Z";

  return (
    // Stays in the page, so what appears in it is read out.
    <div className="pointer-events-none fixed bottom-20 left-4 right-4 z-[60] flex sm:bottom-6 sm:right-auto" aria-live="polite" data-testid="delete-toast-region">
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
            className={cn(
              "pointer-events-auto flex max-w-full touch-pan-y items-center gap-3 rounded-full bg-ink-900 py-2 pl-5 pr-2 shadow-pop dark:border dark:border-night-line-bold dark:bg-night-high",
              // No wider than the picture it stands under, where there is one.
              "sm:max-w-[clamp(21rem,calc(var(--picture,0px)-2rem),28rem)]",
              toast.also && "flex-wrap justify-end rounded-3xl",
            )}
            data-testid="delete-toast"
          >
            <span
              className={cn("flex min-w-0 flex-1 items-baseline py-1 text-[13px] font-medium text-white dark:text-ink-100", toast.also && "basis-full")}
              title={toast.label}
            >
              <Words label={toast.label} />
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
            {toast.also && (
              <button
                type="button"
                onClick={async () => { const { id } = toast; if (await toast.also.run()) setRan(id); }}
                className={button}
              >
                {ran === toast.id ? toast.also.done || toast.also.label : toast.also.label}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss message"
              className="inline-flex h-8 w-8 shrink-0 max-sm:h-11 max-sm:w-11 items-center justify-center rounded-full text-ink-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
