// @ts-nocheck
/**
 * @file TaskForm dialog — owns form state, submit/delete handlers,
 * persistNewTags side-effect. Composes the sub-fields:
 *   TitleAndDescription, TimeFields, RepeatFields, ReminderField,
 *   PriorityField, TagsField, SubtasksField, AttachmentsField.
 *
 * The layout comes from ./parts.jsx: a big title, the description, then
 * one row per property in the order people fill them in — when, how
 * often, remind me, how important, then the extras. A new task on a phone
 * starts short: title, days, tags and priority, with the rest under "More".
 *
 * A new task reads its day and time from the title as it is typed
 * (./useTitleReading.js); an existing one only offers them.
 *
 * Nothing typed is lost by a wrong press. A new task closed before it was
 * saved can be brought back; an existing one saves as it is edited, and
 * Cancel puts back what it was when the form opened.
 *
 * Form state (the ~14-key `form` object) stays in this file. Each
 * sub-field receives `form` + `setForm` plus whatever extras it needs.
 * No reducer or context — preserving the original runtime shape per
 * Phase 4 plan §4.1.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "@/api/apiClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { isOnline } from "@/lib/offlineCache";
import { SavedTagOffline } from "@/lib/offlineEntityRegistry";
import { isRecoverableConnectionError } from "@/lib/network";
import { Button } from "@/components/ui/button";
import { Check, ChevronDown, Copy, Lock, Trash2 } from "lucide-react";
import { format } from "date-fns/format";
import { addDays } from "date-fns/addDays";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { sayTime } from "@/lib/clock";
import { cn } from "@/lib/utils";
import { endFor } from "@/lib/task-length";
import { parseWhen } from "@/lib/title-when";
import { keepDraft, readDraft, selectTitleOnOpen, takeSelectTitle } from "@/lib/task-draft";
import { addedElsewhere, dueWords, openTaskNamed, shortDay } from "@/lib/task-form-words";
import { titleSimilarity } from "@/lib/similar-tasks";
import { openNewTask, openTask } from "@/lib/task-window";
import { settingsPath } from "@/lib/settings-sections";
import { holdTab } from "@/lib/upload-guard";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import FinishedOn from "./FinishedOn.jsx";
import TitleNotes from "./TitleNotes.jsx";
import TagPicks from "./TagPicks.jsx";
import Understood from "./Understood.jsx";
import { freshReading, useTitleReading } from "./useTitleReading.js";

import TitleAndDescription, { Description } from "./TitleAndDescription.jsx";
import PriorityField from "./PriorityField.jsx";
import RepeatFields from "./RepeatFields.jsx";
import { Field, FormDialog } from "./parts.jsx";
import TimeFields from "./TimeFields.jsx";
import TagsField from "./TagsField.jsx";
import WhenHills, { WhenBand } from "./WhenHills.jsx";
import SubtasksField from "./SubtasksField.jsx";
import AttachmentsField, { attachToNewTask } from "../AttachmentsField.jsx";
import { followUp } from "@/lib/follow-up";
import { lightRow } from "@/lib/light-row";
import { showDeleteToast } from "../DeleteToast.jsx";
import { useWide } from "@/hooks/useWide";
import { useAutosave } from "@/hooks/useAutosave";
import { isReadOnlyTask } from "@/lib/task-filters";
import ClimbIt from "../ClimbIt.jsx";
import ReminderField from "./ReminderField.jsx";

/** "Dec 15", with the year when it isn't this one. */
const shortStamp = (date) => format(date, date.getFullYear() === new Date().getFullYear() ? "MMM d" : "MMM d, yyyy");

/** The grey words of an empty title: an example until this many tasks have been made. */
const EXAMPLE_UNTIL = 5;
const EXAMPLE = "Call the dentist friday 3pm";

/** How many tags are offered from earlier tasks like this one, and stand ready on a phone. */
const LIKE_TAGS = 4;
const PICKS = 6;

/** The tags of the earlier tasks worded most like this one, the likeliest first. */
function tagsOfLike(title, tasks, except) {
  if (!title.trim()) return [];
  const like = tasks
    .filter((t) => t.id !== except && t.tags?.length)
    .map((t) => ({ tags: t.tags, score: titleSimilarity(title, t.title || ""), stamp: t.updated_date || t.created_date || "" }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score || b.stamp.localeCompare(a.stamp));
  return [...new Set(like.flatMap((t) => t.tags))].slice(0, LIKE_TAGS);
}

const defaultTask = {
  title: "",
  description: "",
  description_json: "",
  priority_id: "",
  status: "todo",
  task_type: "one_time",
  recurrence: "none",
  recurrence_days: [],
  recurrence_end_date: "",
  due_date: "",
  task_time: "",
  task_end_time: "",
  tags: [],
  subtask_titles: [],
  reminder: "",
};

/** A stored task, or a new one's seed, with every field the form expects. */
const formFrom = (task) => ({
  ...defaultTask,
  ...task,
  tags: task.tags || [],
  recurrence_days: task.recurrence_days || [],
  recurrence_end_date: task.recurrence_end_date || "",
  due_date: task.due_date || "",
  task_time: task.task_time || "",
  task_end_time: task.task_end_time || "",
  subtask_titles: [],
});

/** The keys of `next` whose values differ from `before`, with those values. */
const changedFrom = (before, next) =>
  Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));

/** Whether a new task's "More" was left open on this device. */
const MORE_KEY = "taskFormMore";
const leftOpen = () => {
  try { return window.localStorage.getItem(MORE_KEY) === "1"; } catch { return false; }
};

/** Something already filled in that "More" would put out of sight. */
const holdsMore = (form, files) =>
  !!(form.description?.trim() || form.task_time || form.task_type === "recurring" || form.reminder
    || form.subtask_titles?.length || form.subtask_text || files.length);

/** What decides when a task comes round. */
const ruleOf = (task) => JSON.stringify(task.task_type === "recurring"
  ? [task.recurrence, task.recurrence === "custom_days" ? task.recurrence_days || [] : [], task.recurrence_end_date || ""]
  : []);

/** The middle priority by order, which a new task starts with. */
const usualPriority = (priorities) => (priorities[Math.floor(priorities.length / 2)] || priorities[0])?.id || "";

/** What a copy leaves behind: who it was, and where it came from. */
const NOT_COPIED = ["id", "created_date", "updated_date", "created_by", "created_by_id", "attachment_count", "order", "is_sample",
  "source_provider", "source_kind", "source_calendar_id", "source_calendar_name", "source_color_hex", "source_writable", "source_recurrence_rule"];

export default function TaskForm({ open, onOpenChange, task, onSubmit, onDelete, parentId, existingSubtasks = [], onToggleSubtask, onDeleteSubtask, onEditSubtask, defaultDueDate, defaultTaskTime, initialDraft, calendarNames }) {
  const [form, setForm] = useState(defaultTask);
  const wide = useWide();
  const navigate = useNavigate();
  const [showEndDate, setShowEndDate] = useState(false);
  // Frozen at open, so nothing in the form flips while it fades out (the
  // parent nulls `task` as it closes). Null for a new task.
  const [opened, setOpened] = useState(/** @type {any} */ (null));
  const isEditMode = !!opened;
  // Which record the form is filled in for; null while it is closed.
  const [session, setSession] = useState(/** @type {string | null} */ (null));
  // Pending file attachments — only relevant when creating a NEW task
  // (we don't have a task id yet, so the upload has to wait for the
  // create to land). For edits, AttachmentsField uploads immediately.
  const [pendingFiles, setPendingFiles] = useState([]);
  const [askedEarly, setAskedEarly] = useState(false);  // Create pressed too soon
  const [cancelled, setCancelled] = useState(false);
  const [titleFocused, setTitleFocused] = useState(false);
  const [pasted, setPasted] = useState(/** @type {null | { lines: string[], title: string }} */ (null));
  const [round, setRound] = useState(0);                // fresh forms from "Add another"
  const [lastAdded, setLastAdded] = useState("");
  // A new task on a phone, decided as it opens: turning the phone mid-way
  // mustn't rearrange what is being filled in.
  const [compact, setCompact] = useState(false);
  const [more, setMore] = useState(false);
  // An opened task offers only "Close" until something in it is changed.
  const [changed, setChanged] = useState(false);
  const [example, setExample] = useState(false);
  const endTouchedRef = useRef(false);
  const fieldsRef = useRef(null);
  // Tracks the persisted task id so autosave creates once, then updates.
  const savedIdRef = useRef(null);
  // What the record holds now, as far as this form has written it.
  const writtenRef = useRef({});
  const queryClient = useQueryClient();
  const { createTask, updateTask, deleteTask, completeRecurringTask } = useOfflineMutation();

  // Priorities — sorted by order so dropdown always reflects latest order from Settings
  const { data: rawPriorities = [] } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });
  const priorities = [...rawPriorities].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  const { data: savedTags = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });

  const reading = useTitleReading({ form, setForm, live: !opened, priorities });
  // The form as it reads, and as it will be saved: a new task's day and time
  // may still be words in its title.
  const shown = reading.effective;
  /** What the form was opened on, which the words don't take over. */
  const seeded = () => ({
    due_date: defaultDueDate ?? initialDraft?.due_date,
    task_time: defaultTaskTime || initialDraft?.task_time,
  });

  // Auto-save new tags to SavedTag (both online and offline)
  const persistNewTags = (tags) => {
    const existingNames = new Set((queryClient.getQueryData(["savedTags"]) || []).map(t => t.name.toLowerCase()));
    const newTags = tags.filter(t => !existingNames.has(t.toLowerCase()));
    if (!newTags.length) return;
    const now = new Date().toISOString();
    const optimistic = newTags.map(name => ({ id: `offline_tag_${Date.now()}_${name}`, name, created_date: now }));
    queryClient.setQueryData(["savedTags"], (old = []) => [...old, ...optimistic]);
    if (isOnline()) {
      newTags.forEach((name) => {
        apiClient.entities.SavedTag.create({ name }).catch((error) => {
          if (isRecoverableConnectionError(error)) {
            SavedTagOffline.queueMutation({ type: "create", name });
          }
        });
      });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["savedTags"] }), 600);
    } else {
      newTags.forEach(name => SavedTagOffline.queueMutation({ type: "create", name }));
    }
  };

  // ── Opening ───────────────────────────────────────────────────────
  // Filled in while rendering, once per opening: an effect would paint the
  // last task's words first, and autosave could mistake them for an edit.
  const draft = readDraft(initialDraft?.draftKey);
  const newForm = () => {
    const due_date = defaultDueDate ?? format(new Date(), "yyyy-MM-dd");
    const task_time = defaultTaskTime || "";
    const { draftKey: _draftKey, ...seed } = initialDraft || {};
    // initialDraft: caller-provided seed values for a NEW task (e.g. the
    // Notes "Make task" bridge prefilling the title from a selection).
    return draft?.form || {
      ...defaultTask, priority_id: usualPriority(priorities), parent_id: parentId || "", due_date,
      task_time, task_end_time: task_time ? endFor(task_time) : "", ...seed,
    };
  };

  // Normalize the form into the persisted payload (recurrence cleanup;
  // subtask titles ride separately — they commit on close, not per key).
  const buildData = (f, existing) => {
    const data = { ...f };
    if (parentId && !existing) data.parent_id = parentId;
    if (data.task_type !== "recurring") { data.recurrence = "none"; data.recurrence_days = []; data.recurrence_end_date = ""; }
    if (data.recurrence !== "custom_days") data.recurrence_days = [];
    // Words still in the subtask box are a subtask too.
    const subtaskTitles = [...(data.subtask_titles || []), (data.subtask_text || "").trim()].filter((t) => t.trim());
    delete data.subtask_titles;
    delete data.subtask_text;
    return { data, subtaskTitles };
  };

  const payload = useMemo(() => buildData(form, opened).data, [form, opened, parentId]);

  // Only what changed is written, so a change made elsewhere meanwhile
  // (a tick on the row) isn't undone by the next keystroke here.
  const onSaveTask = useCallback(async (data) => {
    const changes = changedFrom(writtenRef.current, data);
    writtenRef.current = data;
    if (!Object.keys(changes).length) return;
    await onSubmit(changes, [], savedIdRef.current);
    if (changes.tags?.length) persistNewTags(changes.tags);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSubmit]);

  // Source-aware mode flags. A "source" task came from a calendar provider
  // (Google/Apple). Non-task source items render the calendar name instead of
  // priority. Non-writable sources (Holidays, Birthdays) are view-only.
  const sourceProvider = form.source_provider || task?.source_provider || null;
  const isExternal = !!sourceProvider;
  const isExternalEvent = isExternal && form.source_kind === "event";
  // One rule for read-only, shared with calendar dragging (task-filters).
  const isReadOnly = isReadOnlyTask({ source_provider: sourceProvider, source_writable: form.source_writable });
  const sourceCalendarName = form.source_calendar_name || "Calendar";
  const sourceColorHex = form.source_color_hex || null;

  // What a task still needs before it can be saved: a name, and, if it
  // repeats or lives in a connected calendar, a date.
  const missing = !shown.title.trim()
    ? "Give it a name first."
    : !shown.due_date && shown.task_type === "recurring"
      ? "A repeating task needs a date."
      : !shown.due_date && isExternal
        ? "A calendar item needs a date."
        : shown.task_type === "recurring" && shown.recurrence === "custom_days" && !shown.recurrence_days?.length
          ? "Pick at least one day."
          : "";
  const canSubmit = !isReadOnly && !missing;

  // Autosave is for EDITS only. While creating, nothing is persisted until
  // the Create button runs submit — that's what makes Cancel able to
  // promise 'no task was created' rather than 'a task was created and removed'.
  const { flush, reset, revert, saved } = useAutosave({ payload, valid: canSubmit && isEditMode && !cancelled, onSave: onSaveTask });

  const openKey = open ? task?.id || `new:${initialDraft?.draftKey || ""}` : null;
  if (openKey !== session) {
    setSession(openKey);
    if (openKey) {
      const first = task ? formFrom(task) : newForm();
      const baseline = buildData(first, task).data;
      setForm(first);
      setOpened(task || null);
      setShowEndDate(!!first.recurrence_end_date);
      const files = task ? [] : draft?.files || [];
      setPendingFiles(files);
      const short = !task && !!window.matchMedia?.("(max-width: 767px)").matches;
      setCompact(short);
      setMore(short && (leftOpen() || holdsMore(first, files)));
      setAskedEarly(false);
      setCancelled(false);
      setPasted(null);
      setLastAdded("");
      setChanged(false);
      reading.reset(draft?.read || freshReading(seeded()));
      // Decided once per opening, so the grey words don't change under the caret.
      const known = queryClient.getQueryData(["tasks"]);
      setExample(!task && !parentId && !!known && known.filter((t) => !t.parent_id && !t.is_sample && !t.source_provider).length < EXAMPLE_UNTIL);
      savedIdRef.current = task?.id || null;
      writtenRef.current = baseline;
      endTouchedRef.current = false;
      reset(baseline);
    }
  }

  // Priorities may arrive after a new form has opened.
  useEffect(() => {
    if (!open || isEditMode || form.priority_id || !priorities.length) return;
    setForm((f) => ({ ...f, priority_id: usualPriority(priorities) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEditMode, form.priority_id, priorities.length]);

  // A copy just made opens with its title ready to be changed.
  useEffect(() => {
    if (!session) return undefined;
    const timer = setTimeout(() => {
      const title = fieldsRef.current?.querySelector("[data-title-input]");
      if (title && takeSelectTitle(session)) { title.focus(); title.select(); }
    }, 60);
    return () => clearTimeout(timer);
  }, [session]);
  const focusTitle = () => fieldsRef.current?.querySelector("[data-title-input]")?.focus();

  // ── Creating ──────────────────────────────────────────────────────
  /** Upload the files picked for a task that has just been made. */
  const attach = async (taskId, files) => {
    // The form has closed, so anything that goes wrong has to be said
    // somewhere else: a file that didn't upload is either queued to
    // retry by itself or named in a message — never silently dropped.
    const { message } = await attachToNewTask(taskId, files);
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["taskAttachments", taskId] });
    queryClient.invalidateQueries({ queryKey: ["offlineAttachments", taskId] });
    if (message) showDeleteToast({ label: message, hideUndo: true, duration: 8000 });
  };

  const create = async ({ data, subtaskTitles }, files, announce) => {
    // Held from the press, not from the first byte: closing the tab between
    // the two would lose the files just the same.
    const release = files.length ? holdTab() : null;
    try {
      const res = await onSubmit(data, subtaskTitles, null);
      if (data.tags?.length) persistNewTags(data.tags);
      const label = announce ? addedElsewhere(data, { pathname: window.location.pathname, chosenDay: defaultDueDate }) : "";
      if (label && res?.id) {
        showDeleteToast({ label, hideUndo: true, duration: 7000, action: { label: "Open", run: () => openTask(res.id) } });
      }
      if (res?.id && files.length) await attach(res.id, files);
      return res;
    } finally {
      release?.();
    }
  };

  const submit = async () => {
    if (isReadOnly) return;
    if (!canSubmit) {
      setAskedEarly(true);
      focusTitle();
      return;
    }
    const built = buildData(shown, opened);
    const files = pendingFiles;

    // Close FIRST. Everything below is a write that doesn't need the
    // dialog open, and awaiting it here is exactly what kept the form
    // sitting there after Save changes while the pending chips cleared
    // and each created subtask appeared behind it, one at a time.
    onOpenChange(false);

    if (!isEditMode) {
      await create(built, files, true);
      return;
    }
    await flush();
    if (built.subtaskTitles.length) await onSubmit({}, built.subtaskTitles, savedIdRef.current);
  };

  /** Create this one and leave a fresh form for the next, same day and tags. */
  const addAnother = () => {
    if (!canSubmit) {
      setAskedEarly(true);
      focusTitle();
      return;
    }
    const built = buildData(shown, opened);
    const files = pendingFiles;
    setForm({ ...defaultTask, priority_id: usualPriority(priorities), parent_id: parentId || "", due_date: shown.due_date, tags: shown.tags });
    reading.reset(freshReading(defaultDueDate === undefined ? {} : { due_date: defaultDueDate }));
    setPendingFiles([]);
    setPasted(null);
    setAskedEarly(false);
    setShowEndDate(false);
    setLastAdded(`Added “${built.data.title.trim()}”.`);
    setRound((n) => n + 1);
    endTouchedRef.current = false;
    create(built, files, false);
  };
  useEffect(() => { if (round) focusTitle(); }, [round]);

  /** One task for each pasted line, on the form's day, with its tags. */
  const makeLines = async () => {
    const { lines } = pasted;
    const { data } = buildData(shown, opened);
    onOpenChange(false);
    const made = [];
    for (const title of lines) {
      const res = await onSubmit({ ...data, title, description: "", description_json: "" }, [], null);
      if (res?.id) made.push(res.id);
    }
    if (data.tags?.length) persistNewTags(data.tags);
    showDeleteToast({
      label: `Added ${lines.length} tasks`,
      undone: `${lines.length} tasks taken away again`,
      onUndo: () => Promise.all(made.map((id) => deleteTask(id, { skipDeletedRecord: true }))),
    });
  };

  // ── Closing ───────────────────────────────────────────────────────
  /** Close a new task without saving it; its words can be brought back. */
  const discard = (duration) => {
    const hasWords = !!(form.title.trim() || form.description?.trim() || form.subtask_titles?.length || form.subtask_text?.trim() || pendingFiles.length);
    onOpenChange(false);
    if (!hasWords) return;
    const draftKey = keepDraft({ form, files: pendingFiles, read: reading.read });
    showDeleteToast({
      label: "Task not saved",
      hideUndo: true,
      duration,
      action: { label: "Bring it back", run: () => openNewTask({ draftKey }) },
    });
  };

  /** Escape, or a press outside: an edit is kept, a new task is set aside. */
  const dismiss = async () => {
    if (!isEditMode) { discard(); return; }
    const built = buildData(form, opened);
    onOpenChange(false);
    if (!canSubmit) return;
    await flush();
    if (built.subtaskTitles.length) await onSubmit({}, built.subtaskTitles, savedIdRef.current);
  };

  const cancel = () => {
    if (!isEditMode) { discard(); return; }
    const id = savedIdRef.current;
    const edited = changedFrom(buildData(formFrom(opened), opened).data, payload);
    setCancelled(true);
    onOpenChange(false);
    revert();
    if (canSubmit && Object.keys(edited).length) {
      showDeleteToast({ label: "Changes put back", undone: "Your changes are back", onUndo: () => updateTask(id, edited) });
    }
  };

  const goToSettings = (section) => {
    // Not waited for: the form's step in the history must be left behind by
    // this same press, or closing it would undo the trip.
    if (isEditMode) dismiss();
    // Long enough to set things up in Settings and come back to the words.
    else discard(60_000);
    navigate(settingsPath(section));
  };

  // ── What only an existing task has ────────────────────────────────
  const done = form.status === "done";

  // Once something is changed the footer stays "Cancel" and "Save changes",
  // even if it is changed back: the buttons don't swap under the pointer.
  if (isEditMode && !changed && openKey === session && openKey) {
    const typed = buildData(form, opened).subtaskTitles.length;
    if (typed || Object.keys(changedFrom(buildData(formFrom(opened), opened).data, payload)).length) setChanged(true);
  }

  /** Subtasks typed into an existing task and not saved yet. */
  const addParts = async () => {
    const { subtaskTitles } = buildData(form, opened);
    if (subtaskTitles.length) await onSubmit({}, subtaskTitles, savedIdRef.current);
  };

  const tick = async () => {
    // Unticking is one more edit: kept like the others, and Cancel takes it back.
    if (done) {
      setForm((f) => ({ ...f, status: "todo", completed_at: "" }));
      return;
    }
    const id = savedIdRef.current;
    const { data } = buildData(form, opened);
    const before = { status: opened.status === "done" ? "todo" : opened.status, completed_at: "" };
    onOpenChange(false);
    if (canSubmit) {
      await flush();
      await addParts();
    }
    const label = `Finished “${data.title.trim()}”`;
    if (data.task_type === "recurring") {
      await completeRecurringTask({ ...opened, ...data, id });
      showDeleteToast({ label, hideUndo: true });
    } else {
      await updateTask(id, { status: "done", completed_at: new Date().toISOString() });
      showDeleteToast({ label, undone: "It's open again", onUndo: () => { lightRow(id); return updateTask(id, before); } });
    }
  };

  /** A finished task's sequel: the same name, tags and details, in a week. */
  const again = async () => {
    const { data } = buildData(form, opened);
    onOpenChange(false);
    if (canSubmit) {
      await flush();
      await addParts();
    }
    await followUp(data, { createTask, deleteTask });
  };

  const copy = async () => {
    const { data } = buildData(form, opened);
    const twin = Object.fromEntries(Object.entries(data).filter(([key]) => !NOT_COPIED.includes(key)));
    // A finished task done again starts open, today.
    if (done) twin.due_date = format(new Date(), "yyyy-MM-dd");
    const parts = existingSubtasks;
    onOpenChange(false);
    if (canSubmit) {
      await flush();
      await addParts();
    }
    const made = await createTask({ ...twin, status: "todo", completed_at: "" });
    await Promise.all(parts.map((sub, order) => createTask({
      title: sub.title, description: sub.description || "", status: "todo", task_type: "one_time",
      due_date: sub.due_date || "", task_time: sub.task_time || "", parent_id: made.id, order,
    })));
    selectTitleOnOpen(made.id);
    openTask(made.id);
  };

  // ── What the form can say about the other tasks ───────────────────
  const allTasks = (open && queryClient.getQueryData(["tasks"])) || [];
  const counts = {};
  const tagLast = {};
  for (const t of allTasks) {
    const stamp = t.updated_date || t.created_date || "";
    for (const tag of t.tags || []) if (!(tagLast[tag] >= stamp)) tagLast[tag] = stamp;
    if (t.parent_id || t.status === "done" || t.source_kind === "event" || !t.due_date || t.id === opened?.id) continue;
    counts[t.due_date] = (counts[t.due_date] || 0) + 1;
  }
  // An existing task is never changed by its words unasked: they are offered.
  const when = isEditMode ? parseWhen(form.title, new Date()) : null;
  const twin = !isEditMode ? openTaskNamed(shown.title, allTasks) : null;
  const offer = !isEditMode ? reading.offer : !when ? "" : [
    when.repeat ? "Every weekday" : "",
    !when.repeat || when.date ? `${when.repeat ? "from " : ""}${shortDay(when.date || form.due_date || format(new Date(), "yyyy-MM-dd"))}` : "",
  ].filter(Boolean).join(", ") + (when.time ? ` at ${sayTime(when.time)}` : "");
  const takeOffer = () => {
    if (!isEditMode) return reading.takeOffer();
    if (!when) return false;
    endTouchedRef.current = false;
    setForm((f) => {
      let due_date = when.date || f.due_date || format(new Date(), "yyyy-MM-dd");
      // Every weekday doesn't start on a weekend.
      if (when.repeat) {
        const day = fromDateStr(due_date);
        if (day.getDay() === 0 || day.getDay() === 6) due_date = toDateStr(addDays(day, day.getDay() === 6 ? 2 : 1));
      }
      return {
        ...f,
        title: when.title,
        due_date,
        ...(when.time ? { task_time: when.time, task_end_time: endFor(when.time) } : {}),
        ...(when.repeat ? { task_type: "recurring", recurrence: when.repeat } : {}),
      };
    });
    return true;
  };
  const likeTags = open ? tagsOfLike(shown.title, allTasks, opened?.id) : [];
  // The tags a phone has ready: those of tasks like this one, then the latest used.
  const picks = [...new Set([...likeTags, ...savedTags.map((t) => t.name).sort((a, b) => (tagLast[b] || "").localeCompare(tagLast[a] || ""))])].slice(0, PICKS);
  const toggleTag = (name) =>
    setForm((f) => ({ ...f, tags: f.tags.includes(name) ? f.tags.filter((t) => t !== name) : [...f.tags, name] }));

  // A new task's day, time and repeat are written as chosen by hand.
  const setWhen = isEditMode ? setForm : reading.setByHand;
  const setDay = (due_date) =>
    setWhen((f) => (due_date ? { ...f, due_date } : { ...f, due_date: "", task_time: "", task_end_time: "" }));
  const hills = { value: shown.due_date, onChange: setDay, counts, noDate: !isExternal };

  const heading = isReadOnly
    ? "View event"
    : isExternalEvent
      ? "Edit event"
      : isEditMode
        ? "Edit task"
        : parentId
          ? "New subtask"
          : "New task";
  const created = opened?.created_date ? new Date(opened.created_date) : null;
  const added = created && !Number.isNaN(created.getTime()) ? created : null;
  const mayAct = isEditMode && !isReadOnly;
  // Each finished round of a series was left behind as a task of its own.
  const keepsPast = opened?.task_type === "recurring" && ruleOf(form) !== ruleOf(opened)
    && allTasks.some((t) => t.status === "done" && t.task_type !== "recurring" && t.title === opened.title);

  const notes = {
    missing: askedEarly ? missing : "",
    offer,
    onTake: takeOffer,
    lines: pasted && pasted.title === form.title.trim() ? pasted.lines.length : 0,
    onMakeLines: makeLines,
    twin: twin ? dueWords(twin.due_date) : "",
    // Closed first, so the words typed here can still be brought back.
    onOpenTwin: () => { discard(); setTimeout(() => openTask(twin.id)); },
    hint: !isEditMode && titleFocused && !form.title,
    said: form.title ? "" : lastAdded,
  };

  const toggleMore = () => {
    setMore(!more);
    try { window.localStorage.setItem(MORE_KEY, more ? "0" : "1"); } catch { /* it opens short next time */ }
  };
  /** Files picked, dropped or pasted are shown, not left behind "More". */
  const pickFiles = (next) => {
    setPendingFiles(next);
    if (compact) setMore(true);
  };

  // The property rows, by name, so a phone can put them in its own order.
  const rows = {
    date: (
      <TimeFields
        key={`time-${round}`}
        form={shown}
        setForm={setWhen}
        endTouchedRef={endTouchedRef}
        fromTitle={{ date: !!reading.taken.date, time: !!reading.taken.time }}
      />
    ),
    repeat: (
      <RepeatFields
        key="repeat"
        form={shown}
        setForm={setWhen}
        showEndDate={showEndDate}
        setShowEndDate={setShowEndDate}
        disabled={isExternalEvent}
        seriesNote={opened?.task_type === "recurring"}
        keepsPast={keepsPast}
      />
    ),
    // Subtasks never notify, so they don't get a reminder.
    reminder: !parentId && shown.due_date && <ReminderField key="reminder" form={shown} setForm={setForm} onTurnOn={() => goToSettings("notifications")} />,
    priority: (
      <PriorityField
        key="priority"
        form={form}
        setForm={setForm}
        priorities={priorities}
        isExternal={isExternal}
        sourceCalendarName={sourceCalendarName}
        sourceColorHex={sourceColorHex}
        sourceProvider={sourceProvider}
        onEdit={() => goToSettings("tasks")}
        chips={compact}
      />
    ),
    tags: (
      <Field key="tags" label="Tags">
        <TagsField key={round} form={form} setForm={setForm} savedTags={savedTags} lastUsed={tagLast} first={likeTags} />
        {compact && <TagPicks names={picks} chosen={form.tags} onToggle={toggleTag} />}
      </Field>
    ),
    subtasks: !parentId && (
      <Field key="subtasks" label="Subtasks">
        <SubtasksField
          key={round}
          inForm
          form={form}
          setForm={setForm}
          task={opened}
          existingSubtasks={existingSubtasks}
          onToggleSubtask={onToggleSubtask}
          onDeleteSubtask={onDeleteSubtask}
          onEditSubtask={onEditSubtask}
        />
      </Field>
    ),
    // For new tasks files queue locally and upload after the task is
    // created; for edits they upload immediately to the live task id.
    files: !parentId && (
      <Field key="files" label="Files">
        <AttachmentsField
          taskId={opened?.id || null}
          pendingFiles={pendingFiles}
          setPendingFiles={pickFiles}
          readOnly={isReadOnly}
        />
      </Field>
    ),
  };

  return (
    <FormDialog
      open={open}
      // Escape / X / outside-click: a new task is set aside (nothing was
      // written); an edit is committed, because autosave has been keeping it.
      onOpenChange={(o) => {
        if (o) { onOpenChange(true); return; }
        dismiss();
      }}
      title={heading}
      titleAside={saved ? <span role="status" className="text-ink-400 dark:text-ink-500">Saved</span> : null}
      titleEnd={mayAct && !isExternalEvent ? (
        <Button type="button" variant="ghost" size="icon" aria-label="Copy task" title="Make a copy" className="h-7 w-7 text-ink-500 dark:text-ink-400" onClick={copy}>
          <Copy className="h-4 w-4" />
        </Button>
      ) : null}
      testid="task-form-dialog"
      focusTitle={!task}
      side={!isReadOnly && wide ? <WhenHills {...hills} /> : null}
      // Mod+Enter finishes from anywhere in the form, including inside the
      // rich-text description; Shift+Enter in the title adds and carries on.
      onKeyDown={(e) => {
        if (e.key !== "Enter" || isReadOnly) return;
        if (e.metaKey || e.ctrlKey) {
          e.preventDefault();
          submit();
        } else if (e.shiftKey && !isEditMode && !e.defaultPrevented && e.target.hasAttribute?.("data-title-input")) {
          e.preventDefault();
          addAnother();
        }
      }}
      footerStart={
        opened && onDelete && !isReadOnly ? (
          <>
          <Button
            aria-label="Delete task"
            type="button"
            variant="ghost"
            size="icon"
            className="-ml-2 text-ink-400 hover:bg-red-50 hover:text-red-600 dark:text-ink-500 dark:hover:bg-night-danger dark:hover:text-red-300"
            data-testid="task-form-delete"
            // Nothing waiting may be written to a task on its way out.
            onClick={() => { reset(payload); onDelete(opened); onOpenChange(false); }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <ClimbIt task={opened} words onClick={submit} className="h-10 gap-1.5 rounded-full px-3 text-sm font-medium text-ink-800 hover:bg-selected dark:text-ink-100" />
          {done && !parentId && !isExternalEvent && (
            <Button type="button" variant="ghost" className="h-10 px-3 text-sm font-medium" onClick={again}>Follow up in a week</Button>
          )}
          </>
        ) : null
      }
      footerEnd={
        // Cancel means "as it was": creating, nothing has been written;
        // editing, what autosave wrote is put back.
        isReadOnly ? (
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        ) : isEditMode && !changed ? (
          // Nothing to keep or put back yet.
          <Button type="button" variant="outline" onClick={dismiss} data-testid="task-form-close">Close</Button>
        ) : (
          <>
            <Button type="button" variant="ghost" onClick={cancel} data-testid="task-form-cancel">
              Cancel
            </Button>
            {!isEditMode && (
              <Button type="button" variant="ghost" className="px-2 text-xs text-ink-500 dark:text-ink-400" title="Shift Enter" onClick={addAnother}>
                Add another
              </Button>
            )}
            <Button type="button" onClick={submit} data-testid="task-form-submit">
              {isEditMode ? "Save changes" : "Create task"}
            </Button>
          </>
        )
      }
    >
      {isReadOnly && (
        <div className="mb-2 flex items-start gap-2 rounded-lg bg-ink-100 px-3 py-2 text-xs text-ink-600 dark:bg-night-raised dark:text-ink-300">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400 dark:text-ink-500" />
          <p>
            This event comes from a read-only calendar
            {form.source_calendar_name ? <> (<span className="font-medium">{form.source_calendar_name}</span>)</> : null}
            {" "}so it can't be edited or deleted from Zephyrly.
          </p>
        </div>
      )}
      {/* One meeting on two calendars is drawn once on the calendar page. */}
      {calendarNames?.length > 1 && (
        <p className="mb-2 text-xs text-ink-600 dark:text-ink-300" data-testid="task-form-calendars">
          On these calendars: {calendarNames.join(", ")}
        </p>
      )}
      {/* `display: contents` hides the fieldset's own box, so the
          children space themselves: the title and description sit close,
          then the property rows follow at an even step. */}
      <fieldset ref={fieldsRef} disabled={isReadOnly} className="contents">
        <TitleAndDescription
          form={form}
          setForm={setForm}
          task={opened}
          seed={draft?.form || initialDraft}
          round={round}
          priorities={priorities}
          savedTags={savedTags}
          onTitleEnter={submit}
          readOnly={isReadOnly}
          placeholder={example ? EXAMPLE : undefined}
          titleEvents={{
            onToken: reading.onToken,
            refused: reading.refused,
            // Under the words and above the list of tags, which mustn't hide it.
            // On a wide screen it stands in the room held for what is said here.
            below: <Understood said={reading.said} className="mt-1" />,
            onFocusChange: setTitleFocused,
            onTab: takeOffer,
            onPasteLines: isEditMode ? undefined : (lines, title) => setPasted({ lines, title }),
          }}
          lead={mayAct && !isExternalEvent ? (
            <button
              type="button"
              role="checkbox"
              aria-checked={done}
              aria-label={done ? "Mark not done" : "Mark done"}
              onClick={tick}
              className={cn(
                "relative mt-2.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors after:absolute after:-inset-2",
                done ? "border-sun-400 bg-sun-400 text-ink-900" : "border-ink-400 hover:border-ink-600 dark:border-ink-500 dark:hover:border-ink-300"
              )}
            >
              {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
          ) : null}
          under={isReadOnly ? null : (
            <>
              {done && form.completed_at && (
                <FinishedOn value={form.completed_at} added={added ? shortStamp(added) : ""} onChange={(completed_at) => setForm((f) => ({ ...f, completed_at }))} />
              )}
              {wide ? (
                <TitleNotes reserve={!isEditMode && !reading.said.length} {...notes} />
              ) : (
                // On a phone and a tablet the days come right under the title.
                <div className="relative -mx-5 mt-2">
                  <WhenBand {...hills} />
                  <TitleNotes floating {...notes} />
                </div>
              )}
            </>
          )}
          details={!compact}
        />

        <div className="mt-5 flex flex-col gap-2.5">
          {compact ? (
            <>
              {rows.tags}
              {rows.priority}
              <button
                key="more"
                type="button"
                aria-expanded={more}
                onClick={toggleMore}
                className="flex min-h-11 items-center gap-2 rounded-lg text-left text-sm font-medium text-ink-800 dark:text-ink-100"
              >
                {more ? "Less" : "More"}
                <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0", more && "rotate-180")} />
                {!more && <span className="truncate text-xs font-normal text-ink-400 dark:text-ink-500">Time, repeat, subtasks, files, details</span>}
              </button>
              {/* Out of sight, not taken away: what is in them stays, and a
                  pasted file still lands. */}
              <div key="rest" className={more ? "contents" : "hidden"}>
                <Description form={form} setForm={setForm} seed={draft?.form || initialDraft} round={round} />
                {[rows.date, rows.repeat, rows.reminder, rows.subtasks, rows.files]}
              </div>
            </>
          ) : (
            [rows.date, rows.repeat, rows.reminder, rows.priority, rows.tags, rows.subtasks, rows.files]
          )}
        </div>
      </fieldset>
      {/* A finished task says it with when it was finished, above. */}
      {added && !(done && form.completed_at) && (
        <p className="mt-4 text-[11px] text-ink-400 dark:text-ink-500">Added {shortStamp(added)}</p>
      )}
    </FormDialog>
  );
}
