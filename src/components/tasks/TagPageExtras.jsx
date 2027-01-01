/**
 * @file What one tag's page has of its own: a small menu beside the name
 * (rename it here, or manage it in Settings), and the open tasks as text to
 * send to someone.
 */
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Copy, MoreHorizontal, Pencil, Settings2 } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import NavTip from "@/components/nav/NavTip";
import { headerIconButton } from "@/components/PageHeader";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useLabelChanges, WEARERS } from "@/hooks/useLabelChanges";
import { taskPagePath } from "@/hooks/useTagFilter";
import { settingsPath } from "@/lib/settings-sections";
import { tasksAsText } from "@/lib/tasks-as-text";
import { cn } from "@/lib/utils";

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

export function TagMenu({ tag }) {
  const [renaming, setRenaming] = useState(false);
  return (
    <>
      <NavTip label="Tag options">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`Options for tag ${tag}`} className={cn(headerIconButton, "h-8 w-8 shrink-0")}>
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {/* After the menu has closed, so it doesn't take the focus back from the box. */}
            <DropdownMenuItem onSelect={() => setTimeout(() => setRenaming(true))}>
              <Pencil className="h-4 w-4" aria-hidden="true" />Rename
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={settingsPath("tasks", { tag })}><Settings2 className="h-4 w-4" aria-hidden="true" />Manage in Settings</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </NavTip>
      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent className="max-w-sm" aria-describedby={undefined}>
          <DialogTitle>Rename tag</DialogTitle>
          {renaming && <RenameForm tag={tag} onDone={() => setRenaming(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CopyAsText({ tasks }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tasksAsText(tasks));
      showDeleteToast({ label: `Copied ${tasks.length} task${tasks.length === 1 ? "" : "s"}` });
    } catch {
      showDeleteToast({ label: "Couldn't copy. Your browser didn't allow it." });
    }
  };
  return (
    <Button type="button" variant="outline" className="h-9 gap-1.5" onClick={copy} disabled={!tasks.length}>
      <Copy className="h-4 w-4" aria-hidden="true" />Copy as text
    </Button>
  );
}
