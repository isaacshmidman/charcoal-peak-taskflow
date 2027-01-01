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
 * The editor comes with the page, not after it, so a note opens with its
 * words already as they'll look. In the words, "/" on an empty line offers
 * things to put there and "[[" links to another note (richtext/suggest.js).
 * At its foot, the notes that link to this one. Opened from a search, it is
 * scrolled to the words and they are lit a moment (richtext/foundWords.js).
 *
 * The small clock among the note's signs turns it into a schedule builder
 * (schedule/ScheduleBuilder.jsx): the day in slots, in place of the text,
 * and beside the clock, when it is. Switching it off shows the text again,
 * untouched, and keeps the schedule for next time.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { ArrowLeft, Clock, Copy, Heading2, List, ListChecks, Maximize2, Minimize2, Minus, Pin, Quote, SquareCheck, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorLoadBoundary } from "@/components/tasks/TaskForm/TitleAndDescription";
import Toolbar from "@/components/tasks/richtext/Toolbar";
import RichDescriptionEditor from "@/components/tasks/RichDescriptionEditor";
import SuggestMenu from "@/components/tasks/richtext/SuggestMenu";
import { Suggest } from "@/components/tasks/richtext/suggest";
import { noteLinkClicks } from "@/components/tasks/richtext/noteLinkClicks";
import { useMedia } from "@/hooks/useMedia";
import { linkingTo, noteHref, noteIdOf } from "@/lib/note-links";
import { noteName } from "@/lib/note-name";
import { sayWhen } from "@/lib/schedule-words";
import { FOUND_MS, FoundWords, lightFound, soughtFor } from "@/components/tasks/richtext/foundWords";
import NavTip from "@/components/nav/NavTip";
import { useNoteForm } from "@/hooks/useNoteForm";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { notBlank } from "@/lib/blank-notes";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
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

const NOTE_WORD_LIMIT = 5000;

/** How many notes "[[" lists at once; the rest are found by typing. */
const LINKED_SHOWN = 8;

/** What "/" offers, and the other words each is found by. */
const BLOCKS = [
  { id: "heading", label: "Heading", also: "title", icon: Heading2, run: (editor) => editor.chain().focus().setHeading({ level: 2 }).run() },
  { id: "list", label: "List", also: "bullet points", icon: List, run: (editor) => editor.chain().focus().toggleBulletList().run() },
  { id: "checklist", label: "Checklist", also: "todo to-do tick boxes", icon: ListChecks, run: (editor) => editor.chain().focus().toggleTaskList().run() },
  { id: "quote", label: "Quote", also: "", icon: Quote, run: (editor) => editor.chain().focus().setBlockquote().run() },
  { id: "line", label: "Line", also: "divider rule separator", icon: Minus, run: (editor) => editor.chain().focus().setHorizontalRule().run() },
];

/** A note's name, or "" when it has no words at all. */
const titleOf = (note) => noteName(note, "");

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
  onFollow,
  onInsertTask,
  onRemoveTag,
  notes = [],
  find,
  onFound,
  onGoOn,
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
  const phone = useMedia("(max-width: 639px)");
  // Only as much as the keys cover of this pane: on a phone it ends above the
  // bottom bar, which the keyboard hides as well.
  const sectionRef = useRef(null);
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const bottom = sectionRef.current?.getBoundingClientRect().bottom;
    setLift(keyboardInset && bottom ? Math.max(0, Math.round(bottom - (window.innerHeight - keyboardInset))) + 8 : 0);
  }, [keyboardInset]);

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

  // The editor is made once, so what it calls is read through a ref.
  const followRef = useRef(onFollow);
  followRef.current = onFollow;
  const links = useRef({
    follow: (href) => {
      const id = noteIdOf(href);
      if (!id) return false;
      followRef.current?.(id);
      return true;
    },
    nameOf: (href) => {
      const id = noteIdOf(href);
      const found = id && (queryClient.getQueryData(["notes"]) || []).find((n) => n.id === id);
      return found ? titleOf(found) : "";
    },
  }).current;
  const [extensions] = useState(() => [Suggest, noteLinkClicks(links.follow), FoundWords]);

  const suggestions = (kind, query) => {
    const q = query.trim().toLowerCase();
    if (kind === "blocks") {
      const task = { id: "task", label: "Task", also: "todo to-do", icon: SquareCheck, run: (ed) => onInsertTask?.(ed.state.selection.from) };
      return [...BLOCKS, ...(onInsertTask ? [task] : [])].filter((b) => !q || `${b.label} ${b.also}`.toLowerCase().split(" ").some((word) => word.startsWith(q)));
    }
    // A note still waiting to be saved has no lasting address to point at.
    return (queryClient.getQueryData(["notes"]) || [])
      .filter((n) => n.id !== note.id && !n.id.startsWith("offline_") && titleOf(n) && titleOf(n).toLowerCase().includes(q))
      .sort((a, b) => String(b.updated_date || "").localeCompare(String(a.updated_date || "")))
      .slice(0, LINKED_SHOWN)
      .map((other) => ({
        id: other.id,
        label: titleOf(other),
        run: (ed) => ed.chain().focus().insertContent([
          { type: "text", text: titleOf(other), marks: [{ type: "link", attrs: { href: noteHref(other.id) } }] },
          { type: "text", text: " " },
        ]).run(),
      }));
  };

  const words = editor && !editor.isDestroyed ? editor.storage.characterCount?.words?.() ?? 0 : 0;
  const linkedFrom = useMemo(() => linkingTo(notes, note.id), [notes, note.id]);

  // Opened from a search: scroll to the first place the words are, and light
  // them for a moment. In a schedule they are in the slots' own fields.
  const unlight = useRef(null);
  const foundRef = useRef(onFound);
  foundRef.current = onFound;
  useEffect(() => {
    if (!find || (!scheduleOn && (!editor || editor.isDestroyed))) return;
    // After the page has its size (on a phone it had none while the list showed).
    const frame = requestAnimationFrame(() => {
      const page = scrollRef.current;
      if (!page) return;
      let top = null;
      let clear = null;
      if (scheduleOn) {
        const fields = [...page.querySelectorAll("input, textarea:not([data-testid='note-title-input'])")];
        const field = soughtFor(find.words).map((sought) => fields.find((one) => one.value.toLowerCase().includes(sought))).find(Boolean);
        if (field) {
          field.classList.add("note-found");
          top = field.getBoundingClientRect().top;
          clear = () => field.classList.remove("note-found");
        }
      } else if (!editor.isDestroyed) {
        const lit = lightFound(editor, find.words);
        if (lit) {
          top = editor.view.coordsAtPos(lit.at).top;
          clear = lit.clear;
        }
      }
      if (top !== null) {
        const box = page.getBoundingClientRect();
        // Left alone when it is already well in sight.
        if (top < box.top || top > box.top + box.height * 0.7) page.scrollTop += top - box.top - box.height / 3;
      }
      // A second search takes the first one's light.
      unlight.current?.();
      const timer = setTimeout(() => clear?.(), FOUND_MS);
      unlight.current = () => { clearTimeout(timer); clear?.(); };
      foundRef.current?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [find, editor, scheduleOn, scrollRef]);
  useEffect(() => () => unlight.current?.(), []);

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
      ref={sectionRef}
      className={cn("flex min-h-0 flex-1 flex-col", className)}
      style={lift ? { paddingBottom: lift } : undefined}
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
        <NavTip label={scheduleOn ? "Back to writing" : "Make it a schedule"} end className="print:hidden">
          <button
            type="button"
            role="switch"
            aria-checked={scheduleOn}
            aria-label="Schedule builder"
            data-testid="note-schedule"
            onClick={() => setScheduleOn(!scheduleOn)}
            className={cn(
              "inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium hover:bg-selected [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:min-w-10",
              scheduleOn ? "bg-ink-900/5 px-2 text-ink-900 dark:bg-white/10 dark:text-ink-100" : "text-ink-400 dark:text-ink-500"
            )}
          >
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
            {scheduleOn && <span className="max-w-[7.5rem] truncate sm:max-w-[13rem]" data-testid="note-when">{sayWhen(schedule)}</span>}
          </button>
        </NavTip>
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
            className="by-hand mt-1 block w-full sm:mt-4 resize-none overflow-hidden bg-transparent pt-1 text-[1.9rem] font-bold leading-[1.2] text-ink-900 outline-none placeholder:font-normal placeholder:text-ink-300 dark:text-ink-100 dark:placeholder:text-ink-600 sm:text-[2.2rem]"
          />

          {note.tags?.length > 0 && (
            <ul aria-label="Tags" className="mt-1.5 flex flex-wrap gap-1.5" data-testid="note-tags">
              {note.tags.map((tag) => (
                <li key={tag} className="inline-flex min-w-0 max-w-full items-center gap-0.5 rounded-md bg-ink-900/5 pl-2 text-xs font-medium text-ink-700 dark:bg-white/10 dark:text-ink-200">
                  <span className="min-w-0 truncate">{tag}</span>
                  <button
                    type="button"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => onRemoveTag?.(tag)}
                    className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-2"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}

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
                  extensions={extensions}
                  links={links}
                />
              </EditorLoadBoundary>
            )}
          </div>
          {linkedFrom.length > 0 && (
            <nav aria-label="Linked from" className="mt-8 border-t border-border-hairline pt-3" data-testid="note-linked-from">
              <h2 className="text-[11px] font-medium text-ink-500 dark:text-ink-400">Linked from</h2>
              <ul className="mt-1">
                {linkedFrom.map((other) => (
                  <li key={other.id}>
                    <button
                      type="button"
                      onClick={() => onFollow?.(other.id)}
                      className="by-hand -mx-1 block min-h-8 max-w-full truncate rounded px-1 text-left text-[19px] text-ink-700 underline-offset-4 hover:underline dark:text-ink-200 [@media(pointer:coarse)]:min-h-11"
                    >
                      {noteName(other)}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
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
              This note is full.{" "}
              <button type="button" onClick={() => onGoOn?.(form)} className="min-h-6 font-semibold underline underline-offset-4 [@media(pointer:coarse)]:min-h-11">
                Go on in a new one
              </button>
            </p>
          )}
          <Toolbar
            phone={phone}
            sayLeft
            editor={editor}
            placement="flush"
            onPickerOpenChange={setPickerOpen}
            wordLimit={NOTE_WORD_LIMIT}
            onMakeTask={onMakeTask}
          />
        </div>
      )}
      {editor && !editor.isDestroyed && !scheduleOn && <SuggestMenu editor={editor} items={suggestions} />}
      <AlertDialog open={!!limitNote} onOpenChange={(open) => { if (!open) setLimitNote(null); }}>
        <AlertDialogContent data-testid="schedule-limit">
          <AlertDialogHeader>
            <AlertDialogTitle>One schedule at a time on Basic</AlertDialogTitle>
            <AlertDialogDescription>
              {limitNote && titleOf(limitNote) ? `“${titleOf(limitNote)}”` : "Another note"} is showing as a schedule. Switch it off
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
