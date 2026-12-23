// @ts-nocheck
/**
 * @file Notes — pure note-taking. Two panes: a recency-ordered list on
 * the left, the note itself on the right. A note is a document; nothing
 * you type here becomes a task on its own.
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
import EmptyScene from "@/components/sky/EmptyScene";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import PageHeader, { PageSearch } from "@/components/PageHeader";
import { apiClient } from "@/api/apiClient";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useWide } from "@/hooks/useWide";
import { cn } from "@/lib/utils";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import TwoPane from "@/components/ui/two-pane";
import TaskForm from "@/components/tasks/TaskForm";
import NoteSidebar from "@/components/notes/NoteSidebar";
import NoteCanvas from "@/components/notes/NoteCanvas";
import { activeSchedule, scheduleSearchText } from "@/lib/schedule";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";

// The list's divider has no sticky points. A constant, so the split hook
// isn't rebuilt on every render.
const NO_DETENTS = [];

/** The list starts as wide as the picture beside every other page. */
const startWidth = () => (typeof window === "undefined" ? 320 : Math.round(window.innerWidth * (window.innerWidth < 1280 ? 0.3 : 0.32)));

/** The paper begins where the list ends, up through the navigation (`--picture`). */
const movePaper = (px) => document.documentElement.style.setProperty("--picture", `${px}px`);

export default function Notes() {
  // Every other page keeps the picture its own width.
  useEffect(() => () => { document.documentElement.style.removeProperty("--picture"); }, []);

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
  const newNote = async () => {
    const created = await noteMutation.create({ title: "", content_json: "", content_text: "", schedule_json: "" });
    if (created?.id) setOpenNoteId(created.id);
    setMobilePane("editor");
  };

  const selectNote = (id) => { setOpenNoteId(id); setMobilePane("editor"); };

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

  useShortcutEvent(SHORTCUT_EVENTS.newTask, newNote);
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setShowSearch(true));

  // Tapping the Notes nav icon while a note is open returns to the list,
  // mirroring how the Settings icon returns to the settings menu.
  useEffect(() => {
    const handler = () => setMobilePane("list");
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

  const wide = useWide();
  const header = (
    // Nothing scrolls under it here, so the sky and the sun show through.
    <PageHeader className="!bg-transparent" title="Notes" sub={awaitingFirstAnswer(notesQuery) ? NO_COUNT_YET : <>{notes.length} note{notes.length !== 1 ? "s" : ""}</>}>
      <PageSearch open={showSearch} onOpenChange={setShowSearch} value={search} onChange={setSearch} label="Search notes" />
    </PageHeader>
  );

  return (
    <div className="-mx-[var(--gutter)] flex h-[calc(100dvh-73px)] min-h-[22rem] flex-col sm:h-[calc(100dvh-var(--header-height))]">
      {/* Above both columns on a tablet, and on a phone above the list (an
          open note has the screen to itself, with its own way back). On a
          wide screen it heads the list's own column. */}
      {!wide && <div className={cn("px-[var(--gutter)]", mobilePane === "editor" && "max-sm:hidden")}>{header}</div>}

      {/* List | note: the app's one two-column block (ui/two-pane.jsx),
          the same as the calendar's day view. The list is on the picture
          and the note is the paper beside it, so the divider moves the
          paper's edge. On a phone the two can't sit side by side, so one
          shows at a time, the way Notes behaves on a phone anywhere. The
          list never takes more than half the page and drags freely;
          double-click parks it at a third. */}
      <TwoPane
        className="flex-1"
        storageKey="notes_list_width"
        sized="start"
        narrow={mobilePane === "editor" ? "end" : "start"}
        minSize={256}
        defaultSize={startWidth()}
        maxFraction={0.5}
        snapFractions={NO_DETENTS}
        resetFraction={0.32}
        dividerTitle="Drag to resize. Double-click for a third and two thirds."
        onSize={movePaper}
        startClassName="on-sky"
        endClassName="bg-surface-page sm:rounded-tl-[1.75rem] lg:rounded-none"
        start={
          <>
          {wide && <div className="shrink-0 px-[var(--gutter)]">{header}</div>}
          <NoteSidebar
            notes={sortedNotes}
            activeId={openNoteId}
            onSelect={selectNote}
            onDelete={deleteNote}
            search={search}
            isLoading={awaitingFirstAnswer(notesQuery)}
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
              onBack={() => setMobilePane("list")}
              onDelete={() => deleteNote(openNote)}
              note={openNote}
              onSave={saveNote}
              taskStatusById={taskStatusById}
              onMakeTask={handleMakeTask}
              onOpenTask={handleOpenTask}
              onEditorReady={(editor) => { editorRef.current = editor; }}
              scrollRef={scrollRef}
              takeDraftRef={takeDraftRef}
            />
          ) : (
            <section className="flex flex-1 flex-col p-4 sm:p-6">
              <EmptyScene kind="clouds" className="h-auto min-h-[20rem] flex-1" title={search ? "Nothing matches" : "A quiet page"}>
                {search ? "Try another word, or clear the search." : "Write anything. A note is a cloud until you give it a day."}
              </EmptyScene>
            </section>
          )
        }
      />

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
