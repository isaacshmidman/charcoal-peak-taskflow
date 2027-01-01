/**
 * @file A link led to a task or a note that has been deleted: say it is in
 * Recently deleted, with Restore and See it. Mounted once, in Layout; others
 * ask for it through lib/gone-link.js. A note opened by its address is looked
 * for here, as the page itself only turns to another.
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { truncateToastTitle } from "@/hooks/useDeleteWithUndo";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { useRestoreDeleted } from "@/hooks/useRestoreDeleted";
import { onGoneLink, sayGone } from "@/lib/gone-link";
import { lightRow } from "@/lib/light-row";
import { placePath } from "@/lib/navigation";
import { relinkNote } from "@/lib/note-links";
import { noteName } from "@/lib/note-name";
import { relinkTask } from "@/lib/note-task-links";
import { openTask } from "@/lib/task-window";

const KINDS = {
  task: { key: "deletedTasks", entity: "DeletedTask", of: "task_id" },
  note: { key: "deletedNotes", entity: "DeletedNote", of: "note_id" },
};

/** The list as the server has it, or, out of reach of it, as it was kept. */
const latest = (queryClient, key, queryFn) =>
  queryClient.fetchQuery({ queryKey: [key], queryFn, staleTime: 0, retry: false }).catch(() => queryClient.getQueryData([key]));

export default function GoneLink() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { restoreTask, restoreNote } = useRestoreDeleted();
  const noteMutation = useOfflineEntityMutation("Note");

  const say = async ({ kind, id }) => {
    const { key, entity, of } = KINDS[kind];
    const list = await latest(queryClient, key, () => apiClient.entities[entity].list("-deleted_at", 500));
    const record = (list || []).find((one) => String(one[of]) === String(id));
    if (!record) {
      showDeleteToast({ label: `That ${kind} isn’t here any more` });
      return;
    }
    const name = truncateToastTitle(kind === "note" ? noteName(record) : record.title || "Untitled");
    const restore = async () => {
      // The message stays while Recently deleted is looked at, where it may be brought back first.
      const kept = /** @type {{ id: string }[] | undefined} */ (queryClient.getQueryData([key]));
      if (kept && !kept.some((one) => one.id === record.id)) {
        showDeleteToast({ label: `“${name}” is already back` });
        return;
      }
      const made = await (kind === "task" ? restoreTask(record) : restoreNote(record));
      if (!made?.id) return;
      // What pointed at it in the notes follows it to its new id.
      (kind === "task" ? relinkTask : relinkNote)({ from: id, to: made.id, queryClient, update: noteMutation.update });
      const open = kind === "task" ? () => openTask(made.id) : () => navigate(`${placePath("/Notes")}?note=${encodeURIComponent(made.id)}`);
      showDeleteToast({ label: `“${name}” is back`, action: { label: "Open", run: open } });
    };
    showDeleteToast({
      label: "It's in Recently deleted",
      duration: 10000,
      action: { label: "Restore", run: () => restore().catch(() => showDeleteToast({ label: "That couldn't be restored", action: { label: "Try again", run: restore } })) },
      // The message stays, so Restore is still at hand over there.
      also: { label: "See it", run: () => { navigate("/RecentlyDeleted"); lightRow(`${kind}:${record.id}`); } },
    });
  };
  const sayRef = useRef(say);
  sayRef.current = say;
  useEffect(() => onGoneLink((gone) => sayRef.current(gone)), []);

  // The note named in the address as Notes is arrived at. Taken down at once:
  // the page turns to another one as soon as it knows this one isn't there.
  const [arrivedAt, setArrivedAt] = useState(null);
  const from = useRef(null);
  if (from.current !== pathname) {
    from.current = pathname;
    const id = pathname === "/Notes" ? new URLSearchParams(search).get("note") : null;
    if (id !== arrivedAt) setArrivedAt(id);
  }
  useEffect(() => {
    if (!arrivedAt || arrivedAt.startsWith("offline_")) return undefined;
    let left = false;
    latest(queryClient, "notes", () => apiClient.entities.Note.list("-updated_date", 500)).then((notes) => {
      if (!left && notes && !notes.some((note) => note.id === arrivedAt)) sayGone("note", arrivedAt);
    });
    return () => { left = true; };
  }, [arrivedAt, queryClient]);

  return null;
}
