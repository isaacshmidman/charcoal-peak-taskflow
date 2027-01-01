// @ts-nocheck
/**
 * @file Click-to-zoom lightbox for a task's files. Renders an overlay with
 * the original-resolution image scaled to fit, plus Escape-to-close +
 * click-backdrop-to-close. With more than one file, the arrow keys, the two
 * buttons and a swipe go to the next and the one before; a file that is no
 * picture shows its name and a way to open it.
 *
 * It is a dialog of its own, over the task form: Escape (and Back) closes
 * the picture and leaves the form.
 *
 * Failure mode: if the original can't render (HEIC in Chrome, server
 * error, corrupt file…), the `<img>` fires `onError` and we swap to a
 * fallback panel with the filename + an "Open in new tab" link so the
 * user can at least try the browser's native viewer.
 *
 * Props:
 *   @param {{ id: string, filename: string, mime_type?: string } | null} attachment
 *   @param {() => void} onClose
 *   @param {Array<{ id: string, filename: string, mime_type?: string, is_image?: boolean }>} [all]  the files to go through
 *   @param {(attachment: any) => void} [onShow]
 */
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, File as FileIcon, ImageOff, X } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const roundButton = "flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60";
/** How far a finger goes sideways to mean "the next one", in pixels. */
const SWIPE = 50;

export default function AttachmentLightbox({ attachment, onClose, all = [], onShow }) {
  const [loadError, setLoadError] = useState(false);
  // Fresh attachment → reset the error state so a previously-failed image
  // doesn't leave the next one stuck in error.
  useEffect(() => setLoadError(false), [attachment?.id]);
  const fromRef = useRef(/** @type {null | { x: number, y: number }} */ (null));
  // The click that ends a swipe mustn't close the viewer.
  const swipedRef = useRef(false);

  if (!attachment) return null;

  const originalUrl = apiClient.attachments.urlFor(attachment.id);
  const index = all.findIndex((a) => a.id === attachment.id);
  const several = index >= 0 && all.length > 1;
  const go = (step) => onShow?.(all[(index + step + all.length) % all.length]);
  const picture = attachment.is_image !== false;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        className="flex h-[100dvh] w-screen max-w-none items-center justify-center border-0 bg-black/80 p-4 [touch-action:pan-y_pinch-zoom] sm:rounded-none"
        onClick={() => { if (!swipedRef.current) onClose(); }}
        onPointerDown={(e) => {
          swipedRef.current = false;
          // A second finger is a pinch, not a swipe.
          fromRef.current = several && e.isPrimary !== false ? { x: e.clientX, y: e.clientY } : null;
        }}
        onPointerCancel={() => { fromRef.current = null; }}
        onPointerUp={(e) => {
          const from = fromRef.current;
          fromRef.current = null;
          if (!from) return;
          const dx = e.clientX - from.x;
          if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(e.clientY - from.y)) return;
          swipedRef.current = true;
          go(dx < 0 ? 1 : -1);
        }}
        onKeyDown={(e) => {
          if (several && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
            e.preventDefault();
            go(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <DialogTitle className="sr-only">{attachment.filename}</DialogTitle>
        <button
          type="button"
          onClick={onClose}
          className={`${roundButton} absolute right-4 top-4`}
          aria-label="Close preview"
        >
          <X className="h-5 w-5" />
        </button>
        {several && (
          <>
            <button type="button" aria-label="Previous file" className={`${roundButton} absolute left-3 top-1/2 -translate-y-1/2`} onClick={(e) => { e.stopPropagation(); go(-1); }}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next file" className={`${roundButton} absolute right-3 top-1/2 -translate-y-1/2`} onClick={(e) => { e.stopPropagation(); go(1); }}>
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {several && (
          <p className="pointer-events-none absolute inset-x-16 bottom-4 truncate text-center text-xs text-white/80" aria-live="polite">
            {index + 1} of {all.length}
          </p>
        )}

        {loadError || !picture ? (
        <div
          onClick={(e) => e.stopPropagation()}
          // Kept clear of the arrows on a narrow screen.
          className={cn("max-w-sm w-full min-w-0 bg-white dark:bg-night-raised rounded-2xl p-6 text-center space-y-3 shadow-2xl", several && "mx-9")}
        >
          <div className="mx-auto w-12 h-12 rounded-full bg-ink-100 dark:bg-night-high flex items-center justify-center">
            {picture
              ? <ImageOff className="w-6 h-6 text-ink-400 dark:text-ink-500" />
              : <FileIcon className="w-6 h-6 text-ink-400 dark:text-ink-500" />}
          </div>
          <div>
            <p className="text-sm font-medium text-ink-900 dark:text-ink-100 break-all">
              {attachment.filename}
            </p>
            <p className="text-xs text-ink-500 dark:text-ink-400 mt-1">
              {picture ? (
                <>
                  This browser can't preview the file inline
                  {attachment.mime_type ? ` (${attachment.mime_type})` : ""}.
                  Open it in a new tab instead.
                </>
              ) : "Only pictures show here. Open it in a new tab to read it."}
            </p>
          </div>
          <a
            href={originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-900 dark:text-ink-100 hover:underline"
          >
            <ExternalLink className="w-4 h-4" />
            Open {attachment.filename}
          </a>
        </div>
      ) : (
        <img
          src={originalUrl}
          alt={attachment.filename}
          draggable={false}
          className="max-w-full max-h-full rounded-lg shadow-2xl"
          onClick={(e) => e.stopPropagation()}
          onError={() => setLoadError(true)}
        />
      )}
      </DialogContent>
    </Dialog>
  );
}
