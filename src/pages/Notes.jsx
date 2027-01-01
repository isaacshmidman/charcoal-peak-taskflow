// @ts-nocheck
/**
 * @file Notes, a climbing journal lying open on the hillside: what is in
 * it on the left page, the most recent first, and a note on the right.
 * Going from one to another turns the page. On a phone it is a pocket
 * notebook, one page at a time. A note is a document; nothing you type
 * here becomes a task on its own.
 *
 * Tasks come from SELECTIONS instead. Select text → Make task → the
 * existing TaskForm opens prefilled with that text as the title. Save and
 * the span gets the reserved yellow marker; cancel and nothing happened
 * at all, because task creation is deferred to the button.
 *
 * The marker is a link, not a lock: the prefill is a one-time copy, and
 * afterwards the note text and the task title are independent. Highlight
 * state is DERIVED from live task state (see richtext/taskLink.js) — the
 * note stores only a task id, so the two can never drift.
 *
 * The list can be sorted, narrowed to pinned or scheduled notes or to one
 * tag's, its headings folded, and notes in it chosen to tag, pin or delete
 * together, with one Undo. The open note keeps its place in the list until it
 * is left. A link from one note to another opens here, and Back returns. A
 * note opened from a search is lit where the words are. A full note is gone
 * on with in a new one that links back to it.
 *
 * Data: ["notes"] query + useOfflineEntityMutation("Note") — offline
 * cache/queue/replay ride the entity registry, no bespoke code here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { ArrowUpDown, NotebookPen, Pin, PinOff, Tag, Trash2 } from "lucide-react";
import PageHeader, { headerIconButton, PageSearch } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useClimb } from "@/components/climb/ClimbContext";
import { apiClient } from "@/api/apiClient";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useThrowAwayNote } from "@/hooks/useThrowAwayNote";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useMedia } from "@/hooks/useMedia";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { usePageSearch } from "@/hooks/usePageSearch";
import { useOpenNote } from "@/hooks/useOpenNote";
import { useDiscardBlankNotes } from "@/hooks/useDiscardBlankNotes";
import { useTaskActions } from "@/hooks/useTaskActions";
import { useChoosing } from "@/hooks/useChoosing";
import { useKeepTags } from "@/hooks/useKeepTags";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { sayGone } from "@/lib/gone-link";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import ChooseBar from "@/components/tasks/ChooseBar";
import ChooseTag from "@/components/tasks/ChooseTag";
import { cn } from "@/lib/utils";
import TwoPane from "@/components/ui/two-pane";
import TaskForm from "@/components/tasks/TaskForm";
import NoteSidebar from "@/components/notes/NoteSidebar";
import NoteCanvas from "@/components/notes/NoteCanvas";
import { NOTE_ORDERS, NOTE_SHOWS, noteMatches, noteSections, noteShown, noteTags, orderNotes, readFoldedNotes, showTag, tagShown, useNoteOrder, writeFoldedNotes } from "@/lib/note-list";
import { goingOnFrom, relinkNote } from "@/lib/note-links";
import { noteName } from "@/lib/note-name";
import { sameWords, sendDrafts, wordsOfNote } from "@/lib/note-drafts";
import { madeBlank, notBlank } from "@/lib/blank-notes";
import { relinkTask } from "@/lib/note-task-links";
import { awaitingFirstAnswer } from "@/lib/loading";
import { newPage, pageOf } from "@/lib/climb/log";
import { useWeekStart } from "@/lib/device-prefs";
import { useTodayStart } from "@/hooks/useTodayStart";
import { climbedDays } from "@/lib/climb/metres";
import Desk, { OnTheEdge } from "@/components/notes/journal/Desk";
import Sketch from "@/components/notes/journal/Sketch";
import { usePageTurn } from "@/components/notes/journal/usePageTurn";
import "@/components/notes/journal/journal.css";

// The list's divider has no sticky points. A constant, so the split hook
// isn't rebuilt on every render.
const NO_DETENTS = [];

/** The left page starts at about two fifths of the book. */
const startWidth = () => (typeof window === "undefined" ? 380 : Math.round(Math.min(window.innerWidth - 60, 1536) * (window.innerWidth < 1280 ? 0.36 : 0.34)));

const counted = (n) => `${n} note${n === 1 ? "" : "s"}`;
/** A tag in a message, in quotes, cut if it is very long. */
const quoted = (name) => `“${name.length > 40 ? `${name.slice(0, 39)}…` : name}”`;

/** The spine is where the left page ends (journal.css). */
const moveSpine = (px) => document.documentElement.style.setProperty("--spine", `${px + 15}px`);

export default function Notes() {
  const [search, setSearch] = usePageSearch();
  const [showSearch, setShowSearch] = useState(() => !!search);
  const [order, setOrder] = useNoteOrder();
  // Which notes the list shows; not kept, so a visit never starts with some missing.
  const [show, setShow] = useState("all");
  // The list folded away, so the page has the whole book.
  const [folded, setFolded] = useState(false);
  // Below sm the two panes can't sit side by side, and stacking them
  // would bury the editor under the whole note list. Show one at a time
  // instead, the way Notes behaves on a phone.
  const roomy = useMedia("(min-width: 640px)");

  // Task dialog state. `taskDraft` seeds a NEW task from a selection;
  // `editingTask` opens an existing one from its dot.
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [taskDraft, setTaskDraft] = useState(null);
  const [editingTask, setEditingTask] = useState(null);

  const editorRef = useRef(null);
  const scrollRef = useRef(null);
  // Hands over the open note as it reads right now, and stops saving it.
  const takeDraftRef = useRef(null);
  // The span a pending new task should mark, captured before the dialog
  // opens. It is NOT cleared when the dialog closes: the task form closes
  // first and submits after (see TaskForm commitAndClose), so clearing on
  // close threw the span away before the task existed and nothing was ever
  // linked. It's consumed once the task is created, replaced by the next
  // Make task, and cleared when an existing task is opened. Cancelling
  // can't mark anything: marking only happens after a task is created.
  const pendingRangeRef = useRef(null);
  // Where "/" asked for a task, whose name goes there once it exists.
  const pendingPlaceRef = useRef(null);
  // The editor either was taken from: if another note is open by the time
  // the task is saved, nothing is written into it.
  const pendingEditorRef = useRef(null);
  // Where to put the reader back afterwards: caret + scroll.
  const restoreRef = useRef(null);

  const queryClient = useQueryClient();
  const keepTags = useKeepTags();
  const noteMutation = useOfflineEntityMutation("Note");
  const { throwAway, bringBack } = useThrowAwayNote();
  const { createTask, updateTask } = useOfflineMutation();
  // Deleting a task here is as anywhere: the same question about repeats,
  // the same message and Undo. One brought back has a new id, and the words
  // that marked it follow it.
  const actions = useTaskActions({
    onRestored: (from, to) => relinkTask({ from, to, editor: editorRef.current, queryClient, update: noteMutation.update }),
  });

  const notesQuery = useQuery({
    queryKey: ["notes"],
    queryFn: () => apiClient.entities.Note.list("-updated_date", 500),
  });
  const { data: everyNote = [], isLoading } = notesQuery;
  // Notes on their way out. Kept off the page by name, so a list that was
  // already on its way from the server can't bring one back for a moment.
  const [going, setGoing] = useState(() => new Set());
  // The same, to be read in the moment: two clicks can come before a redraw.
  const goingRef = useRef(new Set());
  const notes = useMemo(() => (going.size ? everyNote.filter((n) => !going.has(n.id)) : everyNote), [everyNote, going]);

  // Every task, including subtasks and calendar-sourced ones: a note can
  // link to anything with an id, and this only ever reads status.
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });

  // The single source of truth for every highlight in every open note.
  // Because it comes from the shared ["tasks"] cache, completing a task
  // anywhere in the app repaints the note that mentions it.
  const taskStatusById = useMemo(() => {
    const map = new Map();
    for (const task of tasks) map.set(task.id, task.status);
    return map;
  }, [tasks]);

  // The open note, as it was when it was opened: the list places it by that.
  const [held, setHeld] = useState(null);
  const sortedNotes = useMemo(
    () => orderNotes(notes.filter((n) => noteShown(n, show) && noteMatches(n, search)), order, held),
    [notes, show, search, order, held]
  );
  const today = useTodayStart();
  const weekStartsOn = useWeekStart();
  const sections = useMemo(
    () => noteSections(sortedNotes, { order, show, today, weekStartsOn, held }),
    [sortedNotes, order, show, today, weekStartsOn, held]
  );
  const [foldedHeads, setFoldedHeads] = useState(readFoldedNotes);
  const setHeadFolded = (keys, closed) => setFoldedHeads((was) => {
    const next = new Set(was);
    keys.forEach((key) => (closed ? next.add(key) : next.delete(key)));
    writeFoldedNotes(next);
    return next;
  });
  /** The rows there are to see: what a Shift-press and "all" mean. A search looks inside the folded ones. */
  const inSight = useMemo(
    () => sections.flatMap((section) => (!search && foldedHeads.has(section.key) ? [] : section.notes)),
    [sections, search, foldedHeads]
  );
  const picked = useChoosing(inSight);
  const tags = useMemo(() => noteTags(notes), [notes]);

  const ready = !isLoading && !notesQuery.isFetching;
  const { openNote, open, close, follow } = useOpenNote({ notes, fallback: inSight[0] || sortedNotes[0], ready, roomy });
  const openNoteId = openNote?.id ?? null;
  // Left (another note, or the list), it takes its place by what it is now.
  if (openNote ? held?.id !== openNote.id : held) {
    // A note made offline that gets its real id is still the one being written.
    const synced = held?.id.startsWith("offline_") && openNote?.created_date === held.created_date;
    const { id, title, content_text, schedule_json, updated_date, created_date } = openNote || {};
    setHeld(!openNote ? null : synced ? { ...held, id } : { id, title, content_text, schedule_json, updated_date, created_date });
  }
  // What comes later (a saved copy, an Undo) must use the address as it is then.
  const openRef = useRef(open);
  openRef.current = open;
  const openIdRef = useRef(openNoteId);
  openIdRef.current = openNoteId;

  useDiscardBlankNotes(openNoteId, ready);

  // Words left unsaved when the app was closed are sent once the list is in.
  const heardFromServer = notesQuery.isFetchedAfterMount && !notesQuery.isError;
  useEffect(() => {
    if (heardFromServer) sendDrafts(queryClient.getQueryData(["notes"]) || [], noteMutation.update, openNoteId);
  }, [heardFromServer]);

  const alone = folded && roomy && !!openNote;
  useEffect(() => {
    if (!alone) return undefined;
    const onKey = (e) => {
      // A menu or a window that is open takes Escape first.
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]')) return;
      setFolded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alone]);

  // What the pages are stamped with: how far up each day got.
  const climb = useClimb();
  const metresOn = useMemo(() => {
    if (!climb?.shown) return () => 0;
    const days = new Map(climbedDays({ tasks: climb.tasks, priorities: climb.priorities }).map((d) => [d.day, d.metres]));
    return (day) => days.get(day) || 0;
  }, [climb?.shown, climb?.tasks, climb?.priorities]);

  // Every change of page is seen: turned on, turned back, or torn out.
  const { book, lift } = usePageTurn(`${openNoteId} ${roomy}`);
  const wayTo = (id) => {
    const [from, to] = [openNoteId, id].map((one) => sortedNotes.findIndex((n) => n.id === one));
    return to >= 0 && to < from ? "back" : "on";
  };

  // A note opened from a search, on this page or over any (the search over
  // everything sends its words along), is lit where they are found.
  const [found, setFound] = useState(null);
  const lights = useRef(0);
  const light = (id, words) => setFound({ id, words, turn: ++lights.current });
  const { state: sent } = useLocation();
  const heard = useRef(null);
  useEffect(() => {
    if (!sent?.find || !openNoteId || heard.current === sent.at) return;
    heard.current = sent.at;
    light(openNoteId, sent.find);
  }, [sent, openNoteId]);

  const saveNote = useCallback((id, data) => noteMutation.update(id, data), [noteMutation]);

  // A blank note is created at once: pressing New note gives you a blank
  // page that's already real. Left blank, it goes again (useDiscardBlankNotes).
  const newNote = async (page) => {
    const created = await noteMutation.create({ title: "", content_json: "", content_text: "", ...(page?.title ? page : null), schedule_json: "" });
    lift("on");
    if (!created?.id) return;
    // A new page has nothing to be shown by, and must not go missing.
    setShow("all");
    setHeadFolded(["Today", "Others"], false);
    if (!page?.title) madeBlank(created.id);
    openRef.current(created.id);
  };

  const selectNote = (id) => {
    if (id !== openNoteId) lift(wayTo(id));
    if (search.trim()) light(id, search);
    open(id);
  };
  const showList = () => { lift("back"); close(); };

  const pinNote = (note) => {
    notBlank(note.id);
    noteMutation.update(note.id, { pinned: !note.pinned }).catch(() => showDeleteToast({ label: "That couldn't be saved.", hideUndo: true }));
  };

  const copyNote = async (data) => {
    const from = openNoteId;
    const copy = await noteMutation.create(data);
    if (!copy?.id) return;
    setShow("all");
    lift("on");
    openRef.current(copy.id);
    showDeleteToast({ label: "Copy made", undone: "The copy is gone", onUndo: async () => { openRef.current(from); await noteMutation.remove(copy.id); } });
  };

  // The new note a full one is gone on with takes the caret once it is there.
  const writeOnRef = useRef(null);
  /** A full note is gone on with in a new one, which links back to it. */
  const goOn = async (full) => {
    const from = openNote;
    // `full` is its words as they read now, whether or not they are saved yet.
    const title = full.title.trim();
    const words = goingOnFrom(from, noteName(full, "the note before"));
    const made = { title: title ? `${title} (continued)` : "", ...words, schedule_json: "", tags: from.tags || [], priority_id: from.priority_id || "" };
    const next = await noteMutation.create(made);
    if (!next?.id) return;
    setShow("all");
    setHeadFolded(["Today", "Others"], false);
    lift("on");
    writeOnRef.current = next.id;
    openRef.current(next.id);
    showDeleteToast({
      label: "New note begun",
      undone: "The new note is gone",
      onUndo: async () => {
        openRef.current(from.id);
        const now = (queryClient.getQueryData(["notes"]) || []).find((n) => n.id === next.id);
        if (!now) return;
        const draft = openIdRef.current === next.id ? takeDraftRef.current?.() : null;
        const asItReads = { ...now, ...draft };
        // Untouched, it simply goes. Written in, a copy is kept in Recently deleted.
        if (sameWords(asItReads, wordsOfNote(made))) await noteMutation.remove(next.id);
        else await throwAway(asItReads);
      },
    });
  };

  /** Today's page: opened if it is begun, and begun if it isn't, with what has been climbed so far on it. */
  const openToday = () => {
    const now = new Date();
    const begun = pageOf(notes, now);
    if (begun) selectNote(begun.id);
    else newNote(newPage(now, climb?.shown ? { name: climb.route.name, climbed: climb.route.climbed, done: climb.route.stops.filter((stop) => stop.done).map((stop) => stop.task.title) } : null));
  };

  /**
   * The notes leave the list at once and the rest happens behind them. One
   * that no copy can be made of, for Recently deleted, comes back.
   */
  const deleteNotes = async (listed) => {
    const leaving = listed.filter((n) => !goingRef.current.has(n.id));
    if (!leaving.length) return;
    leaving.forEach((n) => goingRef.current.add(n.id));
    const ids = new Set(leaving.map((n) => n.id));
    // The open note may hold words that aren't saved yet: they go with it.
    const draft = ids.has(openNoteId) ? takeDraftRef.current?.() : null;
    const doomed = leaving.map((n) => (n.id === openNoteId ? { ...n, ...draft } : n));
    const place = sortedNotes.findIndex((n) => n.id === openNoteId);
    const stays = (n) => !ids.has(n.id);
    const next = sortedNotes.slice(place + 1).find(stays) || sortedNotes.slice(0, Math.max(place, 0)).reverse().find(stays) || null;
    setGoing((was) => new Set([...was, ...ids]));
    // The note being read stays open when it is another one that goes.
    if (ids.has(openNoteId)) {
      lift("tear");
      if (!roomy) close();
      else if (next) open(next.id);
    }
    ids.forEach(notBlank);

    const gone = doomed.map((note) => throwAway(note));

    showDeleteToast({
      label: doomed.length === 1 ? "Note deleted" : `${counted(doomed.length)} deleted`,
      duration: 6000,
      onUndo: async () => {
        const records = await Promise.allSettled(gone);
        for (const [i, result] of records.entries()) {
          const note = doomed[i];
          // One that never went is already back.
          if (result.status !== "fulfilled" || !result.value) continue;
          const restored = await bringBack(note, result.value);
          if (!restored?.id) continue;
          // It has a new id, and the links that led to it follow.
          relinkNote({ from: note.id, to: restored.id, editor: editorRef.current, queryClient, update: noteMutation.update, openId: openIdRef.current });
          if (roomy && note.id === openNoteId) openRef.current(restored.id);
        }
      },
    });

    const results = await Promise.allSettled(gone);
    const failed = doomed.filter((_, i) => results[i].status === "rejected");
    if (!failed.length) return;
    failed.forEach((n) => goingRef.current.delete(n.id));
    setGoing((was) => { const left = new Set(was); failed.forEach((n) => left.delete(n.id)); return left; });
    // The words typed last stay with the note that stayed.
    if (draft && failed.some((n) => n.id === openNoteId)) noteMutation.update(openNoteId, draft).catch(() => {});
    showDeleteToast({
      label: failed.length === 1 ? "That note couldn't be deleted. It's back in your list." : `${counted(failed.length)} couldn't be deleted. They're back in your list.`,
      hideUndo: true,
      duration: 6000,
    });
  };
  const deleteNote = (note) => deleteNotes([note]);

  /** Pin or tag several, saying so once, with one Undo for them all. */
  const changeNotes = (some, change, label, alsoUndo) => {
    const save = (id, data) => noteMutation.update(id, data).catch(() => showDeleteToast({ label: "That couldn't be saved.", hideUndo: true }));
    const before = some.map((note) => {
      const data = change(note);
      return { id: note.id, data, was: Object.fromEntries(Object.keys(data).map((key) => [key, note[key] ?? (key === "tags" ? [] : false)])) };
    });
    before.forEach(({ id, data }) => { notBlank(id); save(id, data); });
    showDeleteToast({
      label,
      onUndo: () => Promise.all([...before.map(({ id, was }) => save(id, was)), alsoUndo?.()]),
    });
  };

  /** All pinned: unpin them. Otherwise pin the ones that aren't. */
  const pinNotes = (some) => {
    const pinned = !some.every((n) => n.pinned);
    const changing = some.filter((n) => !!n.pinned !== pinned);
    changeNotes(changing, () => ({ pinned }), `${counted(changing.length)} ${pinned ? "pinned" : "unpinned"}`);
  };

  const tagNotes = (some, name) => {
    const changing = some.filter((n) => !(n.tags || []).includes(name));
    if (!changing.length) {
      showDeleteToast({ label: `Already tagged ${quoted(name)}` });
      return;
    }
    const forget = keepTags([name]);
    changeNotes(changing, (n) => ({ tags: [...(n.tags || []), name] }), `Tagged ${counted(changing.length)} ${quoted(name)}`, forget);
  };

  const removeTag = (note, name) =>
    changeNotes([note], (n) => ({ tags: (n.tags || []).filter((t) => t !== name) }), `Removed the tag ${quoted(name)}`);

  /** Go where a link in the words leads. */
  const followLink = (id) => {
    if (!notes.some((n) => n.id === id)) {
      sayGone("note", id);
      return;
    }
    if (id !== openNoteId) lift(wayTo(id));
    follow(id);
  };

  // With words typed in Search everything, the note starts titled with them.
  useShortcutEvent(SHORTCUT_EVENTS.newTask, (detail) => newNote(detail));
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));

  // ── Selection ⇄ task ───────────────────────────────────────────────
  // Remember exactly where the writer was before the dialog takes over.
  const capturePlace = (range) => {
    pendingRangeRef.current = range || null;
    pendingPlaceRef.current = null;
    const editor = editorRef.current;
    pendingEditorRef.current = editor;
    restoreRef.current = {
      from: range?.from ?? editor?.state.selection.from ?? null,
      to: range?.to ?? editor?.state.selection.to ?? null,
      scrollTop: scrollRef.current?.scrollTop ?? 0,
    };
  };

  // Put them back. Deferred a frame because Radix restores focus to the
  // trigger as it closes, and we need the last word.
  const restorePlace = () => {
    const saved = restoreRef.current;
    restoreRef.current = null;
    const editor = editorRef.current;
    if (!editor || !saved || saved.from == null) return;
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      editor.commands.focus();
      editor.commands.setTextSelection({ from: saved.from, to: saved.to });
      if (scrollRef.current) scrollRef.current.scrollTop = saved.scrollTop;
    });
  };

  const handleMakeTask = (text, range) => {
    capturePlace(range);
    setEditingTask(null);
    setTaskDraft({ title: text });
    setTaskFormOpen(true);
  };

  /** "/" and then Task: a new task, named where the line was. */
  const handleInsertTask = (pos) => {
    capturePlace(null);
    pendingPlaceRef.current = pos;
    setEditingTask(null);
    setTaskDraft(null);
    setTaskFormOpen(true);
  };

  const handleOpenTask = (taskId) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    capturePlace(null);
    pendingRangeRef.current = null; // an existing task never re-marks
    setTaskDraft(null);
    setEditingTask(task);
    setTaskFormOpen(true);
  };

  // Mark the captured span once the task actually exists. Selection is
  // put back afterwards so the doc change doesn't move the caret.
  const markRange = (taskId, range) => {
    const editor = editorRef.current;
    if (!editor || !range || editor.isDestroyed || editor !== pendingEditorRef.current) return;
    editor
      .chain()
      .setTextSelection(range)
      .setTaskLink({ taskId })
      .setTextSelection(range)
      .run();
  };

  // The new task's name, marked as its own, where "/" asked for it.
  const writeTask = (task, title, pos) => {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed || editor !== pendingEditorRef.current) return;
    editor.chain().insertContentAt(pos, [
      { type: "text", text: title, marks: [{ type: "taskLink", attrs: { taskId: task.id } }] },
      { type: "text", text: " " },
    ]).run();
  };

  const closeTaskForm = () => {
    setTaskFormOpen(false);
    setTaskDraft(null);
    setEditingTask(null);
    restorePlace();
  };

  const tools = (
    <>
      <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} label="Search notes" />
      {!showSearch && (
        <Button type="button" variant="ghost" size="icon" className={headerIconButton} aria-label="Today's page" title="Today's page: begin it, or go back to it" data-testid="todays-page" onClick={openToday}>
          <NotebookPen className="h-[18px] w-[18px]" />
        </Button>
      )}
      {!showSearch && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className={cn(headerIconButton, "relative")} aria-label={show === "all" ? "Sort notes" : "Sort notes. Only some are shown"} title="Sort notes" data-testid="note-order">
              <ArrowUpDown className="h-[18px] w-[18px]" />
              {show !== "all" && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sun-500" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[min(32rem,var(--radix-dropdown-menu-content-available-height))] min-w-[12rem] overflow-y-auto">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={order} onValueChange={setOrder}>
              {NOTE_ORDERS.map((o) => <DropdownMenuRadioItem key={o.id} value={o.id}>{o.label}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Show</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={show} onValueChange={setShow}>
              {NOTE_SHOWS.map((o) => <DropdownMenuRadioItem key={o.id} value={o.id}>{o.label}</DropdownMenuRadioItem>)}
              {(tags.length > 0 || tagShown(show)) && <DropdownMenuLabel>Tagged</DropdownMenuLabel>}
              {[...new Set([...tags, ...(tagShown(show) ? [tagShown(show)] : [])])].map((tag) => (
                <DropdownMenuRadioItem key={tag} value={showTag(tag)}><span className="max-w-[14rem] truncate">{tag}</span></DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );

  return (
    <div className="relative -mx-[var(--gutter)] flex h-[calc(100dvh-73px)] min-h-[22rem] flex-col sm:overflow-clip sm:h-[calc(100dvh-var(--header-height))]">
      <Desk />
      {/* On a phone the list has the sky over it, as every page does; an
          open note has the screen to itself, with its own way back. */}
      {!roomy && !openNote && <div className="shrink-0 px-[var(--gutter)]"><PageHeader title="Notes">{tools}</PageHeader></div>}

      <div ref={book} className="journal relative z-[7] mx-auto flex min-h-0 w-full max-w-[96rem] flex-1 flex-col sm:mt-[5.4rem] sm:w-[calc(100%-3.75rem)] lg:w-[calc(100%-5.5rem)] [@media(max-height:700px)]:sm:mt-[3.4rem]">
        <OnTheEdge />
        <div aria-hidden="true" className="journal-cover hidden sm:block" />
        {/* What is in it | a note: the app's one two-column block
            (ui/two-pane.jsx), the same as the calendar's day view, with the
            book's spine for a divider. On a phone the two can't sit side by
            side, so one shows at a time. The left page never takes more
            than half the book and drags freely; double-click parks it at a
            third. */}
        <TwoPane
          className={cn("relative flex-1", alone && "journal-alone")}
          storageKey="journal_spine"
          sized="start"
          narrow={openNote ? "end" : "start"}
          minSize={256}
          defaultSize={startWidth()}
          maxFraction={0.5}
          snapFractions={NO_DETENTS}
          resetFraction={0.34}
          dividerTitle="Drag to resize. Double-click for a third and two thirds."
          onSize={moveSpine}
          startClassName={cn("journal-paper journal-page journal-page-start", alone && "sm:hidden")}
          endClassName="journal-paper journal-page journal-page-end"
          start={
            <>
              <div aria-hidden="true" className="journal-wire shrink-0 sm:hidden" />
              {roomy && (
                <header className="flex shrink-0 items-start justify-between gap-2 px-[var(--page-pad)] pb-3 pt-4">
                  <h1 className="by-hand min-w-0 truncate pl-2 text-[2.1rem] font-bold leading-[1.15]">Notes</h1>
                  <div className="flex shrink-0 items-center gap-0.5">{tools}</div>
                </header>
              )}
              <NoteSidebar
                notes={sortedNotes}
                activeId={openNoteId}
                shown={roomy ? !alone : !openNote}
                onSelect={selectNote}
                onDelete={deleteNote}
                onDeleteChosen={() => { deleteNotes(picked.chosen); picked.clear(); }}
                onPin={pinNote}
                picked={picked}
                onWrite={() => newNote()}
                show={show}
                onShowAll={() => setShow("all")}
                sections={sections}
                folded={foldedHeads}
                onFold={(key) => setHeadFolded([key], !foldedHeads.has(key))}
                search={search}
                isLoading={awaitingFirstAnswer(notesQuery)}
                metresOn={metresOn}
              />
            </>
          }
          end={
            // On a phone there is no second page until a note is opened.
            !roomy && !openNote ? null : openNote ? (
              <NoteCanvas
                // Fresh editor + fresh autosave baseline per note. NOT keyed on
                // anything that changes while the task dialog is open, so the
                // note underneath survives it untouched.
                key={openNote.id}
                onBack={showList}
                onDelete={() => deleteNote(openNote)}
                onPin={() => pinNote(openNote)}
                onCopy={copyNote}
                alone={alone}
                onAlone={() => setFolded((f) => !f)}
                note={openNote}
                onSave={saveNote}
                taskStatusById={taskStatusById}
                onMakeTask={handleMakeTask}
                onOpenTask={handleOpenTask}
                onInsertTask={handleInsertTask}
                onFollow={followLink}
                onRemoveTag={(tag) => removeTag(openNote, tag)}
                onEditorReady={(editor) => {
                  editorRef.current = editor;
                  if (writeOnRef.current !== openNote.id) return;
                  writeOnRef.current = null;
                  editor.commands.focus("end");
                }}
                scrollRef={scrollRef}
                takeDraftRef={takeDraftRef}
                metresOn={metresOn}
                notes={notes}
                find={found?.id === openNote.id ? found : null}
                onFound={() => setFound(null)}
                onGoOn={goOn}
              />
            ) : (
              <section className="journal-dots flex flex-1 flex-col items-center justify-center gap-5 p-6 pb-24 text-center">
                <Sketch of="" name={search ? "compass" : "tent"} className="h-36 text-ink-500 dark:text-ink-400" />
                <div>
                  <h2 className="by-hand text-3xl font-bold">{search ? "Nothing matches" : "A blank page"}</h2>
                  <p className="mx-auto mt-1.5 max-w-xs text-pretty text-[15px] text-ink-500 dark:text-ink-400">
                    {search ? "Try another word, or clear the search." : "Write anything. Begin with today, or with whatever is on your mind."}
                  </p>
                </div>
                {!search && !isLoading && <Button type="button" variant="outline" onClick={openToday}>Begin today’s page</Button>}
              </section>
            )
          }
        />
        <span aria-hidden="true" className={cn("journal-ribbon hidden", !alone && "sm:block")} style={{ left: "calc(var(--spine) + 6px)" }} />
      </div>

      <TaskForm
        open={taskFormOpen}
        onOpenChange={(o) => { if (!o) closeTaskForm(); else setTaskFormOpen(true); }}
        task={editingTask}
        initialDraft={taskDraft || undefined}
        onSubmit={async (data, subtaskTitles = [], existingId = null) => {
          const id = editingTask?.id ?? existingId;
          if (id) {
            await updateTask(id, data);
            return { id };
          }
          const created = await createTask(data);
          for (let i = 0; i < subtaskTitles.length; i++) {
            await createTask({
              title: subtaskTitles[i],
              status: "todo",
              task_type: "one_time",
              parent_id: created?.id,
              order: i,
            });
          }
          // The span is marked only now, once a task really exists —
          // which is why cancelling leaves the text untouched.
          if (created?.id && pendingRangeRef.current) {
            markRange(created.id, pendingRangeRef.current);
            pendingRangeRef.current = null;
          }
          const place = pendingPlaceRef.current;
          if (created?.id && place != null) {
            writeTask(created, data.title, place);
            pendingPlaceRef.current = null;
          }
          return created;
        }}
        onDelete={(task) => {
          // The task goes; the words stay. The mark is left in place and
          // simply stops painting, because its task is no longer found.
          actions.remove(task);
          closeTaskForm();
        }}
      />

      <ChooseBar
        picked={picked}
        label="Chosen notes"
        buttons={[
          {
            label: "Tag",
            icon: Tag,
            ask: (act, button) => <ChooseTag onPick={(tag) => act((some) => tagNotes(some, tag))}>{button}</ChooseTag>,
          },
          picked.chosen.length && picked.chosen.every((n) => n.pinned)
            ? { label: "Unpin", icon: PinOff, run: pinNotes }
            : { label: "Pin", icon: Pin, run: pinNotes },
          { label: "Delete", icon: Trash2, run: deleteNotes, danger: true },
        ]}
      />

      {actions.dialogs}
    </div>
  );
}
