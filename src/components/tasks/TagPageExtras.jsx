/**
 * @file What one tag's page has of its own: a pencil by the name, and the
 * open tasks as text to send to someone.
 */
import React from "react";
import { Link } from "react-router-dom";
import { Copy, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { headerIconButton } from "@/components/PageHeader";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { settingsPath } from "@/lib/settings-sections";
import { tasksAsText } from "@/lib/tasks-as-text";
import { cn } from "@/lib/utils";

export function RenameTag({ tag }) {
  return (
    <Button asChild variant="ghost" size="icon" className={cn(headerIconButton, "h-8 w-8 shrink-0")}>
      <Link to={settingsPath("tasks", { tag })} aria-label={`Rename tag ${tag}`} title="Rename this tag">
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Button>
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
