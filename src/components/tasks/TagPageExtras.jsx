/**
 * @file What one tag's page has of its own: its lines in the page's menu
 * (rename it here, its expedition, manage it in Settings), and the notes
 * that wear it, with a way to start one more.
 */
import React, { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Flag, MountainSnow, NotebookText, Pencil, Plus, Settings2 } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useExpeditionDoor } from "@/components/climb/expedition/ExpeditionDoor";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useLabelChanges, WEARERS } from "@/hooks/useLabelChanges";
import { taskPagePath } from "@/hooks/useTagFilter";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { settingsPath } from "@/lib/settings-sections";
import { isViewShown, placePath } from "@/lib/navigation";
import { madeBlank } from "@/lib/blank-notes";
import { bornWith } from "@/lib/born-tags";
import { noteName } from "@/lib/note-name";
import { hasTag } from "@/lib/task-views";

const counted = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The new name, asked for in place. A name already taken says it will merge the two. */
function RenameForm({ tag, onDone }) {
  const [name, setName] = useState(tag);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const changes = useLabelChanges();
  const { data: savedTags = [] } = useQuery({ queryKey: ["savedTags"], queryFn: () => apiClient.entities.SavedTag.list("name", 100) });
  const { data: tasks = [] } = useQuery(WEARERS.tasks);

  const wanted = name.trim();
  const known = [...savedTags.map((t) => t.name), ...tasks.flatMap((t) => t.tags || [])];
  const taken = known.find((other) => other !== tag && other.toLowerCase() === wanted.toLowerCase());
  const show = (next) => navigate(taskPagePath("/Active", next), { replace: true });

  const save = async (e) => {
    e.preventDefault();
    if (busy || !wanted) return;
    const next = taken || wanted;
    if (next === tag) return onDone();
    setBusy(true);
    try {
      const done = await changes.renameTag(tag, next);
      onDone();
      show(next);
      const on = [done.tasks || !done.notes ? counted(done.tasks, "task") : "", done.notes ? counted(done.notes, "note") : ""].filter(Boolean).join(" and ");
      showDeleteToast({
        label: `${taken ? "Merged into" : "Renamed to"} “${next}” on ${on}`,
        onUndo: async () => { await done.undo(); show(tag); },
      });
    } catch {
      setBusy(false);
      showDeleteToast({ label: "Not everything could be renamed. Try again to finish." });
    }
    return undefined;
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <Input aria-label="Tag name" value={name} maxLength={100} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
      <p role="status" className="text-sm text-ink-500 empty:hidden dark:text-ink-400">
        {taken ? `There is already a tag called “${taken}”. This one will join it.` : ""}
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={!wanted || busy}>{taken ? "Merge" : "Rename"}</Button>
      </div>
    </form>
  );
}

/**
 * A tag's own lines in the page's one menu (tasks/ListMenu): `lead` above the
 * list's lines, `tail` below them, and the `dialog` that renaming opens.
 * All empty when there is no tag.
 * @param {string} tag
 */
export function useTagMenu(tag) {
  const [renaming, setRenaming] = useState(false);
  /** Where closing the box leads back to: it has no button of its own. */
  const from = useRef(/** @type {HTMLElement | null} */ (null));
  const door = useExpeditionDoor(tag);
  if (!tag) return { lead: undefined, tail: undefined, dialog: null };
  const Way = door?.way ? Flag : MountainSnow;
  return {
    lead: (/** @type {(open: () => void) => void} */ after) => (
      <>
        <DropdownMenuItem onSelect={() => after(() => { from.current = /** @type {HTMLElement} */ (document.activeElement); setRenaming(true); })}>
          <Pencil className="h-4 w-4" aria-hidden="true" />Rename
        </DropdownMenuItem>
        {door && (
          <DropdownMenuItem asChild>
            <Link to={door.to} title={door.way ? undefined : "A goal with a day to be done by, made of this tag's tasks"}>
              <Way className="h-4 w-4" aria-hidden="true" />
              {door.way ? `Expedition: ${door.way.at} of ${door.way.total} steps up` : "Make it an expedition"}
            </Link>
          </DropdownMenuItem>
        )}
      </>
    ),
    tail: () => (
      <DropdownMenuItem asChild>
        <Link to={settingsPath("tasks", { tag })}><Settings2 className="h-4 w-4" aria-hidden="true" />Manage in Settings</Link>
      </DropdownMenuItem>
    ),
    dialog: (
      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent className="max-w-sm" aria-describedby={undefined} onCloseAutoFocus={(e) => { e.preventDefault(); from.current?.focus(); }}>
          <DialogTitle>Rename tag</DialogTitle>
          {renaming && <RenameForm tag={tag} onDone={() => setRenaming(false)} />}
        </DialogContent>
      </Dialog>
    ),
  };
}

/** How many notes show before "Show all". */
const FEW_NOTES = 5;

/** The notes that wear this tag, and "New note", which makes one that does. */
export function TagNotes({ tag }) {
  const navigate = useNavigate();
  const { create } = useOfflineEntityMutation("Note");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: notes = [] } = useQuery({ queryKey: ["notes"], queryFn: () => apiClient.entities.Note.list("-updated_date", 500) });
  // With Notes turned off there is nowhere to write one.
  if (!isViewShown("/Notes")) return null;

  const tagged = notes.filter((note) => hasTag(note, tag));
  const shown = all ? tagged : tagged.slice(0, FEW_NOTES);
  const at = (id) => `${placePath("/Notes")}?note=${encodeURIComponent(id)}`;

  const add = async () => {
    setBusy(true);
    try {
      const made = await create({ title: "", content_json: "", content_text: "", schedule_json: "", tags: [tag] });
      if (!made?.id) return;
      // Left blank, it goes again, as any new note does.
      madeBlank(made.id);
      bornWith(made.id, tag);
      navigate(at(made.id));
    } catch {
      showDeleteToast({ label: "The note couldn't be made. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={`Notes tagged ${tag}`} data-testid="tag-notes">
      <div className="flex items-center justify-between gap-3">
        <h2 className="px-1 text-[13px] font-medium text-ink-500 dark:text-ink-400">
          Notes{tagged.length > 0 && <span className="ml-1.5 font-normal tabular-nums">{tagged.length}</span>}
        </h2>
        <Button type="button" variant="ghost" className="h-9 gap-1.5 [@media(pointer:coarse)]:h-11" disabled={busy} onClick={add}>
          <Plus className="h-4 w-4" aria-hidden="true" />New note
        </Button>
      </div>
      {shown.length > 0 && (
        <ul className="border-t border-border-hairline">
          {shown.map((note) => (
            <li key={note.id} className="border-b border-border-hairline">
              <Link to={at(note.id)} className="flex min-h-11 items-center gap-3 px-1 text-[15px] hover:bg-selected">
                <NotebookText className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" aria-hidden="true" />
                <span className="min-w-0 truncate">{noteName(note)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {tagged.length > FEW_NOTES && (
        <Button type="button" variant="ghost" className="h-9 px-1 text-ink-500 dark:text-ink-400" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${tagged.length}`}
        </Button>
      )}
    </section>
  );
}
