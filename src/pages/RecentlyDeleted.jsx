// @ts-nocheck
/**
 * @file Recently deleted: what was deleted, drifting off into the mist. A
 * hill for each day something will be gone for good, the soonest farthest
 * away and palest; what was only just deleted is nearest and easiest to
 * reach.
 *
 * Each row says enough to tell it from the next without bringing it back: its
 * first words (or, while searched, the words that were found) and its days.
 *
 * Deleting one thing for good waits for its message to go (lib/held-delete.js).
 * Emptying asks first, and says it can't be undone.
 */
import { forwardRef, useState, useMemo, useEffect, useRef } from "react";
import { apiClient } from "@/api/apiClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { Trash2, RotateCcw, Check, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader, { PageSearch, headerIconButton } from "@/components/PageHeader";
import { placePath } from "@/lib/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion } from "framer-motion";
import { RowPresence } from "@/components/ui/row-presence";
import { format } from "date-fns/format";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useDeletedTasks } from "@/hooks/useDeletedTasks";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { forgetUndos } from "@/lib/undo-history";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { excludeExternalEvents, taskMatchesSearch } from "@/lib/task-filters";
import { restoring, truncateToastTitle } from "@/hooks/useDeleteWithUndo";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Found, SearchEverything, SearchWords, useSearchedWords } from "@/components/search/Found";
import { foundPiece, nothingMatches, oneSlipIn, pieceOf, searchLine } from "@/lib/search-tasks";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { sayMinutes, sayTime } from "@/lib/clock";
import { usePageSearch } from "@/hooks/usePageSearch";
import { finishLeftovers, flushHeld, holdDelete, useHeldDeletes } from "@/lib/held-delete";
import { count, keptFor, RETENTION_OPTIONS } from "@/lib/retention";
import { openTask } from "@/lib/task-window";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import { FlaggedTitle } from "@/components/tasks/Flag";
import HillSection from "@/components/sky/HillSection";
import { Ridge } from "@/components/sky/Scene";
import { useIsMobile } from "@/hooks/use-mobile";
import { mistHills } from "@/lib/mist";
import { compareDeletedNote, compareDeletedTask, sortTrash } from "@/lib/trash-sort";
import { activeSchedule, isFilled, scheduleSearchText } from "@/lib/schedule";
import { awaitingFirstAnswer, NO_COUNT_YET } from "@/lib/loading";
import { TaskRowsPlaceholder } from "@/components/ui/placeholders";

const DAY = 24 * 60 * 60 * 1000;

/** The first line with words on it, without any markup an import left. */
const firstLine = (text) => String(text || "").replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, "\n").replace(/<[^>]*>/g, "").split("\n").map((line) => line.trim()).find(Boolean) || "";

const nameOf = (record) => truncateToastTitle(record.title || "Untitled");

/** "3 tasks and 1 note", or "4 things" when both would be too long to say. */
const howMany = (tasks, notes) => [tasks && count(tasks, "task"), notes && count(notes, "note")].filter(Boolean).join(" and ");

export default function RecentlyDeleted() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { appPublicSettings } = useAuth();
  const { updateDeletedTask, permanentlyDelete, permanentlyDeleteMany, purgeExpired } = useDeletedTasks();
  const held = useHeldDeletes();
  const { createTask } = useOfflineMutation();

  const [search, setSearch] = usePageSearch();
  const [searchOpen, setSearchOpen] = useState(false);
  useShortcutEvent(SHORTCUT_EVENTS.search, () => setSearchOpen(true));
  const [asking, setAsking] = useState(null); // "empty" | "restore"
  const [shorter, setShorter] = useState(null); // a retention waiting for a yes
  const [sorts, setSorts] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("sorts_deleted") || '["deleted_desc"]').filter(Boolean);
      return parsed.length ? parsed : ["deleted_desc"];
    }
    catch { return ["deleted_desc"]; }
  });
  const [retentionDays, setRetentionDays] = useState(() => {
    const stored = localStorage.getItem("deletedTaskRetentionDays");
    if (stored) return stored;
    const serverDefault = appPublicSettings?.deleted_task_retention_days;
    if (serverDefault) {
      localStorage.setItem("deletedTaskRetentionDays", String(serverDefault));
      return String(serverDefault);
    }
    return "7";
  });

  const handleSortsChange = (s) => {
    setSorts(s);
    localStorage.setItem("sorts_deleted", JSON.stringify(s));
  };

  /** The records a shorter time would remove straight away. */
  const goneUnder = (records, days) => records.filter((r) => Date.parse(r.deleted_at) + days * DAY < Date.now());

  const keepFor = async (val) => {
    setRetentionDays(val);
    localStorage.setItem("deletedTaskRetentionDays", val);
    const days = parseInt(val, 10);
    const expiry = (deletedAt) => new Date(new Date(deletedAt).getTime() + days * DAY).toISOString();
    const current = queryClient.getQueryData(["deletedTasks"]) || [];
    const currentNotes = queryClient.getQueryData(["deletedNotes"]) || [];
    const gone = goneUnder(current, days);
    const goneNotes = goneUnder(currentNotes, days);

    await Promise.all([
      ...current.filter((r) => !gone.includes(r)).map((record) => updateDeletedTask(record.id, { expires_at: expiry(record.deleted_at) })),
      ...currentNotes.filter((r) => !goneNotes.includes(r)).map((record) => deletedNoteMutation.update(record.id, { expires_at: expiry(record.deleted_at) })),
      permanentlyDeleteMany(gone.map((r) => r.id)),
      ...goneNotes.map((record) => deletedNoteMutation.remove(record.id)),
    ]);
  };

  const handleRetentionChange = (val) => {
    const days = parseInt(val, 10);
    const lost = goneUnder(tasksLeft, days).length + goneUnder(notesLeft, days).length;
    if (lost) setShorter({ value: val, lost });
    else keepFor(val);
  };

  const deletedTasksQuery = useQuery({
    queryKey: ["deletedTasks"],
    queryFn: () => apiClient.entities.DeletedTask.list("-deleted_at", 500),
    // Calendar-imported events shouldn't reappear in the user's trash.
    select: excludeExternalEvents,
  });
  const { data: rawDeletedTasks = [] } = deletedTasksQuery;

  const { data: priorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });

  const deletedNotesQuery = useQuery({
    queryKey: ["deletedNotes"],
    queryFn: () => apiClient.entities.DeletedNote.list("-deleted_at", 500),
  });
  const { data: rawDeletedNotes = [] } = deletedNotesQuery;
  // "Nothing here" is only said once both lists have really answered.
  const isLoading = awaitingFirstAnswer(deletedTasksQuery) || awaitingFirstAnswer(deletedNotesQuery);
  const noteMutation = useOfflineEntityMutation("Note");
  const deletedNoteMutation = useOfflineEntityMutation("DeletedNote");

  const priorityMap = useMemo(() => {
    const map = {};
    priorities.forEach(p => { map[p.id] = p; });
    return map;
  }, [priorities]);

  /** What is here, less what is waiting to be deleted for good. */
  const tasksLeft = useMemo(() => rawDeletedTasks.filter((r) => !held.has(`task:${r.id}`)), [rawDeletedTasks, held]);
  const notesLeft = useMemo(() => rawDeletedNotes.filter((r) => !held.has(`note:${r.id}`)), [rawDeletedNotes, held]);

  // Purge expired records on mount, and finish what a closed app left waiting.
  useEffect(() => {
    purgeExpired();
    finishLeftovers((key) => {
      const [kind, id] = [key.slice(0, 4), key.slice(5)];
      if (kind === "task") permanentlyDelete(id);
      else deletedNoteMutation.remove(id);
    });
    // Leaving the page carries out what is waiting, and takes its Undo down
    // with it: pressing it then could only undo something else.
    return () => {
      if (flushHeld()) showDeleteToast({ label: "Deleted for good" });
    };
  }, []);

  /** Priority rank for a trash record (lower = higher priority; unset last).
   * Records snapshot priority_id, so the live priority list supplies order. */
  const priorityRank = (record) => priorityMap[record.priority_id]?.order ?? 99;

  /** What the search leaves; when nothing has the words, what is one slip from them. */
  const { displayedTasks, displayedNotes, close } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const noteWords = (n) => [n.title, n.content_text, scheduleSearchText(activeSchedule(n)), ...(n.tags || [])];
    let tasks = tasksLeft.filter(t => taskMatchesSearch(t, q) || (t.subtasks || []).some((part) => taskMatchesSearch(part, q)));
    let notes = notesLeft.filter(n => !q || noteWords(n).some((text) => (text || "").toLowerCase().includes(q)));
    const near = !!q && !tasks.length && !notes.length;
    if (near) {
      tasks = tasksLeft.filter((t) => oneSlipIn(q, [t.title, t.description, ...(t.tags || []), ...(t.subtasks || []).map((part) => part.title)]));
      notes = notesLeft.filter((n) => oneSlipIn(q, noteWords(n)));
    }
    return {
      displayedTasks: sortTrash(tasks, sorts, compareDeletedTask, priorityRank),
      displayedNotes: sortTrash(notes, sorts, compareDeletedNote, priorityRank),
      close: near,
    };
  }, [tasksLeft, notesLeft, search, sorts, priorityMap]);

  const isPhone = useIsMobile();
  const hills = useMemo(
    () => mistHills(displayedTasks, displayedNotes, Date.now(), parseInt(retentionDays, 10)),
    [displayedTasks, displayedNotes, retentionDays]
  );

  /** Bring one back. Returns what it became. */
  const restoreNote = async (record) => {
    const created = await noteMutation.create({
      title: record.title, content_json: record.content_json, content_text: record.content_text,
      schedule_json: record.schedule_json || "", pinned: !!record.pinned, tags: record.tags || [], priority_id: record.priority_id || "",
    });
    await deletedNoteMutation.remove(record.id);
    return created;
  };

  const restoreTask = async (record) => {
    // Re-create the task
    // Restore the whole task. This list used to leave out the rich-text
    // description, the end time and the reminder, so a restored task came
    // back as plain text with no duration.
    const taskData = {
      title: record.title,
      description: record.description,
      description_json: record.description_json || "",
      priority_id: record.priority_id,
      status: record.was_completed ? "done" : "todo",
      task_type: record.task_type,
      recurrence: record.recurrence,
      recurrence_days: record.recurrence_days,
      recurrence_end_date: record.recurrence_end_date,
      due_date: record.due_date,
      task_time: record.task_time,
      task_end_time: record.task_end_time || "",
      reminder: record.reminder || "",
      tags: record.tags,
      completed_at: record.completed_at,
      // Its files are waiting on the server; naming the task brings them back on this one.
      ...restoring(record.task_id),
    };
    const created = await createTask(taskData);
    // Restore subtasks
    if (record.subtasks?.length && created?.id) {
      for (const sub of record.subtasks) {
        await createTask({
          title: sub.title,
          status: sub.status,
          due_date: sub.due_date,
          task_time: sub.task_time,
          completed_at: sub.completed_at,
          task_type: "one_time",
          parent_id: created.id,
          ...restoring(sub.id),
        });
      }
    }
    // Remove from recently deleted
    await permanentlyDelete(record.id);
    return created;
  };

  /** An Undo from before would now make a second copy, so there is none left. */
  const settle = () => {
    flushHeld();
    forgetUndos();
  };

  const sayBack = (record, open) => showDeleteToast({
    label: `“${nameOf(record)}” is back`,
    ...(open && { action: { label: "Open", run: open } }),
  });

  const handleRestore = async (record) => {
    settle();
    const created = await restoreTask(record);
    sayBack(record, created?.id && (() => openTask(created.id)));
  };

  const handleRestoreNote = async (record) => {
    settle();
    const created = await restoreNote(record);
    sayBack(record, created?.id && (() => navigate(`${placePath("/Notes")}?note=${encodeURIComponent(created.id)}`)));
  };

  // One at a time, and never twice: a second press must not make copies.
  const busy = useRef(false);
  const restoreAll = async () => {
    if (busy.current) return;
    busy.current = true;
    settle();
    const total = displayedTasks.length + displayedNotes.length;
    try {
      for (const record of displayedTasks) await restoreTask(record);
      for (const record of displayedNotes) await restoreNote(record);
      showDeleteToast({ label: `${count(total, "thing")} back` });
    } finally {
      busy.current = false;
    }
  };

  /** Hidden now, deleted when the message goes. */
  const deleteForGood = (key, record, commit) => {
    const { undo, gone } = holdDelete(key, commit);
    showDeleteToast({ label: `“${nameOf(record)}” deleted for good`, undone: `“${nameOf(record)}” is back`, onUndo: undo, onGone: gone });
  };
  const handlePermanentDelete = (record) => deleteForGood(`task:${record.id}`, record, () => permanentlyDelete(record.id));
  const handlePermanentDeleteNote = (record) => deleteForGood(`note:${record.id}`, record, () => deletedNoteMutation.remove(record.id));

  const handleEmptyRecentlyDeleted = async () => {
    settle();
    const total = tasksLeft.length + notesLeft.length;
    await permanentlyDeleteMany(tasksLeft.map((record) => record.id));
    for (const record of notesLeft) {
      await deletedNoteMutation.remove(record.id);
    }
    showDeleteToast({ label: `${count(total, "thing")} deleted for good` });
  };

  const shown = displayedTasks.length + displayedNotes.length;
  const all = tasksLeft.length + notesLeft.length;
  const words = search.trim();

  return (
    <div className="-mx-[var(--gutter)] flex flex-1 flex-col overflow-x-clip px-[var(--gutter)]">
      <PageHeader
        title="Recently deleted"
        sub={isLoading && shown === 0 ? NO_COUNT_YET : words ? searchLine({ words, found: shown, all, close, noun: "item" }) : count(shown, "item")}
        backLabel="Back"
        back={() => {
          if (window.history.length > 1) navigate(-1);
          else navigate("/Settings");
        }}
      >
        <PageSearch open={searchOpen} onOpenChange={setSearchOpen} value={search} onChange={setSearch} placeholder="Search deleted" />
        <MultiSortPanel sorts={sorts} onSortsChange={handleSortsChange} page="deleted" />
        {shown > 1 && (
          <Button type="button" variant="ghost" className={cn(headerIconButton, "w-auto min-w-9 gap-1.5 px-2")} aria-label="Restore all" title="Restore all" onClick={() => setAsking("restore")}>
            <RotateCcw className="h-4 w-4" />
            <span className="hidden text-sm font-medium sm:inline">Restore all</span>
          </Button>
        )}
        {all > 0 && (
          <Button aria-label="Empty recently deleted"
            variant="ghost"
            size="icon"
            // Quiet until it is reached for: red is for trouble, not for a button at rest.
            className="h-9 w-9 text-ink-500 hover:bg-red-50 hover:text-red-600 dark:text-ink-400 dark:hover:bg-night-danger dark:hover:text-red-300"
            title="Empty recently deleted"
            onClick={() => setAsking("empty")}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </PageHeader>

      <ConfirmDialog
        open={asking === "empty"}
        onOpenChange={(open) => { if (!open) setAsking(null); }}
        title="Permanently delete everything in Recently deleted?"
        confirm="Delete all"
        danger
        onConfirm={handleEmptyRecentlyDeleted}
      >
        {howMany(tasksLeft.length, notesLeft.length)} will be deleted for good. This can’t be undone.
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === "restore"}
        onOpenChange={(open) => { if (!open) setAsking(null); }}
        title={words ? "Restore what your search found?" : "Restore everything?"}
        confirm="Restore all"
        onConfirm={restoreAll}
      >
        {howMany(displayedTasks.length, displayedNotes.length)} will go back where {shown === 1 ? "it was" : "they were"}.
      </ConfirmDialog>
      <ConfirmDialog
        open={!!shorter}
        onOpenChange={(open) => { if (!open) setShorter(null); }}
        title={shorter ? `Keep things for ${keptFor(shorter.value)}?` : ""}
        confirm={shorter ? `Delete ${count(shorter.lost, "thing")} and keep ${keptFor(shorter.value)}` : ""}
        danger
        onConfirm={() => keepFor(shorter.value)}
      >
        {shorter && `${count(shorter.lost, "thing")} here ${shorter.lost === 1 ? "is" : "are"} older than that and will be deleted for good now.`}
      </ConfirmDialog>

      <div className="on-sky relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-[15px] text-ink-800 dark:text-ink-200 sm:text-[17px]">
        <span id="kept-for">Things drift into the mist and are gone after</span>
        <Select value={retentionDays} onValueChange={handleRetentionChange}>
          <SelectTrigger className="h-9 w-auto gap-1.5 px-3 text-[15px]" aria-label="Keep deleted items for">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RETENTION_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="relative -mx-[var(--gutter)] mt-32 flex flex-1 flex-col sm:mt-36">
        <Ridge behind on={0} seed={11} height={isPhone ? 64 : 110} className="opacity-60" />
        {isLoading && hills.length === 0 ? (
          <HillSection title="Recently deleted" on={0} seed={24} last>
            <TaskRowsPlaceholder rows={4} />
          </HillSection>
        ) : hills.length === 0 ? (
          <HillSection title={search ? nothingMatches(search) : "Only mist"} on={1} seed={24} trees={14} doing="mist" last>
            <p className="max-w-md text-[17px] text-ink-700 dark:text-ink-200">
              {search ? "Try another word, or clear the search." : "Nothing in Recently deleted. What you delete waits here for a while, in case you want it back."}
            </p>
            <SearchEverything words={search} />
          </HillSection>
        ) : (
          <SearchWords words={search}>{hills.map((hill, i) => (
            <HillSection
              key={hill.key}
              title={hill.title}
              count={hill.tasks.length + hill.notes.length}
              on={hills.length === 1 ? 1 : Math.round((i * 2) / (hills.length - 1))}
              seed={[24, 9, 31, 14, 5, 41, 17, 29, 8, 22, 13, 6][i % 12]}
              trees={i === hills.length - 1 ? 14 : 0}
              doing={i === 0 ? "mist" : undefined}
              last={i === hills.length - 1}
              data-testid={`mist-${hill.key}`}
            >
              <RowPresence mode="popLayout">
                {hill.tasks.map(record => (
                  <DeletedTaskCard
                    key={record.id}
                    record={record}
                    priorityMap={priorityMap}
                    onRestore={() => handleRestore(record)}
                    onDelete={() => handlePermanentDelete(record)}
                  />
                ))}
                {hill.notes.map(record => (
                  <DeletedNoteCard
                    key={record.id}
                    record={record}
                    onRestore={() => handleRestoreNote(record)}
                    onDelete={() => handlePermanentDeleteNote(record)}
                  />
                ))}
              </RowPresence>
            </HillSection>
          ))}</SearchWords>
        )}
      </div>
    </div>
  );
}

const said = "text-[13px] text-ink-600 dark:text-ink-300";

// Both row components forward a ref: they render inside
// <AnimatePresence mode="popLayout">, which measures an exiting child
// through a ref to hold its box while it animates out — see TaskCard.
/** What every row here is: what it was on the left, bringing it back or letting it go on the right. */
const DeletedRow = forwardRef(function DeletedRow({ mark, title, details, onRestore, onDelete, testid }, ref) {
  return (
    <motion.div
      layout
      ref={ref}
      // No mount animation — rows render in place. `exit` still plays.
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.1 }}
      className="flex items-start gap-3 py-2"
    >
      <span className="mt-0.5 shrink-0">{mark}</span>
      <div className="min-w-0 flex-1">
        {title}
        {details}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onRestore}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-current px-3.5 text-sm font-medium text-ink-900 outline-none transition-colors hover:bg-ink-900 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-500 dark:text-ink-50 dark:hover:bg-ink-50 dark:hover:text-ink-900"
          title="Restore"
          data-testid={testid}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restore
        </button>
        <button
          type="button"
          aria-label="Delete permanently"
          onClick={onDelete}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-700 outline-none transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-sun-500 dark:text-ink-200 dark:hover:bg-night-danger dark:hover:text-red-300"
          title="Delete permanently"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
});

const titleLook = "text-[17px] font-medium leading-6 text-ink-900 dark:text-ink-50 [overflow-wrap:anywhere] line-clamp-2";
/** A day, with its year only when that isn't this one. */
const dayOf = (date) => format(date, date.getFullYear() === new Date().getFullYear() ? "MMM d" : "MMM d, yyyy");
const deletedOn = (record) => (record.deleted_at ? `deleted ${dayOf(new Date(record.deleted_at))}` : "deleted");
/** Facts in a row, with a comma between: "Was done, deleted Dec 13, 2026, due Dec 16". */
const sentence = (facts) => {
  const line = facts.filter(Boolean).join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
};

/** A schedule's first lines, with the hours written as the person reads them. */
const scheduleWords = (schedule) => schedule.slots.filter(isFilled).slice(0, 3).map((slot) => `${sayMinutes(slot.start)} ${slot.text.trim()}`).join(" · ") || "Empty schedule";

const DeletedNoteCard = forwardRef(function DeletedNoteCard({ record, onRestore, onDelete }, ref) {
  const words = useSearchedWords();
  const schedule = activeSchedule(record);
  const found = words && !(record.title || "").toLowerCase().includes(words.toLowerCase())
    ? pieceOf(record.content_text, words) || pieceOf(scheduleSearchText(schedule), words)
    : "";
  const preview = found || (schedule ? scheduleWords(schedule) : firstLine(record.content_text));
  return (
    <DeletedRow
      ref={ref}
      mark={<NotebookPen className="h-5 w-5 text-ink-600 dark:text-ink-300" aria-hidden="true" />}
      title={<p className={titleLook}><Found text={record.title || "Untitled"} /></p>}
      details={
        <>
          {preview && <p className={cn(said, "truncate")}><Found text={preview} /></p>}
          <p className={said}>{sentence(["a note", deletedOn(record), ...(record.tags || []).slice(0, 2)])}</p>
        </>
      }
      onRestore={onRestore}
      onDelete={onDelete}
      testid={`restore-note-${record.id}`}
    />
  );
});

const DeletedTaskCard = forwardRef(function DeletedTaskCard({ record, priorityMap, onRestore, onDelete }, ref) {
  const priority = priorityMap[record.priority_id];
  const isDone = record.was_completed;
  const steps = record.subtasks?.length || 0;
  const words = useSearchedWords();
  // With no details, its parts are what tells it from another of the same name.
  const preview = foundPiece(record, record.subtasks || [], words)
    || firstLine(record.description)
    || (record.subtasks || []).map((part) => part.title).filter(Boolean).slice(0, 4).join(", ");
  const time = record.task_time ? ` at ${sayTime(record.task_time)}` : "";
  return (
    <DeletedRow
      ref={ref}
      mark={
        <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border-2", isDone ? "border-sun-400 bg-sun-400 text-ink-900" : "border-ink-500 dark:border-ink-300")}>
          {isDone && <Check className="h-3 w-3" strokeWidth={3} />}
        </span>
      }
      title={
        <p className={titleLook}>
          <FlaggedTitle
            title={record.title || ""}
            priority={(priority || record.priority_color) && { name: priority?.name, color: priority?.color || record.priority_color || "slate" }}
          />
        </p>
      }
      details={
        <>
        {preview && <p className={cn(said, "truncate")}><Found text={preview} /></p>}
        <p className={said}>
          {sentence([
            isDone && "was done",
            deletedOn(record),
            record.due_date && `due ${dayOf(new Date(record.due_date + "T00:00:00"))}${time}`,
            steps > 0 && `${steps} subtask${steps === 1 ? "" : "s"}`,
            ...(record.tags || []).slice(0, 2),
          ])}
        </p>
        </>
      }
      onRestore={onRestore}
      onDelete={onDelete}
    />
  );
});
