// @ts-check
/**
 * @file The paperclip on a row: pressing it shows the task's files, starting
 * with the first, without opening the task.
 */
import React, { lazy, Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useHiddenFiles } from "@/lib/attachment-removal";

const AttachmentLightbox = lazy(() => import("@/components/tasks/AttachmentLightbox"));

/** @param {{ task: { id: string, title?: string, attachment_count?: number } }} props */
export default function RowFiles({ task }) {
  const queryClient = useQueryClient();
  const hidden = useHiddenFiles();
  const [files, setFiles] = useState(/** @type {any[]} */ ([]));
  const [shown, setShown] = useState(/** @type {any} */ (null));
  const label = `${task.attachment_count} attachment${task.attachment_count === 1 ? "" : "s"}`;

  const open = async () => {
    try {
      const all = await queryClient.fetchQuery({ queryKey: ["taskAttachments", task.id], queryFn: () => apiClient.attachments.list(task.id), staleTime: 30_000 });
      const list = all.filter((/** @type {any} */ file) => !hidden.has(file.id));
      if (!list.length) return;
      setFiles(list);
      setShown(list[0]);
    } catch {
      showDeleteToast({ label: "Couldn't open the file. Check your connection and try again" });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); open(); }}
        className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-ink-400 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-500 dark:hover:text-ink-100"
        title={label}
        aria-label={`Open ${label} of ${task.title}`}
      >
        <Paperclip className="w-3 h-3" aria-hidden="true" />
        {task.attachment_count}
      </button>
      {shown && (
        <Suspense fallback={null}>
          <AttachmentLightbox attachment={shown} all={files} onShow={setShown} onClose={() => setShown(null)} />
        </Suspense>
      )}
    </>
  );
}
