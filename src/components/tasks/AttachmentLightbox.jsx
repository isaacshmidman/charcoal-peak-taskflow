// @ts-nocheck
/**
 * @file The viewer for a task's files. Renders an overlay with the picture
 * scaled to fit; a press (or a double tap) shows it at full size, to be
 * dragged about, and another fits it again. Sound and video are played.
 * Escape and a press on the dark close it. With more than one file, the arrow keys, the two
 * buttons and a swipe go to the next and the one before; a file that is none
 * of these shows its name and a way to open it.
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
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, File as FileIcon, ImageOff, X } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { mediaKind } from "./AttachmentChip.jsx";

const roundButton = "flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60";
/** How far a finger goes sideways to mean "the next one", in pixels. */
const SWIPE = 50;
/** Two presses this close are one double tap, in milliseconds. */
const DOUBLE = 350;

export default function AttachmentLightbox({ attachment, onClose, all = [], onShow }) {
  const [loadError, setLoadError] = useState(false);
  // A picture bigger than its place can be shown at full size: `at` is the
  // point pressed, as a share of the picture, which stays under the middle.
  const [bigger, setBigger] = useState(false);
  const [zoomed, setZoomed] = useState(/** @type {null | { x: number, y: number }} */ (null));
  const scrollRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const pressedRef = useRef(-DOUBLE);
  const dragRef = useRef(/** @type {null | { x: number, y: number, left: number, top: number, moved: boolean }} */ (null));
  // Fresh attachment → reset the error state so a previously-failed image
  // doesn't leave the next one stuck in error.
  useEffect(() => { setLoadError(false); setBigger(false); setZoomed(null); }, [attachment?.id]);
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const img = scroller?.querySelector("img");
    if (!zoomed || !scroller || !img) return;
    scroller.scrollLeft = img.offsetLeft + zoomed.x * img.offsetWidth - scroller.clientWidth / 2;
    scroller.scrollTop = img.offsetTop + zoomed.y * img.offsetHeight - scroller.clientHeight / 2;
    img.focus({ preventScroll: true });
  }, [zoomed]);
  const fromRef = useRef(/** @type {null | { x: number, y: number }} */ (null));
  // The click that ends a swipe mustn't close the viewer.
  const swipedRef = useRef(false);

  if (!attachment) return null;

  const originalUrl = apiClient.attachments.urlFor(attachment.id);
  const index = all.findIndex((a) => a.id === attachment.id);
  const several = index >= 0 && all.length > 1;
  const go = (step) => onShow?.(all[(index + step + all.length) % all.length]);
  const media = mediaKind(attachment);
  const picture = !media && attachment.is_image !== false;

  /** A press on the picture: to full size, or back to fitting. */
  const zoom = (e) => {
    e.stopPropagation();
    if (dragRef.current?.moved) { dragRef.current = null; return; }
    // The second press of a double tap has been answered by the first.
    if (e.timeStamp - pressedRef.current < DOUBLE) return;
    pressedRef.current = e.timeStamp;
    if (zoomed) { setZoomed(null); return; }
    if (!bigger) return;
    const box = e.currentTarget.getBoundingClientRect();
    const share = (at, size) => (size && at != null ? Math.min(1, Math.max(0, at / size)) : 0.5);
    // A press from the keyboard has no point: the middle.
    setZoomed(e.clientX || e.clientY ? { x: share(e.clientX - box.left, box.width), y: share(e.clientY - box.top, box.height) } : { x: 0.5, y: 0.5 });
  };
  const image = (
    <img
      src={originalUrl}
      alt={attachment.filename}
      draggable={false}
      tabIndex={bigger ? 0 : undefined}
      role={bigger ? "button" : undefined}
      aria-pressed={bigger ? !!zoomed : undefined}
      title={bigger ? (zoomed ? "Fit to the screen" : "Full size") : undefined}
      className={cn("rounded-lg shadow-2xl", zoomed ? "max-w-none cursor-grab active:cursor-grabbing" : "max-h-full max-w-full", !zoomed && bigger && "cursor-zoom-in")}
      onLoad={(e) => {
        const img = e.currentTarget;
        setBigger(img.naturalWidth > img.clientWidth + 1 || img.naturalHeight > img.clientHeight + 1);
      }}
      onClick={zoom}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoom(e); } }}
      onError={() => setLoadError(true)}
    />
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        className="flex h-[100dvh] w-screen max-w-none items-center justify-center border-0 bg-black/80 p-4 [touch-action:pan-y_pinch-zoom] sm:rounded-none"
        onClick={() => { if (!swipedRef.current) onClose(); }}
        onPointerDown={(e) => {
          swipedRef.current = false;
          // A second finger is a pinch, not a swipe; a picture at full size is dragged.
          fromRef.current = several && !zoomed && e.isPrimary !== false ? { x: e.clientX, y: e.clientY } : null;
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
          // The arrows move about a full-size picture, and along a sound or a video.
          if (several && !zoomed && !/^(AUDIO|VIDEO)$/.test(/** @type {Element} */ (e.target).tagName) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
            e.preventDefault();
            go(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <DialogTitle className="sr-only">{attachment.filename}</DialogTitle>
        <button
          type="button"
          onClick={onClose}
          className={`${roundButton} absolute right-4 top-4 z-10`}
          aria-label="Close preview"
        >
          <X className="h-5 w-5" />
        </button>
        {several && (
          <>
            <button type="button" aria-label="Previous file" className={`${roundButton} absolute left-3 top-1/2 z-10 -translate-y-1/2`} onClick={(e) => { e.stopPropagation(); go(-1); }}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next file" className={`${roundButton} absolute right-3 top-1/2 z-10 -translate-y-1/2`} onClick={(e) => { e.stopPropagation(); go(1); }}>
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {several && (
          <p className="pointer-events-none absolute inset-x-16 bottom-4 z-10 truncate text-center text-xs text-white/80" aria-live="polite">
            {index + 1} of {all.length}
          </p>
        )}

        {media && !loadError ? (
          // Its own controls take the presses and the drags.
          <div className={cn("flex max-h-full w-full min-w-0 flex-col items-center gap-3", several && "px-10")} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            {media === "video" ? (
              <video controls playsInline preload="metadata" src={originalUrl} aria-label={attachment.filename} className="max-h-[80dvh] max-w-full rounded-lg bg-black" onError={() => setLoadError(true)} />
            ) : (
              <>
                <p className="max-w-full break-all text-center text-sm text-white">{attachment.filename}</p>
                <audio controls preload="metadata" src={originalUrl} aria-label={attachment.filename} className="w-full max-w-sm" onError={() => setLoadError(true)} />
              </>
            )}
          </div>
        ) : loadError || !picture ? (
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
      ) : zoomed ? (
        <div
          ref={scrollRef}
          data-testid="picture-full"
          className="absolute inset-0 overflow-auto overscroll-contain [touch-action:pan-x_pan-y_pinch-zoom]"
          // A mouse drags it about; a finger scrolls it as it is.
          onPointerDown={(e) => {
            e.stopPropagation();
            dragRef.current = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop, moved: false } : null;
          }}
          onPointerMove={(e) => {
            const from = dragRef.current;
            if (!from || !(e.buttons & 1)) return;
            const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
            if (Math.abs(dx) + Math.abs(dy) > 4) from.moved = true;
            e.currentTarget.scrollLeft = from.left - dx;
            e.currentTarget.scrollTop = from.top - dy;
          }}
          onClick={(e) => {
            // The click that ends a drag mustn't close or shrink it.
            if (dragRef.current?.moved) { dragRef.current = null; e.stopPropagation(); }
          }}
        >
          <div className="flex min-h-full w-max min-w-full items-center justify-center">{image}</div>
        </div>
      ) : image}
      </DialogContent>
    </Dialog>
  );
}
