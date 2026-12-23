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
 * Data: ["notes"] query + useOfflineEntityMutation("Note") — offline
 * cache/queue/replay ride the entity registry, no bespoke code here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { NotebookPen } from "lucide-react";
import PageHeader, { headerIconButton, PageSearch } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { useClimb } from "@/components/climb/ClimbContext";
import { apiClient } from "@/api/apiClient";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useMedia } from "@/hooks/useMedia";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import TwoPane from "@/components/ui/two-pane";
import TaskForm from "@/components/tasks/TaskForm";
import NoteSidebar from "@/components/notes/NoteSidebar";
import NoteCanvas from "@/components/notes/NoteCanvas";
import { activeSchedule, scheduleSearchText } from "@/lib/schedule";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import { newPage, pageOf } from "@/lib/climb/log";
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

/** The spine is where the left page ends (journal.css). */
const moveSpine = (px) => document.documentElement.style.setProperty("--spine", `${px + 15}px`);

export default function Notes() {
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [openNoteId, setOpenNoteId] = useState(null);
  // Below sm the two panes can't sit side by side, and stacking them
  // would bury the editor under the whole note list. Show one at a time
  // instead, the way Notes behaves on a phone.
  const [mobilePane, setMobilePane] = useState("list");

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
  // Where to put the reader back afterwards: caret + scroll.
  const restoreRef = useRef(null);

  const noteMutation = useOfflineEntityMutation("Note");
  const deletedNoteMutation = useOfflineEntityMutation("DeletedNote");
  const { createTask, updateTask, deleteTask } = useOfflineMutation();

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

  const sortedNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = q
      ? notes.filter(
          (n) =>
            (n.title || "").toLowerCase().includes(q) ||
            (n.content_text || "").toLowerCase().includes(q) ||
            scheduleSearchText(activeSchedule(n)).toLowerCase().includes(q)
        )
      : notes;
    return [...matched].sort((a, b) =>
      String(b.updated_date || "").localeCompare(String(a.updated_date || ""))
    );
  }, [notes, search]);

  const openNote = notes.find((n) => n.id === openNoteId) || null;

  // What the pages are stamped with: how far up each day got.
  const climb = useClimb();
  const metresOn = useMemo(() => {
    if (!climb?.shown) return () => 0;
    const days = new Map(climbedDays({ tasks: climb.tasks, priorities: climb.priorities }).map((d) => [d.day, d.metres]));
    return (day) => days.get(day) || 0;
  }, [climb?.shown, climb?.tasks, climb?.priorities]);

  // Every change of page is seen: turned on, turned back, or torn out.
  const { book, lift } = usePageTurn(`${openNoteId} ${mobilePane}`);
  const wayTo = (id) => {
    const [from, to] = [openNoteId, id].map((one) => sortedNotes.findIndex((n) => n.id === one));
    return to >= 0 && to < from ? "back" : "on";
  };

  // Land on the most recent note so the page is never an empty right pane.
  useEffect(() => {
    if (openNoteId && notes.some((n) => n.id === openNoteId)) return;
    setOpenNoteId(sortedNotes[0]?.id || null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes.length, sortedNotes[0]?.id]);

  // A link to one note (`/Notes?note=<id>`, from Home's pinned notes)
  // opens it. The address is then tidied, so choosing another note isn't
  // undone by a reload.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("note");
  useEffect(() => {
    if (!wanted || isLoading) return;
    if (notes.some((n) => n.id === wanted)) {
      setOpenNoteId(wanted);
      setMobilePane("editor");
    }
    setParams((current) => { const next = new URLSearchParams(current); next.delete("note"); return next; }, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, isLoading]);

  const saveNote = useCallback((id, data) => noteMutation.update(id, data), [noteMutation]);

  // A blank note is created immediately and kept — pressing New note
  // gives you a blank page that's already real, Apple Notes style.
  const newNote = async (page) => {
    const created = await noteMutation.create({ title: "", content_json: "", content_text: "", ...(page?.title ? page : null), schedule_json: "" });
    lift("on");
    if (created?.id) setOpenNoteId(created.id);
    setMobilePane("editor");
  };

  const selectNote = (id) => {
    if (id !== openNoteId || mobilePane === "list") lift(wayTo(id));
    setOpenNoteId(id);
    setMobilePane("editor");
  };
  const showList = () => { if (mobilePane !== "list") lift("back"); setMobilePane("list"); };

  /** Today's page: opened if it is begun, and begun if it isn't, with what has been climbed so far on it. */
  const openToday = () => {
    const now = new Date();
    const begun = pageOf(notes, now);
    if (begun) selectNote(begun.id);
    else newNote(newPage(now, climb?.shown ? { name: climb.route.name, climbed: climb.route.climbed, done: climb.route.stops.filter((stop) => stop.done).map((stop) => stop.task.title) } : null));
  };

  /**
   * The note leaves the list at once and the rest happens behind it: a copy
   * into Recently deleted, then the note itself. If the copy can't be made
   * the note comes back, so nothing is ever lost without one.
   */
  const deleteNote = async (listed) => {
    if (goingRef.current.has(listed.id)) return;
    goingRef.current.add(listed.id);
    // The open note may hold words that aren't saved yet: they go with it.
    const note = listed.id === openNoteId ? { ...listed, ...takeDraftRef.current?.() } : listed;
    const place = sortedNotes.findIndex((n) => n.id === listed.id);
    const next = sortedNotes[place + 1] || sortedNotes[place - 1] || null;
    setGoing((ids) => new Set(ids).add(listed.id));
    // The note being read stays open when it is another one that goes.
    if (listed.id === openNoteId) {
      lift("tear");
      setOpenNoteId(next?.id || null);
      setMobilePane("list");
    }

    const { id: _id, ...snapshot } = note;
    const gone = (async () => {
      const record = await deletedNoteMutation.create({
        note_id: listed.id,
        title: note.title || "",
        content_json: note.content_json || "",
        content_text: note.content_text || "",
        schedule_json: note.schedule_json || "",
        pinned: !!note.pinned,
        tags: note.tags || [],
        priority_id: note.priority_id || "",
      });
      await noteMutation.remove(listed.id);
      return record;
    })();

    showDeleteToast({
      label: "Note deleted",
      duration: 6000,
      onUndo: async () => {
        const record = await gone.catch(() => null);
        if (!record) return; // It never went: the note is already back.
        const restored = await noteMutation.create(snapshot);
        if (restored?.id) setOpenNoteId(restored.id);
        if (record.id) await deletedNoteMutation.remove(record.id);
      },
    });

    try {
      await gone;
    } catch {
      goingRef.current.delete(listed.id);
      setGoing((ids) => { const left = new Set(ids); left.delete(listed.id); return left; });
      showDeleteToast({ label: "That note couldn't be deleted. It's back in your list.", hideUndo: true, duration: 6000 });
    }
  };

  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => newNote());
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));

  const showListRef = useRef(showList);
  showListRef.current = showList;
  // Tapping the Notes nav icon while a note is open returns to the list,
  // mirroring how the Settings icon returns to the settings menu.
  useEffect(() => {
    const handler = () => showListRef.current();
    window.addEventListener("navClicked:/Notes", handler);
    return () => window.removeEventListener("navClicked:/Notes", handler);
  }, []);

  // ── Selection ⇄ task ───────────────────────────────────────────────
  // Remember exactly where the writer was before the dialog takes over.
  const capturePlace = (range) => {
    pendingRangeRef.current = range || null;
    const editor = editorRef.current;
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
    if (!editor || !range || editor.isDestroyed) return;
    editor
      .chain()
      .setTextSelection(range)
      .setTaskLink({ taskId })
      .setTextSelection(range)
      .run();
  };

  const closeTaskForm = () => {
    setTaskFormOpen(false);
    setTaskDraft(null);
    setEditingTask(null);
    restorePlace();
  };

  const roomy = useMedia("(min-width: 640px)");
  const count = awaitingFirstAnswer(notesQuery) ? NO_COUNT_YET : <>{notes.length} note{notes.length !== 1 ? "s" : ""}</>;
  const tools = (
    <>
      <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} label="Search notes" />
      {!showSearch && (
        <Button type="button" variant="ghost" size="icon" className={headerIconButton} aria-label="Today's page" title="Today's page: begin it, or go back to it" data-testid="todays-page" onClick={openToday}>
          <NotebookPen className="h-[18px] w-[18px]" />
        </Button>
      )}
    </>
  );

  return (
    <div className="relative -mx-[var(--gutter)] flex h-[calc(100dvh-73px)] min-h-[22rem] flex-col sm:overflow-clip sm:h-[calc(100dvh-var(--header-height))]">
      <Desk />
      {/* On a phone the list has the sky over it, as every page does; an
          open note has the screen to itself, with its own way back. */}
      {!roomy && mobilePane !== "editor" && <div className="shrink-0 px-[var(--gutter)]"><PageHeader title="Notes" sub={count}>{tools}</PageHeader></div>}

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
          className="relative flex-1"
          storageKey="journal_spine"
          sized="start"
          narrow={mobilePane === "editor" ? "end" : "start"}
          minSize={256}
          defaultSize={startWidth()}
          maxFraction={0.5}
          snapFractions={NO_DETENTS}
          resetFraction={0.34}
          dividerTitle="Drag to resize. Double-click for a third and two thirds."
          onSize={moveSpine}
          startClassName="journal-paper journal-page journal-page-start"
          endClassName="journal-paper journal-page journal-page-end"
          start={
            <>
              <div aria-hidden="true" className="journal-wire shrink-0 sm:hidden" />
              {roomy && (
                <header className="flex shrink-0 items-start justify-between gap-2 px-[var(--page-pad)] pb-3 pt-4">
                  <div className="min-w-0 pl-2">
                    <h1 className="by-hand truncate text-[2.1rem] font-bold leading-[1.15]">Notes</h1>
                    <p className="text-[13px] text-ink-500 dark:text-ink-400">{count}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">{tools}</div>
                </header>
              )}
              <NoteSidebar
                notes={sortedNotes}
                activeId={openNoteId}
                onSelect={selectNote}
                onDelete={deleteNote}
                search={search}
                isLoading={awaitingFirstAnswer(notesQuery)}
                metresOn={metresOn}
              />
            </>
          }
          end={
            openNote ? (
              <NoteCanvas
                // Fresh editor + fresh autosave baseline per note. NOT keyed on
                // anything that changes while the task dialog is open, so the
                // note underneath survives it untouched.
                key={openNote.id}
                onBack={showList}
                onDelete={() => deleteNote(openNote)}
                note={openNote}
                onSave={saveNote}
                taskStatusById={taskStatusById}
                onMakeTask={handleMakeTask}
                onOpenTask={handleOpenTask}
                onEditorReady={(editor) => { editorRef.current = editor; }}
                scrollRef={scrollRef}
                takeDraftRef={takeDraftRef}
                metresOn={metresOn}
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
        <span aria-hidden="true" className="journal-ribbon hidden sm:block" style={{ left: "calc(var(--spine) + 6px)" }} />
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
          return created;
        }}
        onDelete={(task) => {
          // The task goes; the words stay. The mark is left in place and
          // simply stops painting, because its task is no longer found.
          deleteTask(task.id);
          closeTaskForm();
        }}
      />
    </div>
  );
}
