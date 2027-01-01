// @ts-nocheck
/**
 * @file Single attachment row used by AttachmentsField. Two visual
 * modes:
 *   - image:   small square thumbnail + filename + size + remove X.
 *              Click thumbnail OR filename to open the lightbox.
 *   - file:    file-type icon + filename + size + download + remove X.
 *              Click filename to open inline in a new tab.
 *
 * Pending states (no `attachment.id` yet):
 *   - uploading: shows the local file's preview (blob URL) + spinner
 *     + "Uploading…" status text.
 *   - error: shows the local preview + a Retry button + the error
 *     message in red. The user can retry without re-picking the file.
 *
 * Props:
 *   @param {{
 *     attachment: { id: string, filename: string, mime_type: string,
 *                   size_bytes: number, is_image: boolean } | null,
 *     localFile?: File,           — only set for queued / failed uploads
 *     uploading?: boolean,        — true while queued or in flight
 *     progress?: number | null,   — 0–100 while uploading; null = indeterminate
 *     offlineQueued?: boolean,    — stored in IndexedDB, awaiting reconnect
 *     waitingForSave?: boolean,   — picked for a task that isn't saved yet
 *     uploadError?: string | null,
 *     onRetry?: () => void,       — only meaningful when uploadError set
 *     onPreview?: (a: any) => void,
 *     onDelete?: () => void,
 *     lit?: boolean,              — pointed out: the file just picked again
 *   }} props
 */
import { useEffect, useState } from "react";
import {
  CloudOff, Download, File as FileIcon, FileArchive, FileSpreadsheet, FileText, Film,
  Image as ImageIcon, ImageOff, Loader2, Music, Presentation, RefreshCw, X,
} from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { cn } from "@/lib/utils";

const ICON_BY_EXTENSION = {
  pdf: FileText, doc: FileText, docx: FileText, pages: FileText, rtf: FileText, txt: FileText, md: FileText, odt: FileText,
  xls: FileSpreadsheet, xlsx: FileSpreadsheet, csv: FileSpreadsheet, tsv: FileSpreadsheet, numbers: FileSpreadsheet, ods: FileSpreadsheet,
  ppt: Presentation, pptx: Presentation, key: Presentation, odp: Presentation,
  zip: FileArchive, rar: FileArchive, "7z": FileArchive, tar: FileArchive, gz: FileArchive,
};

/** The icon for a file that has no picture of its own. */
export function iconForFile(filename, mimeType) {
  const type = String(mimeType || "").toLowerCase();
  if (type.startsWith("image/")) return ImageIcon;
  if (type.startsWith("video/")) return Film;
  if (type.startsWith("audio/")) return Music;
  const name = String(filename || "");
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return ICON_BY_EXTENSION[ext] || (type.startsWith("text/") ? FileText : FileIcon);
}

/** "audio" or "video" for what the viewer can play, or null. @param {{ mime_type?: string } | null | undefined} file */
export const mediaKind = (file) => /** @type {"audio" | "video" | null} */ (/^(audio|video)\//i.exec(file?.mime_type || "")?.[1]?.toLowerCase() || null);

/** "1234567" → "1.2 MB" using SI units (matches the Settings → Storage page). */
function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export default function AttachmentChip({
  attachment,
  localFile,
  uploading,
  progress,
  offlineQueued,
  waitingForSave,
  uploadError,
  onRetry,
  onPreview,
  onDelete,
  lit,
}) {
  // For a queued local file (no attachment id yet), make an object URL
  // so we can show a preview before the upload completes.
  const [localPreviewUrl, setLocalPreviewUrl] = useState(null);
  // If the thumbnail fetch fails (e.g. backend served a HEIC-disguised-as-
  // JPG and the browser can't decode it), fall back to the file icon.
  const [thumbError, setThumbError] = useState(false);
  useEffect(() => {
    if (!localFile || !localFile.type?.startsWith("image/")) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(localFile);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [localFile]);
  // Reset the error state when the underlying attachment changes so
  // re-uploading the same chip doesn't stay stuck in the icon-only
  // fallback.
  useEffect(() => { setThumbError(false); }, [attachment?.id]);

  const isImage = attachment?.is_image || (localFile?.type?.startsWith("image/") ?? false);
  const filename = attachment?.filename || localFile?.name || "Attachment";
  const sizeBytes = attachment?.size_bytes ?? localFile?.size ?? 0;
  const thumbnailUrl = attachment?.id
    ? apiClient.attachments.urlFor(attachment.id, { thumb: true })
    : localPreviewUrl;
  const showImageThumb = isImage && thumbnailUrl && !thumbError;

  // Status line under the filename. Drives the spinner / retry button
  // visibility in the actions area on the right.
  // While uploading: show a % when we have determinate progress, else
  // a plain "Uploading…" (covers the queued-waiting-for-a-slot state).
  let statusText;
  if (uploadError) statusText = <span className="text-red-500 dark:text-red-300">{uploadError}</span>;
  else if (offlineQueued) statusText = "Queued — uploads when you're back online";
  else if (uploading) statusText = typeof progress === "number" ? `Uploading… ${progress}%` : "Uploading…";
  // Picked for a task that isn't saved yet: nothing is uploading, so no
  // spinner — just say when it will.
  else if (waitingForSave) statusText = `${formatSize(sizeBytes)} · uploads when you save`;
  else statusText = formatSize(sizeBytes);

  const TypeIcon = iconForFile(filename, attachment?.mime_type || localFile?.type);

  // Determinate bar width: the measured progress while uploading, or a
  // thin indeterminate sliver while queued (progress null).
  const hasBar = uploading && !uploadError;
  const barWidth = typeof progress === "number" ? `${progress}%` : "15%";

  return (
    <div data-lit={lit || undefined} className={cn(
      // min-w-0 + w-full so a long unbroken filename truncates inside the
      // chip instead of forcing the chip (and the whole TaskForm dialog)
      // to grow horizontally. relative + overflow-hidden so the progress
      // bar can pin to the bottom edge inside the rounded corners.
      "relative overflow-hidden flex items-center gap-2.5 w-full min-w-0 bg-white dark:bg-night-sunken border border-ink-200 dark:border-night-line-strong rounded-lg px-2.5 py-2 group/att",
      "transition-colors duration-500 motion-reduce:transition-none data-[lit]:border-ink-900 data-[lit]:bg-selected dark:data-[lit]:border-ink-100",
      uploadError && "border-red-300 dark:border-red-900"
    )}>
      {/* Thumbnail or icon */}
      {showImageThumb ? (
        <button
          type="button"
          aria-label={attachment ? `Preview ${attachment.filename}` : "Uploading attachment"}
          onClick={() => attachment && onPreview && onPreview(attachment)}
          disabled={!attachment}
          className="shrink-0 w-10 h-10 rounded-md overflow-hidden bg-ink-100 dark:bg-night-raised border border-ink-200 dark:border-night-line-strong disabled:cursor-default"
          title={attachment ? "Preview" : undefined}
        >
          <img
            src={thumbnailUrl}
            alt=""
            className="w-full h-full object-cover"
            onError={() => setThumbError(true)}
          />
        </button>
      ) : (
        <div className="shrink-0 w-10 h-10 rounded-md flex items-center justify-center bg-ink-100 dark:bg-night-raised border border-ink-200 dark:border-night-line-strong">
          {/* The crossed-out picture is for a SAVED image that won't show.
              A photo still on its way up (an iPhone HEIC, say, which this
              browser can't draw) is not broken — it gets the plain icon. */}
          {isImage && thumbError && attachment
            ? <ImageOff className="w-4 h-4 text-ink-400 dark:text-ink-500" />
            : <TypeIcon className="w-4 h-4 text-ink-500 dark:text-ink-400" />}
        </div>
      )}

      {/* Filename + size or status */}
      <div className="flex-1 min-w-0">
        {attachment?.id ? (
          isImage || mediaKind(attachment) ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); if (onPreview) onPreview(attachment); }}
              className="block w-full text-left text-sm font-medium text-ink-900 dark:text-ink-100 hover:underline truncate"
              title={`${mediaKind(attachment) ? "Play" : "Preview"} ${filename}`}
            >
              {filename}
            </button>
          ) : (
            <a
              href={apiClient.attachments.urlFor(attachment.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm font-medium text-ink-900 dark:text-ink-100 hover:underline truncate"
              title={`Open ${filename}`}
              onClick={(e) => e.stopPropagation()}
            >
              {filename}
            </a>
          )
        ) : (
          <p className="text-sm font-medium text-ink-900 dark:text-ink-100 truncate" title={filename}>
            {filename}
          </p>
        )}
        <p className="text-[11px] text-ink-400 dark:text-ink-500 mt-0.5 truncate">{statusText}</p>
      </div>

      {/* Right-side actions */}
      <div className="flex items-center gap-1 shrink-0">
        {offlineQueued && (
          <CloudOff className="w-4 h-4 text-ink-400 dark:text-ink-500" />
        )}
        {uploadError && onRetry && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRetry(); }}
            className="text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 transition-colors p-1 -m-1 rounded"
            aria-label="Retry upload"
            title="Retry"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
        {uploading && !uploadError && !offlineQueued && (
          <Loader2 className="w-4 h-4 text-ink-400 dark:text-ink-500 animate-spin" />
        )}
        {attachment?.id && !uploading && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              triggerDownload(attachment);
            }}
            className="text-ink-400 dark:text-ink-500 hover:text-ink-700 dark:hover:text-ink-200 transition-colors p-1 -m-1 rounded"
            aria-label={`Download ${filename}`}
            title="Download"
          >
            <Download className="w-4 h-4" />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="text-ink-300 dark:text-ink-600 hover:text-red-400 dark:hover:text-red-300 transition-colors p-1 -m-1 rounded opacity-60 group-hover/att:opacity-100 focus:opacity-100"
            aria-label={`Remove ${filename}`}
            title="Remove"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Upload progress bar — pinned to the bottom edge inside the
          chip's rounded corners. Determinate width tracks bytes sent;
          while queued (progress null) it shows a thin sliver. */}
      {hasBar && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-ink-100 dark:bg-night-high">
          <div
            className="h-full bg-primary transition-[width] duration-200 ease-out"
            style={{ width: barWidth }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Build a one-shot anchor element, dispatch a click on it, and clean
 * it up. Bypasses any weirdness around <a download> inside a <form>
 * (where some browsers delay the download until the form blurs).
 */
function triggerDownload(attachment) {
  if (!attachment?.id) return;
  const url = apiClient.attachments.urlFor(attachment.id, { download: true });
  const a = document.createElement("a");
  a.href = url;
  a.download = attachment.filename || "download";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
