// @ts-nocheck
/**
 * @file What goes with the clock of a climb, on the climb's own panel: since
 * when a paused clock has been paused, and a line at the foot of the window,
 * "Put it down for later" (n), for a thought that comes in the middle of the
 * work. It is saved with no date, and the clock goes on; when the climb ends,
 * PutDown.jsx says how many there were.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { usePref } from "@/lib/device-prefs";
import { dropPutDown, namePutDown, notePutDown } from "@/lib/climb/put-down";
import { isModalOpen, isTypingTarget } from "@/lib/shortcuts";
import { usePanelSlot } from "./usePanelSlot";
import { usePitchClock } from "./usePitchClock";

const NAME = "Put it down for later";

function Line({ climb, onClose }) {
  const [text, setText] = useState("");
  const inset = useKeyboardInset();
  const { createTask, deleteTask } = useOfflineMutation();
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);

  const save = (e) => {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    onClose();
    // It is on the list at once; a server that refuses it says so by itself (lib/save-trouble.js).
    const made = createTask({ title, status: "todo", task_type: "one_time", due_date: "" });
    const key = notePutDown(climb, title);
    made.then((task) => { if (task?.id) namePutDown(climb, key, task.id); }).catch(() => dropPutDown(climb, key));
    showDeleteToast({
      label: `“${title}” put down for later`,
      onUndo: async () => {
        dropPutDown(climb, key);
        await deleteTask((await made).id, { skipDeletedRecord: true });
      },
    });
  };

  return (
    <form
      onSubmit={save}
      className="dark fixed inset-x-3 z-[55] mx-auto max-w-md rounded-full bg-[var(--hill-5)] px-5 shadow-pop ring-1 ring-white/15 focus-within:ring-2 focus-within:ring-sun-400"
      style={{ bottom: `calc(max(1rem, env(safe-area-inset-bottom)) + ${inset}px)` }}
    >
      <input
        ref={input}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}
        // Left empty, it goes; with words on it, it waits.
        onBlur={() => { if (!text.trim()) onClose(); }}
        aria-label={NAME}
        placeholder={NAME}
        enterKeyHint="done"
        className="h-12 w-full bg-transparent text-base text-ink-50 outline-none placeholder:text-ink-300"
      />
    </form>
  );
}

export default function OnTheClock() {
  const { pitch, since } = usePitchClock();
  // Only beside the clock itself: anywhere else n means a new task, as it always does.
  const slot = usePanelSlot('[data-testid="on-the-wall"] .world-part-body', (body, made) => {
    const says = body.querySelector("[aria-live]");
    if (says) says.after(made);
    else body.append(made);
  });
  const singleKeys = usePref("singleKeys") === "on";
  const [open, setOpen] = useState(false);
  const there = Boolean(slot && pitch);
  useEffect(() => { if (!there) setOpen(false); }, [there]);

  useEffect(() => {
    if (!there || !singleKeys) return undefined;
    const onKey = (e) => {
      if ((e.key !== "n" && e.key !== "N") || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || isModalOpen()) return;
      // Before the app's own n, which would open the whole form over the clock.
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [there, singleKeys]);

  if (!there) return null;
  return (
    <>
      {createPortal(
        <div className="mt-1">
          {since && <p className="text-[15px] text-ink-200" data-testid="paused-since">{since}.</p>}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-keyshortcuts={singleKeys ? "n" : undefined}
            className="-mx-2 mt-1 rounded-full px-2 py-1.5 text-sm font-medium text-ink-200 outline-none hover:bg-white/10 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400"
          >
            {NAME}
            {singleKeys && <kbd aria-hidden="true" className="ml-2 hidden rounded border border-white/25 px-1.5 font-sans text-[11px] [@media(hover:hover)]:inline">n</kbd>}
          </button>
        </div>,
        slot,
      )}
      {open && <Line climb={pitch.startedAt} onClose={() => setOpen(false)} />}
    </>
  );
}
