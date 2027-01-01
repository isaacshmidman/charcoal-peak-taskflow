// @ts-nocheck
/**
 * @file The route card: tomorrow's hours, written on a piece of paper by
 * the fire, for whoever wants to plan them. It is a note with a schedule on
 * it (lib/climb/route-card.js), with the same builder the journal has.
 * What's in the bag can be dropped onto it, it can go to the calendar, and
 * it can be thrown in the fire.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, ChevronDown, ChevronUp, Flame, Map as MapIcon } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import AddToCalendar from "@/components/notes/schedule/AddToCalendar";
import ScheduleBuilder from "@/components/notes/schedule/ScheduleBuilder";
import { useScheduleEditor } from "@/components/notes/schedule/useScheduleEditor";
import { useScheduleDefaults } from "@/components/notes/schedule/useScheduleDefaults";
import { useAutosave } from "@/hooks/useAutosave";
import { useBilling } from "@/hooks/useBilling";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useThrowAwayNote } from "@/hooks/useThrowAwayNote";
import { cardFor, isOnCard, newCard, slotFor, writeOnCard } from "@/lib/climb/route-card";
import * as sound from "@/lib/climb/sound";
import { sayMinutes } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";
import { activeSchedule, isFilled, parseSchedule } from "@/lib/schedule";
import { sunTimes } from "@/lib/sun";
import "@/components/notes/journal/journal.css";

const tool = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-400 outline-none transition-colors hover:bg-selected hover:text-ink-100 focus-visible:ring-2 focus-visible:ring-sun-400";

/** Send a copy of something across the camp, and tell when it lands. */
function fly(from, to, { spin = 0, small = 0.4, ms = 420, burn = false } = {}) {
  const camp = from?.closest("[data-testid=camp]");
  if (!camp || !to) return Promise.resolve();
  const [a, home] = [from.getBoundingClientRect(), camp.getBoundingClientRect()];
  const copy = from.cloneNode(true);
  copy.removeAttribute("data-testid");
  copy.setAttribute("aria-hidden", "true");
  copy.setAttribute("inert", "");
  copy.style.cssText = `position:absolute;left:${a.left - home.left}px;top:${a.top - home.top}px;width:${a.width}px;height:${a.height}px;margin:0;z-index:20;pointer-events:none;overflow:hidden`;
  camp.append(copy);
  const [dx, dy] = [to.x - (a.left + a.width / 2), to.y - (a.top + a.height / 2)];
  const flight = copy.animate(
    [
      { transform: "none", opacity: 1, filter: "none" },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 60}px) rotate(${spin / 2}deg) scale(${(1 + small) / 2})`, opacity: 1, filter: "none", offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg) scale(${small})`, opacity: burn ? 0.2 : 0, filter: burn ? "brightness(3) sepia(1) saturate(4)" : "none" },
    ],
    { duration: ms, easing: burn ? "cubic-bezier(.5,0,.8,.6)" : "cubic-bezier(.3,.1,.3,1)" },
  );
  return flight.finished.catch(() => {}).then(() => copy.remove());
}

/** The card itself, open or folded, while there is one. */
function Card({ note, day, bag, open, onFold, onBurn }) {
  const still = useReducedMotion();
  const paper = useRef(null);
  const [text, setText] = useState(note.schedule_json);
  const schedule = useMemo(() => parseSchedule(text), [text]);
  const editor = useScheduleEditor(schedule, (next) => setText(JSON.stringify(next)));
  const notes = useOfflineEntityMutation("Note");
  const payload = useMemo(() => ({ schedule_json: text }), [text]);
  const { flush } = useAutosave({ payload, valid: true, onSave: (data) => notes.update(note.id, data) });
  const sun = useMemo(() => sunTimes(day), [day]);

  const written = schedule.slots.filter(isFilled).length;
  const waiting = bag.filter((task) => !isOnCard(schedule, task));
  const said = `${written} of ${schedule.slots.length} lines written`;

  // Unfolded, it is brought up to where it can be read.
  useEffect(() => {
    if (open) paper.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** A thing from the bag, onto its line. */
  const write = (task, chip) => {
    const row = paper.current?.querySelectorAll("[data-testid=schedule-slot]")[slotFor(schedule, task)];
    const refused = editor.apply((s) => writeOnCard(s, task), { quiet: true });
    if (refused) { editor.problem(refused); return; }
    sound.clip();
    if (still || !row || !chip) return;
    const r = row.getBoundingClientRect();
    fly(chip, { x: r.left + Math.min(r.width * 0.6, 260), y: r.top + r.height / 2 });
    row.animate([{ backgroundColor: "rgb(255 192 46 / 0)" }, { backgroundColor: "rgb(255 192 46 / 0.28)", offset: 0.35 }, { backgroundColor: "rgb(255 192 46 / 0)" }], { duration: 1100 });
  };

  if (!open) {
    return (
      <button type="button" onClick={() => onFold(true)} aria-expanded="false" className="route-card route-card--folded journal-paper group flex w-full items-center gap-3 rounded-md px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-sun-400">
        <MapIcon className="h-5 w-5 shrink-0 text-sun-400" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="by-hand block text-[19px] leading-tight text-ink-50">Tomorrow&apos;s hours</span>
          <span className="block text-sm text-ink-300">{said}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-ink-300 transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <motion.div
      ref={paper}
      className="route-card journal-paper scroll-mt-4 rounded-md pb-1"
      style={{ transformOrigin: "50% 0%" }}
      initial={still ? { opacity: 0 } : { opacity: 0, rotateX: -78, y: -14 }}
      animate={{ opacity: 1, rotateX: 0, y: 0 }}
      transition={still ? { duration: 0.15 } : { type: "spring", stiffness: 170, damping: 19 }}
      data-testid="route-card"
    >
      <div className="flex items-start gap-1 pl-4 pr-2 pt-3">
        <div className="min-w-0 flex-1">
          <h3 className="by-hand text-[22px] leading-tight text-ink-50">Tomorrow&apos;s hours</h3>
          <p className="text-sm text-ink-300">
            {sun.always ? said : `Sun up at ${sayMinutes(sun.sunrise)}, down at ${sayMinutes(sun.sunset)}`}
          </p>
        </div>
        <AddToCalendar schedule={schedule} />
        <Link to={`/Notes?note=${note.id}`} onClick={() => flush()} className={tool} aria-label="Open it in your notes" title="Open it in your notes"><BookOpen className="h-4 w-4" /></Link>
        <button type="button" className={tool} aria-label="Throw it in the fire" title="Throw it in the fire" onClick={() => onBurn({ ...note, schedule_json: text }, paper.current)}><Flame className="h-4 w-4" /></button>
        <button type="button" className={tool} aria-label="Fold it up" title="Fold it up" aria-expanded="true" onClick={() => { flush(); onFold(false); }}><ChevronUp className="h-4 w-4" /></button>
      </div>
      {waiting.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 px-4" role="group" aria-label="Write something from the bag on it">
          {waiting.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={(e) => write(task, e.currentTarget)}
              className="max-w-full truncate rounded-full border border-sun-400/60 bg-sun-400/15 px-3 py-1 text-sm text-ink-50 outline-none transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-sun-400/30 focus-visible:ring-2 focus-visible:ring-sun-400 active:scale-95"
            >
              {task.title}
            </button>
          ))}
        </div>
      )}
      <ScheduleBuilder schedule={schedule} editor={editor} noteHasText={!!note.content_text?.trim()} />
    </motion.div>
  );
}

/**
 * @param {{ day: Date, bag: object[], notes: object[], ready: boolean, fire: () => ({ x: number, y: number } | null), onFed: () => void }} props
 *   fire: where the flames are on the screen, for what's thrown in them.
 */
export default function RouteCard({ day, bag, notes, ready, fire, onFed }) {
  const still = useReducedMotion();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isBasic } = useBilling();
  const { defaults } = useScheduleDefaults();
  const mutation = useOfflineEntityMutation("Note");
  const { throwAway, bringBack } = useThrowAwayNote();
  const date = toDateStr(day);
  // Once one is open it stays the one, even if its date is changed on it.
  const [held, setHeld] = useState(null);
  const [open, setOpen] = useState(false);
  const [burning, setBurning] = useState(null);
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState(null);

  const there = notes.filter((n) => n.id !== burning);
  const note = there.find((n) => n.id === held && activeSchedule(n)) || cardFor(there, date);

  const begin = async () => {
    if (busy || !ready) return;
    // Basic has one schedule on at a time.
    const on = isBasic && (queryClient.getQueryData(["notes"]) || []).find((n) => activeSchedule(n));
    if (on) { setOther(on); return; }
    setBusy(true);
    sound.clip();
    try {
      const made = await mutation.create(newCard(day, defaults));
      setHeld(made?.id || null);
      setOpen(true);
    } catch {
      showDeleteToast({ label: "The card couldn't be started. Try again.", hideUndo: true });
    } finally {
      setBusy(false);
    }
  };

  const putAway = async () => {
    const was = parseSchedule(other.schedule_json);
    setOther(null);
    try {
      await mutation.update(other.id, { schedule_json: JSON.stringify({ ...was, enabled: false }) });
      await begin();
    } catch {
      showDeleteToast({ label: "That schedule couldn't be put away. Try again.", hideUndo: true });
    }
  };

  const burn = async (card, paper) => {
    const at = fire();
    setBurning(card.id);
    setOpen(false);
    if (!still && paper && at) fly(paper, at, { spin: 24, small: 0.08, ms: 780, burn: true }).then(onFed);
    else if (!still) onFed();
    const gone = throwAway(card);
    showDeleteToast({
      label: "Tomorrow's hours are in the fire",
      duration: 6000,
      onUndo: async () => {
        const record = await gone.catch(() => null);
        if (!record) return;
        const back = await bringBack(card, record);
        setHeld(back?.id || null);
        setOpen(true);
      },
    });
    try {
      await gone;
    } catch {
      setBurning(null);
      showDeleteToast({ label: "That card couldn't be thrown away. It's still here.", hideUndo: true, duration: 6000 });
    }
  };

  return (
    <div className="mt-4 [perspective:900px]">
      {note ? (
        // Not keyed by its id: it is the same card when the server gives it one.
        <Card
          note={note}
          day={day}
          bag={bag}
          open={open}
          onFold={(to) => { setHeld(note.id); setOpen(to); sound.clip(); }}
          onBurn={burn}
        />
      ) : (
        <Button variant="outline" className="h-10 gap-2 text-[15px]" onClick={begin} disabled={!ready || busy}>
          <MapIcon className="h-4 w-4" aria-hidden="true" /> Plan tomorrow&apos;s hours
        </Button>
      )}
      <AlertDialog open={!!other} onOpenChange={(next) => { if (!next) setOther(null); }}>
        <AlertDialogContent data-testid="schedule-limit">
          <AlertDialogHeader>
            <AlertDialogTitle>One schedule at a time on Basic</AlertDialogTitle>
            <AlertDialogDescription>
              {other?.title?.trim() ? `“${other.title.trim()}”` : "Another note"} is showing as a schedule. Put that one away to plan tomorrow (it&apos;s
              kept, and its switch brings it back), or get Zephyrly Plus for as many as you like.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <Button variant="outline" onClick={() => navigate("/Settings#plus")}>See Plus</Button>
            <AlertDialogAction onClick={putAway}>Put it away</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
