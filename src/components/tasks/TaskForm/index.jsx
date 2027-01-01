// @ts-nocheck
/**
 * @file TaskForm dialog — owns form state, submit/delete handlers,
 * persistNewTags side-effect. Composes the sub-fields:
 *   TitleAndDescription, TimeFields, RepeatFields, ReminderField,
 *   PriorityField, TagsField, SubtasksField, AttachmentsField.
 *
 * The layout comes from ./parts.jsx: a big title, the description, then
 * one row per property in the order people fill them in — when, how
 * often, remind me, how important, then the extras.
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
import { Check, Copy, Lock, Trash2 } from "lucide-react";
import { format } from "date-fns/format";
import { cn } from "@/lib/utils";
import { endFor } from "@/lib/task-length";
import { parseWhen } from "@/lib/title-when";
import { keepDraft, readDraft, selectTitleOnOpen, takeSelectTitle } from "@/lib/task-draft";
import { addedElsewhere, dueWords, openTaskNamed, shortDay } from "@/lib/task-form-words";
import { openNewTask, openTask } from "@/lib/task-window";
import { settingsPath } from "@/lib/settings-sections";
import { holdTab } from "@/lib/upload-guard";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";
import { spacedTime } from "./TimeInput.jsx";
import TitleNotes from "./TitleNotes.jsx";

import TitleAndDescription from "./TitleAndDescription.jsx";
import PriorityField from "./PriorityField.jsx";
import RepeatFields from "./RepeatFields.jsx";
import { Field, FormDialog } from "./parts.jsx";
import TimeFields from "./TimeFields.jsx";
import TagsField from "./TagsField.jsx";
import WhenHills, { WhenBand } from "./WhenHills.jsx";
import SubtasksField from "./SubtasksField.jsx";
import AttachmentsField, { attachToNewTask } from "../AttachmentsField.jsx";
import { showDeleteToast } from "../DeleteToast.jsx";
import { useWide } from "@/hooks/useWide";
import { useAutosave } from "@/hooks/useAutosave";
import { isReadOnlyTask } from "@/lib/task-filters";
import ClimbIt from "../ClimbIt.jsx";
import ReminderField from "./ReminderField.jsx";

/** "Dec 15", with the year when it isn't this one. */
const shortStamp = (date) => format(date, date.getFullYear() === new Date().getFullYear() ? "MMM d" : "MMM d, yyyy");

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

/** The middle priority by order, which a new task starts with. */
const usualPriority = (priorities) => (priorities[Math.floor(priorities.length / 2)] || priorities[0])?.id || "";

/** What a copy leaves behind: who it was, and where it came from. */
const NOT_COPIED = ["id", "created_date", "updated_date", "created_by", "created_by_id", "attachment_count", "order", "is_sample",
  "source_provider", "source_kind", "source_calendar_id", "source_calendar_name", "source_color_hex", "source_writable", "source_recurrence_rule"];

export default function TaskForm({ open, onOpenChange, task, onSubmit, onDelete, parentId, existingSubtasks = [], onToggleSubtask, onDeleteSubtask, onEditSubtask, defaultDueDate, defaultTaskTime, initialDraft }) {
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
    const subtaskTitles = (data.subtask_titles || []).filter((t) => t.trim());
    delete data.subtask_titles;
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
  const missing = !form.title.trim()
    ? "Give it a name first."
    : !form.due_date && form.task_type === "recurring"
      ? "A repeating task needs a date."
      : !form.due_date && isExternal
        ? "A calendar item needs a date."
        : form.task_type === "recurring" && form.recurrence === "custom_days" && !form.recurrence_days?.length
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
      setPendingFiles(task ? [] : draft?.files || []);
      setAskedEarly(false);
      setCancelled(false);
      setPasted(null);
      setLastAdded("");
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
    const built = buildData(form, opened);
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
    const built = buildData(form, opened);
    const files = pendingFiles;
    setForm({ ...defaultTask, priority_id: usualPriority(priorities), parent_id: parentId || "", due_date: form.due_date, tags: form.tags });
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
    const { data } = buildData(form, opened);
    onOpenChange(false);
    const made = [];
    for (const title of lines) {
      const res = await onSubmit({ ...data, title, description: "", description_json: "" }, [], null);
      if (res?.id) made.push(res.id);
    }
    if (data.tags?.length) persistNewTags(data.tags);
    showDeleteToast({
      label: `Added ${lines.length} tasks`,
      onUndo: () => Promise.all(made.map((id) => deleteTask(id, { skipDeletedRecord: true }))),
    });
  };

  // ── Closing ───────────────────────────────────────────────────────
  /** Close a new task without saving it; its words can be brought back. */
  const discard = (duration) => {
    const hasWords = !!(form.title.trim() || form.description?.trim() || form.subtask_titles?.length || pendingFiles.length);
    onOpenChange(false);
    if (!hasWords) return;
    const draftKey = keepDraft({ form, files: pendingFiles });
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
      showDeleteToast({ label: "Changes put back", onUndo: () => updateTask(id, edited) });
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
    if (canSubmit) await flush();
    const label = `Finished “${data.title.trim()}”`;
    if (data.task_type === "recurring") {
      await completeRecurringTask({ ...opened, ...data, id });
      showDeleteToast({ label, hideUndo: true });
    } else {
      await updateTask(id, { status: "done", completed_at: new Date().toISOString() });
      showDeleteToast({ label, onUndo: () => updateTask(id, before) });
    }
  };

  const copy = async () => {
    const { data } = buildData(form, opened);
    const twin = Object.fromEntries(Object.entries(data).filter(([key]) => !NOT_COPIED.includes(key)));
    // A finished task done again starts open, today.
    if (done) twin.due_date = format(new Date(), "yyyy-MM-dd");
    const parts = existingSubtasks;
    onOpenChange(false);
    if (canSubmit) await flush();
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
  const tagUse = {};
  for (const t of allTasks) {
    for (const tag of t.tags || []) tagUse[tag] = (tagUse[tag] || 0) + 1;
    if (t.parent_id || t.status === "done" || t.source_kind === "event" || !t.due_date || t.id === opened?.id) continue;
    counts[t.due_date] = (counts[t.due_date] || 0) + 1;
  }
  const when = !isEditMode ? parseWhen(form.title, new Date()) : null;
  const twin = !isEditMode ? openTaskNamed(form.title, allTasks) : null;
  const offer = when
    ? `${shortDay(when.date || form.due_date || format(new Date(), "yyyy-MM-dd"))}${when.time ? ` at ${spacedTime(when.time)}` : ""}`
    : "";
  const takeOffer = () => {
    if (!when) return false;
    endTouchedRef.current = false;
    setForm((f) => ({
      ...f,
      title: when.title,
      due_date: when.date || f.due_date || format(new Date(), "yyyy-MM-dd"),
      ...(when.time ? { task_time: when.time, task_end_time: endFor(when.time) } : {}),
    }));
    return true;
  };

  const setDay = (due_date) =>
    setForm((f) => (due_date ? { ...f, due_date } : { ...f, due_date: "", task_time: "", task_end_time: "" }));
  const hills = { value: form.due_date, onChange: setDay, counts, noDate: !isExternal };

  const heading = isReadOnly
    ? "View event"
    : isExternalEvent
      ? "Edit event"
      : isEditMode
        ? "Edit task"
        : parentId
          ? "New subtask"
          : "New task";
  const added = opened?.created_date ? new Date(opened.created_date) : null;
  const mayAct = isEditMode && !isReadOnly;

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
          </>
        ) : null
      }
      footerEnd={
        // Cancel means "as it was": creating, nothing has been written;
        // editing, what autosave wrote is put back.
        isReadOnly ? (
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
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
          titleEvents={{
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
                <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Finished {shortStamp(new Date(form.completed_at))}</p>
              )}
              <TitleNotes
                reserve={!isEditMode}
                missing={askedEarly ? missing : ""}
                offer={offer}
                onTake={takeOffer}
                lines={pasted && pasted.title === form.title.trim() ? pasted.lines.length : 0}
                onMakeLines={makeLines}
                twin={twin ? dueWords(twin.due_date) : ""}
                // Closed first, so the words typed here can still be brought back.
                onOpenTwin={() => { discard(); setTimeout(() => openTask(twin.id)); }}
                hint={!isEditMode && titleFocused && !form.title}
              />
              {lastAdded && !form.title && <p role="status" className="text-xs text-ink-500 dark:text-ink-400">{lastAdded}</p>}
              {/* On a phone and a tablet the days come right under the title. */}
              {!wide && <div className="-mx-5 mt-2"><WhenBand {...hills} /></div>}
            </>
          )}
        />

        <div className="mt-5 space-y-2.5">
          <TimeFields key={round} form={form} setForm={setForm} endTouchedRef={endTouchedRef} />

          <RepeatFields
            form={form}
            setForm={setForm}
            showEndDate={showEndDate}
            setShowEndDate={setShowEndDate}
            disabled={isExternalEvent}
            seriesNote={opened?.task_type === "recurring"}
          />

          {/* Subtasks never notify, so they don't get a reminder. */}
          {!parentId && form.due_date && <ReminderField form={form} setForm={setForm} onTurnOn={() => goToSettings("notifications")} />}

          <PriorityField
            form={form}
            setForm={setForm}
            priorities={priorities}
            isExternal={isExternal}
            sourceCalendarName={sourceCalendarName}
            sourceColorHex={sourceColorHex}
            sourceProvider={sourceProvider}
            onEdit={() => goToSettings("tasks")}
          />

          <Field label="Tags">
            <TagsField key={round} form={form} setForm={setForm} savedTags={savedTags} usage={tagUse} />
          </Field>

          {!parentId && (
            <Field label="Subtasks">
              <SubtasksField
                key={round}
                form={form}
                setForm={setForm}
                task={opened}
                existingSubtasks={existingSubtasks}
                onToggleSubtask={onToggleSubtask}
                onDeleteSubtask={onDeleteSubtask}
                onEditSubtask={onEditSubtask}
              />
            </Field>
          )}

          {/* Files — for new tasks they queue locally and upload after the
              task is created; for edits they upload immediately to the
              live task id. */}
          {!parentId && (
            <Field label="Files">
              <AttachmentsField
                taskId={opened?.id || null}
                pendingFiles={pendingFiles}
                setPendingFiles={setPendingFiles}
                readOnly={isReadOnly}
              />
            </Field>
          )}
        </div>
      </fieldset>
      {added && !Number.isNaN(added.getTime()) && (
        <p className="mt-4 text-[11px] text-ink-400 dark:text-ink-500">Added {shortStamp(added)}</p>
      )}
    </FormDialog>
  );
}
