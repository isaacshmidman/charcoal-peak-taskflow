// @ts-nocheck
/**
 * @file The right page of the journal: a note. A slim strip of controls,
 * then the page, which scrolls as one: when it was begun and where the
 * climb was then, with its stamp, the title, the body, and a drawing at
 * its foot. Then the formatting bar.
 *
 * Mounted with key={note.id} by the page, so switching notes gives a
 * fresh editor and a fresh autosave baseline. It is deliberately NOT
 * remounted while the task dialog is open — that is what lets the page
 * put the caret and scroll position back exactly where they were.
 *
 * Notes autosave, including while blank: pressing New note creates the
 * note immediately, the opposite of the task forms, where nothing is written
 * until the button. (One left blank is thrown away by the page.) The strip
 * says how saving stands (hooks/useNoteForm.js).
 *
 * The Schedule switch in the header turns the note into a schedule
 * builder (schedule/ScheduleBuilder.jsx): the day in slots, in place of
 * the text. Switching it off shows the text again, untouched, and keeps
 * the schedule for next time.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { ArrowLeft, Copy, Maximize2, Minimize2, Pin, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorLoadBoundary } from "@/components/tasks/TaskForm/TitleAndDescription";
import Toolbar from "@/components/tasks/richtext/Toolbar";
import { useNoteForm } from "@/hooks/useNoteForm";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { notBlank } from "@/lib/blank-notes";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import SettingsToggle from "@/components/settings/SettingsToggle";
import { activeSchedule, parseSchedule, scheduleFromDefaults } from "@/lib/schedule";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useBilling } from "@/hooks/useBilling";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ScheduleBuilder from "./schedule/ScheduleBuilder";
import ScheduleSettings from "./schedule/ScheduleSettings";
import AddToCalendar from "./schedule/AddToCalendar";
import PageHead from "./journal/PageHead";
import Sketch from "./journal/Sketch";
import { useScheduleEditor } from "./schedule/useScheduleEditor";
import { useScheduleDefaults } from "./schedule/useScheduleDefaults";

const RichDescriptionEditor = lazy(() => import("@/components/tasks/RichDescriptionEditor"));

const NOTE_WORD_LIMIT = 5000;

const SAVING = { saving: "Saving…", saved: "Saved", kept: "Kept on this device", failed: "Couldn't save that change" };

/** A button on the strip: taller under a finger. */
const stripButton = "h-8 w-8 shrink-0 text-ink-400 dark:text-ink-500 [@media(pointer:coarse)]:h-10";

export default function NoteCanvas({
  note,
  onSave,
  taskStatusById,
  onMakeTask,
  onOpenTask,
  onEditorReady,
  scrollRef,
  className,
  onBack,
  onDelete,
  takeDraftRef,
  metresOn,
  onPin,
  onCopy,
  alone,
  onAlone,
}) {
  // The formatting bar is this pane's, along its bottom edge — so the
  // editor hands its focus state up instead of docking a bar of its own.
  const [editor, setEditor] = useState(null);
  const [focused, setFocused] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // On a phone the keyboard covers the bottom of the pane, taking the
  // toolbar with it. Shrink the section by the covered strip (plus a
  // little breathing room) so the bar sits just above the keys.
  const keyboardInset = useKeyboardInset();

  const { form, setForm: setWords, take, state: saving } = useNoteForm({ note, onSave });
  // Anything typed or switched here and the note is no longer a blank one.
  const setForm = (change) => {
    notBlank(note.id);
    setWords(change);
  };

  const schedule = useMemo(() => parseSchedule(form.schedule_json), [form.schedule_json]);
  const scheduleOn = !!schedule?.enabled;
  const scheduleEditor = useScheduleEditor(schedule, (next) => setForm((f) => ({ ...f, schedule_json: JSON.stringify(next) })));
  const { defaults: scheduleDefaults, save: saveScheduleDefaults } = useScheduleDefaults();
  // Off keeps the schedule (and on brings it back); the first time on lays
  // out the day from the pinned settings — the whole day in hours if none.
  // Basic has one schedule at a time (the server enforces it; this says
  // which one is on, before a save it would refuse).
  const { isBasic } = useBilling();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [limitNote, setLimitNote] = useState(null);

  const [justBegun, setJustBegun] = useState(false);

  const setScheduleOn = (on) => {
    if (on && isBasic) {
      const other = (queryClient.getQueryData(["notes"]) || []).find((n) => n.id !== note.id && activeSchedule(n));
      if (other) {
        setLimitNote(other);
        return;
      }
    }
    // The text editor unmounts while the schedule shows; the bar must not
    // hold on to it (a new one arrives through onEditorReady).
    if (on) setEditor(null);
    // The first time over a note with words, say where they went.
    setJustBegun(on && !parseSchedule(form.schedule_json));
    setForm((f) => {
      const existing = parseSchedule(f.schedule_json);
      if (!existing && !on) return f;
      return { ...f, schedule_json: JSON.stringify(existing ? { ...existing, enabled: on } : scheduleFromDefaults(scheduleDefaults)) };
    });
  };

  // Deleting takes the note as it reads now, half-typed words and all, and
  // ends its autosave: what is deleted must not be saved a moment later.
  useEffect(() => {
    if (!takeDraftRef) return undefined;
    takeDraftRef.current = take;
    return () => { if (takeDraftRef.current === take) takeDraftRef.current = null; };
  }, [takeDraftRef, take]);

  const copy = () => {
    let { schedule_json } = form;
    const off = isBasic && schedule?.enabled;
    if (off) schedule_json = JSON.stringify({ ...schedule, enabled: false });
    const title = form.title.trim();
    onCopy({ ...form, title: title ? `${title} (copy)` : "", schedule_json, tags: note.tags || [], priority_id: note.priority_id || "" });
    if (off) showDeleteToast({ label: "The copy's schedule is off. Basic shows one at a time.", hideUndo: true, duration: 6000 });
  };

  const words = editor && !editor.isDestroyed ? editor.storage.characterCount?.words?.() ?? 0 : 0;

  // The title wraps: it grows a line at a time instead of running off the
  // edge of the pane, which is what a one-line field did to a long one.
  const titleRef = useRef(null);
  // Fitted again when its width changes: the divider is dragged, or on a
  // phone the page is shown, having had no size at all until then.
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return undefined;
    const fit = () => {
      if (!el.clientWidth) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } });
    watch.observe(el);
    return () => watch.disconnect();
  }, [form.title, scheduleOn]);

  // A brand-new note opens with the caret in its title, ready to be named.
  // Only when it is truly blank: an older note isn't re-focused every time
  // it's opened, which on a phone would throw the keyboard up.
  useEffect(() => {
    if (!note.title && !note.content_text && !note.schedule_json) titleRef.current?.focus({ preventScroll: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  const edited = note.updated_date ? formatDistanceToNow(new Date(note.updated_date), { addSuffix: true }) : "";

  return (
    <section
      className={cn("flex min-h-0 flex-1 flex-col", className)}
      style={keyboardInset ? { paddingBottom: keyboardInset + 12 } : undefined}
    >
      {/* A slim strip for what the note is and can do — when it was last
          changed, and the schedule controls — kept off the title's line so
          the title has the full width to itself. */}
      <div className="relative z-10 flex h-11 shrink-0 items-center gap-1 pl-3 pr-3 sm:pl-14 sm:pr-4">
        {/* Back to the list — only reachable below sm, where the two
            panes swap instead of sitting side by side. */}
        {onBack && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Back to notes"
            data-testid="note-back"
            className="-ml-1.5 h-8 w-8 shrink-0 text-ink-500 dark:text-ink-400 sm:hidden [@media(pointer:coarse)]:h-10"
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        {onAlone && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={alone ? "Show the list" : "Write without the list"}
            aria-pressed={alone}
            title={alone ? "Show the list (Escape)" : "Write without the list"}
            data-testid="note-alone"
            className={cn(stripButton, "-ml-2 hidden sm:inline-flex")}
            onClick={onAlone}
          >
            {alone ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        )}
        <p className="line-clamp-2 min-w-0 flex-1 text-xs leading-tight text-ink-400 dark:text-ink-500" data-testid="note-saving">
          {SAVING[saving] || (edited ? `Edited ${edited}` : "")}
        </p>
        {onPin && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={note.pinned ? "Unpin note" : "Pin note"}
            aria-pressed={!!note.pinned}
            title={note.pinned ? "Unpin" : "Pin to the top and Home"}
            data-testid="note-pin"
            className={cn(stripButton, note.pinned && "text-ink-900 dark:text-ink-100")}
            onClick={onPin}
          >
            <Pin className={cn("h-4 w-4", note.pinned && "fill-current")} />
          </Button>
        )}
        {onCopy && (
          <Button type="button" variant="ghost" size="icon" aria-label="Make a copy" title="Make a copy" data-testid="note-copy" className={stripButton} onClick={copy}>
            <Copy className="h-4 w-4" />
          </Button>
        )}
        {onDelete && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Delete note"
            title="Delete note"
            data-testid="note-delete"
            className={cn(stripButton, "hover:bg-red-50 hover:text-red-600 dark:hover:bg-night-danger dark:hover:text-red-400")}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
        {scheduleOn && <AddToCalendar schedule={schedule} />}
        {scheduleOn && (
          <ScheduleSettings schedule={schedule} editor={scheduleEditor} defaults={scheduleDefaults} saveDefaults={saveScheduleDefaults} />
        )}
        <label className="flex shrink-0 cursor-pointer items-center gap-2 pl-1 text-xs font-medium text-ink-500 dark:text-ink-400">
          Schedule
          <SettingsToggle checked={scheduleOn} onChange={setScheduleOn} label="Schedule builder" />
        </label>
      </div>

      {/* The note: title and body in one column that scrolls together, like
          a page. The column keeps a readable width however wide the pane. */}
      <div ref={scrollRef} className="journal-dots relative min-h-0 flex-1 overflow-y-auto" data-testid="note-scroll">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-5 pb-6 pt-2 sm:px-12 sm:pt-3">
          <PageHead note={note} metresOn={metresOn} />
          <textarea
            ref={titleRef}
            rows={1}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value.replace(/\n/g, " ") }))}
            placeholder="Title"
            aria-label="Note title"
            data-testid="note-title-input"
            // Enter drops into the body, so the title reads as the note's
            // first line and the next line is ordinary paragraph text.
            // Focus the contenteditable directly rather than going through
            // editor.chain().focus() — the command is a no-op from here,
            // while the DOM call reliably moves the caret.
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              scrollRef.current?.querySelector(".tiptap-prose")?.focus();
              editor?.commands.setTextSelection(0);
            }}
            className="by-hand mt-4 block w-full resize-none overflow-hidden bg-transparent pt-1 text-[1.9rem] font-bold leading-[1.2] text-ink-900 outline-none placeholder:font-normal placeholder:text-ink-300 dark:text-ink-100 dark:placeholder:text-ink-600 sm:text-[2.2rem]"
          />

          <div className="mt-2">
            {scheduleOn ? (
              <ScheduleBuilder
                schedule={schedule}
                editor={scheduleEditor}
                noteHasText={!!form.content_text.trim()}
                justBegun={justBegun}
                onShowText={() => setScheduleOn(false)}
              />
            ) : (
              <EditorLoadBoundary
                fallback={
                  <Textarea
                    placeholder="Write anything"
                    defaultValue={form.content_text || ""}
                    onChange={(e) => setForm((f) => ({ ...f, content_json: "", content_text: e.target.value }))}
                    className="min-h-[50vh] resize-none border-0 px-0 focus-visible:ring-0"
                  />
                }
              >
                <Suspense fallback={<div className="py-1 text-sm text-ink-400 dark:text-ink-500">Loading editor…</div>}>
                  <RichDescriptionEditor
                    // Read once, when it mounts — which is again after the
                    // schedule is switched off, so it starts from the latest text.
                    valueJson={form.content_json}
                    plainFallback={form.content_text}
                    wordLimit={NOTE_WORD_LIMIT}
                    chromeless
                    minHeight="30vh"
                    placeholder="Write anything"
                    toolbar="external"
                    onFocusChange={setFocused}
                    taskStatusById={taskStatusById}
                    onOpenTask={onOpenTask}
                    onEditorReady={(ed) => { setEditor(ed); onEditorReady?.(ed); }}
                    onChange={({ json, text }) => setForm((f) => ({ ...f, content_json: json, content_text: text }))}
                  />
                </Suspense>
              </EditorLoadBoundary>
            )}
          </div>
          <Sketch of={note.id} className="ml-auto mt-auto h-[5.6rem] shrink-0 translate-y-1 pt-3 text-ink-500 opacity-55 dark:text-ink-400" />
        </div>
      </div>

      {/* The formatting bar, along the bottom of the pane. It is there
          whenever the note's text is, at full strength while you're
          writing and quieter when you're not — not appearing and
          disappearing, which left an empty band where it had been. */}
      {editor && !editor.isDestroyed && !scheduleOn && (
        <div
          data-richtext-toolbar
          className={cn(
            "relative z-10 shrink-0 border-t border-border-hairline transition-opacity",
            focused || pickerOpen ? "opacity-100" : "opacity-60 hover:opacity-100"
          )}
        >
          {words >= NOTE_WORD_LIMIT && (
            <p role="status" data-testid="note-full" className="px-3 pt-1.5 text-xs text-sun-700 dark:text-sun-300">
              This note is full: it holds {NOTE_WORD_LIMIT.toLocaleString()} words. Carry on in a new one.
            </p>
          )}
          <Toolbar
            sayLeft
            editor={editor}
            placement="flush"
            onPickerOpenChange={setPickerOpen}
            wordLimit={NOTE_WORD_LIMIT}
            onMakeTask={onMakeTask}
          />
        </div>
      )}
      <AlertDialog open={!!limitNote} onOpenChange={(open) => { if (!open) setLimitNote(null); }}>
        <AlertDialogContent data-testid="schedule-limit">
          <AlertDialogHeader>
            <AlertDialogTitle>One schedule at a time on Basic</AlertDialogTitle>
            <AlertDialogDescription>
              {limitNote?.title?.trim() ? `“${limitNote.title.trim()}”` : "Another note"} is showing as a schedule. Switch it off
              first, or get Zephyrly Plus for as many as you like.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={() => navigate("/Settings#plus")}>See Plus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
