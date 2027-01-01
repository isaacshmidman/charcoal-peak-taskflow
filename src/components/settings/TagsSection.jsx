// @ts-nocheck
/**
 * @file Every tag, A to Z, with how many tasks wear it. A "New tag" line at
 * the top adds them one after another. With three or more that nothing
 * wears, one button removes those, with Undo. A tag can be
 * renamed (on every task and note that wears it; a name already taken
 * merges the two, after asking) and deleted, each rename and delete with
 * Undo. `?tag=work` in the address opens that one ready to rename.
 *
 * The list is what has been saved plus what is worn, so a tag only a task
 * remembers can still be tidied away.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { Check, Pencil, Plus, Tag } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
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
import { Button } from "@/components/ui/button";
import { ClearButton } from "@/components/ui/clear-button";
import { Input } from "@/components/ui/input";
import { useLabelChanges, WEARERS } from "@/hooks/useLabelChanges";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { cn } from "@/lib/utils";
import { SettingsSection, settingsHint } from "./parts";

/** "3 open, 1 note": what wears a tag, leaving out what none do. */
function tally({ open, done, notes }) {
  const parts = [open && `${open} open`, done && `${done} finished`, notes && `${notes} note${notes === 1 ? "" : "s"}`];
  return parts.filter(Boolean).join(", ") || "Not used";
}

/** More tags than this and a box to narrow them appears. */
const FILTER_OVER = 12;

/** "3 tasks and 1 note" */
function howMany({ tasks, notes }) {
  const say = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return [tasks || !notes ? say(tasks, "task") : null, notes ? say(notes, "note") : null].filter(Boolean).join(" and ");
}

function TagRow({ name, count, editing, marked, busy, onEdit, onCancel, onRename, onDelete }) {
  const [draft, setDraft] = useState(name);
  const row = useRef(null);
  useEffect(() => { if (editing) setDraft(name); }, [editing, name]);
  useEffect(() => { if (marked || editing) row.current?.scrollIntoView?.({ block: "nearest" }); }, [marked, editing]);

  if (editing) {
    const save = () => onRename(draft.trim());
    return (
      <div ref={row} className="flex min-h-[2.75rem] items-center gap-2 py-1.5 pl-4 pr-2">
        <Tag className="h-3.5 w-3.5 shrink-0 text-ink-400 dark:text-ink-500" />
        <Input
          value={draft}
          maxLength={100}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // preventDefault: or the same Enter would press Cancel in the merge question it opens.
            if (e.key === "Enter") { e.preventDefault(); save(); }
            if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
          }}
          aria-label="Tag name"
          className="h-8 min-w-0 flex-1"
          autoFocus
        />
        <Button aria-label="Save tag name" title="Save" size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={save}>
          <Check className="h-3.5 w-3.5" />
        </Button>
        <ClearButton label="Cancel renaming" onClick={onCancel} className="h-7 w-7" />
      </div>
    );
  }

  return (
    <div
      ref={row}
      data-testid={`tag-row-${name}`}
      data-marked={marked || undefined}
      onDoubleClick={onEdit}
      className={cn("flex min-h-[2.75rem] items-center gap-3 py-1.5 pl-4 pr-2 transition-colors", marked && "bg-selected")}
    >
      <Tag className="h-3.5 w-3.5 shrink-0 text-ink-400 dark:text-ink-500" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-ink-900 dark:text-ink-100">{name}</span>
        <span className="block text-[13px] text-ink-500 dark:text-ink-400">{tally(count)}</span>
      </span>
      <Button aria-label={`Rename tag ${name}`} title="Rename" size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-ink-500 dark:text-ink-400" disabled={busy} onClick={onEdit}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <ClearButton label={`Delete tag ${name}`} onClick={onDelete} className="h-7 w-7" />
    </div>
  );
}

export default function TagsSection() {
  const location = useLocation();
  const asked = new URLSearchParams(location.search).get("tag");
  const [newName, setNewName] = useState("");
  const [words, setWords] = useState("");
  const [editing, setEditing] = useState(asked);
  const [marked, setMarked] = useState(null);
  const [merge, setMerge] = useState(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const newRef = useRef(null);
  const changes = useLabelChanges();
  const saved = useOfflineEntityMutation("SavedTag");

  const { data: savedTags = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });
  const { data: tasks = [], isSuccess: tasksKnown } = useQuery(WEARERS.tasks);
  const { data: notes = [], isSuccess: notesKnown } = useQuery(WEARERS.notes);

  const counts = useMemo(() => {
    const byName = new Map();
    const of = (name) => byName.get(name) || byName.set(name, { open: 0, done: 0, notes: 0 }).get(name);
    for (const tag of savedTags) if (tag.name) of(tag.name);
    for (const note of notes) for (const name of note.tags || []) of(name).notes += 1;
    for (const task of tasks) for (const name of task.tags || []) of(name)[task.status === "done" ? "done" : "open"] += 1;
    return byName;
  }, [savedTags, tasks, notes]);
  const names = useMemo(() => [...counts.keys()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })), [counts]);
  const narrow = names.length > FILTER_OVER ? words.trim().toLowerCase() : "";
  const shown = narrow ? names.filter((name) => name.toLowerCase().includes(narrow)) : names;
  // Saved, and on no task and no note. Not until both lists are in, or every
  // tag would look unused; and an expedition waiting for its steps isn't.
  const unused = useMemo(() => {
    if (!tasksKnown || !notesKnown) return [];
    const worn = new Set([...tasks, ...notes].flatMap((item) => item.tags || []));
    const planned = new Set(savedTags.filter((tag) => tag.expedition_json).map((tag) => tag.name));
    return names.filter((name) => !worn.has(name) && !planned.has(name));
  }, [names, savedTags, tasks, notes, tasksKnown, notesKnown]);
  const existing = (name, but) => names.find((other) => other !== but && other.toLowerCase() === name.toLowerCase());

  useEffect(() => {
    if (!marked) return undefined;
    const timer = setTimeout(() => setMarked(null), 2500);
    return () => clearTimeout(timer);
  }, [marked]);

  const add = () => {
    // Ready for the next one, whether it was pressed or typed.
    newRef.current?.focus();
    const name = newName.trim();
    if (!name) return;
    const there = existing(name);
    setNewName("");
    setWords("");
    if (there) {
      setSaid(`“${there}” is already there.`);
      setMarked(there);
      return;
    }
    setSaid(`“${name}” added.`);
    saved.create({ name }).catch(() => setSaid(`“${name}” couldn't be saved. Try again.`));
  };

  /** Run one change to the end, and offer to take it back. */
  const apply = async (change, label, failed) => {
    setBusy(true);
    setSaid("");
    try {
      const done = await change();
      const message = label(done);
      showDeleteToast({
        label: message,
        onUndo: () => done.undo().catch(() => setSaid("That couldn't be undone. Check the tags and try again.")),
      });
    } catch {
      setSaid(failed);
    } finally {
      setBusy(false);
    }
  };

  const run = (from, to, merging) => apply(
    () => changes.renameTag(from, to),
    (done) => `${merging ? "Merged into" : "Renamed to"} “${to}” on ${howMany(done)}`,
    `Not everything could be changed. Rename “${from}” again to finish.`,
  );

  const rename = (from, to) => {
    setEditing(null);
    if (!to || to === from || busy) return;
    const there = existing(to, from);
    if (there) setMerge({ from, to: there });
    else run(from, to, false);
  };

  const remove = (name) => {
    if (busy) return;
    apply(
      () => changes.deleteTag(name),
      (done) => (done.tasks || done.notes ? `Tag “${name}” deleted, ${howMany(done)} stayed` : `Tag “${name}” deleted`),
      `“${name}” isn't off everything yet. Delete it again to finish.`,
    );
  };

  const removeUnused = async () => {
    if (busy) return;
    const going = unused;
    const undos = [];
    const undoAll = async () => {
      for (const undo of [...undos].reverse()) await undo();
    };
    setBusy(true);
    setSaid("");
    try {
      for (const name of going) undos.push((await changes.deleteTag(name)).undo);
    } catch {
      setSaid("Not all of them could be removed. Try again.");
    } finally {
      setBusy(false);
    }
    if (!undos.length) return;
    showDeleteToast({
      label: `${undos.length} unused tag${undos.length === 1 ? "" : "s"} removed`,
      onUndo: () => undoAll().catch(() => setSaid("That couldn't be undone. Check the tags and try again.")),
    });
  };

  return (
    <SettingsSection label="Tags" id="tags" className="scroll-mt-24">
      <div id="set-new-tag" className="flex gap-2">
        <Input
          ref={newRef}
          placeholder="New tag"
          value={newName}
          maxLength={100}
          enterKeyHint="done"
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) add(); }}
          aria-label="New tag"
        />
        <Button aria-label="Add tag" onClick={add} onMouseDown={(e) => e.preventDefault()} variant="outline" className="h-9 w-9 shrink-0 px-0">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <p role="status" className={cn(settingsHint, said ? "my-2" : "mb-3")}>{said}</p>
      {names.length > FILTER_OVER && (
        <Input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Find a tag" aria-label="Find a tag" className="mb-2" />
      )}
      <div className="ds-list">
        {shown.length === 0 ? (
          <p className="px-4 py-3 text-xs text-ink-500 dark:text-ink-400">{names.length ? "No tag like that" : "No tags yet"}</p>
        ) : (
          shown.map((name) => (
            <TagRow
              key={name}
              name={name}
              count={counts.get(name)}
              editing={editing === name}
              marked={marked === name}
              busy={busy}
              onEdit={() => setEditing(name)}
              onCancel={() => setEditing(null)}
              onRename={(to) => rename(name, to)}
              onDelete={() => remove(name)}
            />
          ))
        )}
      </div>

      {unused.length >= 3 && (
        <Button type="button" variant="outline" size="sm" className="mt-3 w-full" disabled={busy} onClick={removeUnused}>
          Remove {unused.length} unused tags
        </Button>
      )}

      <AlertDialog open={!!merge} onOpenChange={(open) => { if (!open) setMerge(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge “{merge?.from}” into “{merge?.to}”?</AlertDialogTitle>
            <AlertDialogDescription>There is already a tag called “{merge?.to}”. Everything tagged “{merge?.from}” will wear it instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(merge.from, merge.to, true)}>Merge</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
