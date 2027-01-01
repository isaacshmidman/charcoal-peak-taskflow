// @ts-nocheck
/**
 * @file Rich-text task description editor (TipTap v3). Lazy-loaded
 * behind the TaskForm modal so its ~120 KB never enters the initial
 * PWA bundle.
 *
 * Storage contract (see content.js): the editor is hydrated from a
 * stored ProseMirror JSON string (`valueJson`) when present, else from
 * the plaintext mirror (`plainFallback`). On every change it calls
 * `onChange({ json, text })` — both empty ("") for an empty document.
 * The parent stores `json` in `description_json` and `text` in the
 * legacy `description` column (notifications/search keep reading the
 * plaintext mirror).
 *
 * Toolbar: a docked bar that arrives the first time the editor is
 * focused and then stays, quieter while you're elsewhere. It used to
 * leave again on blur — which meant that clicking the field under the
 * description moved that field 40px up while the mouse button was still
 * down, and the click missed. All buttons use onMouseDown+preventDefault
 * so they never blur the editable on iOS — see Toolbar.jsx.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { initialContentFrom, normalizeOutput, WORD_LIMIT } from "./richtext/content";
import Toolbar from "./richtext/Toolbar";
import { buildEditorExtensions, LINKIFY_ON_LOAD, linkifyExistingUrls } from "./richtext/extensions";
import LinkBubble from "./richtext/LinkBubble";
import { taskLinkStateKey } from "./richtext/taskLink";
import { looksLikeMarkdown } from "./richtext/pasteMarkdown";
// Static, but this whole module is lazy-loaded at both call sites, so
// marked rides the editor chunk and never enters the initial PWA bundle.
import { marked } from "marked";
import { cn } from "@/lib/utils";

/** How long the "over the word limit" note stays up. */
const LIMIT_NOTICE_MS = 4000;

/**
 * @param {object} props
 * @param {string | null} [props.valueJson]  stored ProseMirror JSON
 * @param {string | null} [props.plainFallback]  plaintext mirror, used when there's no JSON
 * @param {(out: { json: string, text: string }) => void} [props.onChange]
 * @param {boolean} [props.disabled]  read-only: not editable, no toolbar
 * @param {number} [props.wordLimit]
 * @param {boolean} [props.chromeless]  no box around the text (notes)
 * @param {string} [props.minHeight]
 * @param {"docked" | "external"} [props.toolbar]
 * @param {(focused: boolean) => void} [props.onFocusChange]
 * @param {string} [props.placeholder]  hint shown while the box is empty
 * @param {Map<string, string>} [props.taskStatusById]  taskId → status, for
 *   note↔task highlights. Omit entirely (task descriptions) and the taskLink
 *   machinery stays inert.
 * @param {(text: string, range: {from: number, to: number}) => void} [props.onMakeTask]
 * @param {(taskId: string) => void} [props.onOpenTask]
 * @param {(editor: any) => void} [props.onEditorReady]
 * @param {any[]} [props.extensions]  more for the editor (a note's "/" and "[["),
 *   read once, when it mounts
 * @param {{ follow?: (href: string) => boolean, nameOf?: (href: string) => string }} [props.links]
 *   how the link bar treats a link the app opens itself
 */
export default function RichDescriptionEditor({
  valueJson, plainFallback, onChange, disabled, wordLimit = WORD_LIMIT,
  taskStatusById, onMakeTask, onOpenTask, onEditorReady,
  chromeless = false, minHeight = "5rem",
  // "docked" renders the toolbar inside this component (task forms).
  // "external" hands focus state up so the host can place the toolbar
  // itself — Notes puts it above the title, like Apple Notes.
  toolbar = "docked", onFocusChange,
  placeholder = "Add details (optional)",
  extensions, links,
}) {
  // Hydrate once from the incoming props. We intentionally do NOT make
  // the editor a controlled mirror of valueJson on every keystroke
  // (that fights the cursor); the form re-keys the whole TaskForm on
  // open, so a fresh editor mounts per task.
  const initialRef = useRef(initialContentFrom(valueJson, plainFallback));
  // The ProseMirror plugin is built once when the editor is created, so it
  // closes over a ref rather than the prop — otherwise opening a task from
  // a note would call whatever handler existed on first render.
  const onOpenTaskRef = useRef(onOpenTask);
  onOpenTaskRef.current = onOpenTask;
  // Same reason: the editor's callbacks are bound once at creation.
  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;
  const [focused, setFocused] = useState(false);
  // Once true, stays true: the toolbar never un-mounts under the pointer.
  const [everFocused, setEverFocused] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Typing a link address moves focus into the link bar's input; that
  // isn't leaving the editor, so the toolbar must not drop away.
  const linkEditingRef = useRef(false);
  // Set when WordLimit refuses a change: { over, limit }. Cleared after a
  // few seconds; each refusal restarts the clock with the latest numbers.
  const [limitNotice, setLimitNotice] = useState(null);
  useEffect(() => {
    if (!limitNotice) return undefined;
    const timer = setTimeout(() => setLimitNotice(null), LIMIT_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [limitNotice]);

  const editor = useEditor({
    editable: !disabled,
    // TipTap v3 stopped re-rendering per transaction by default, which
    // silently froze everything in the toolbar that reads editor state:
    // the Bold/Italic/list active states never updated, and Make task
    // could never see a selection. Opt back in.
    shouldRerenderOnTransaction: true,
    extensions: [
      ...buildEditorExtensions({
        onOpenTask: (id) => onOpenTaskRef.current?.(id),
        placeholder,
        // The limit itself lives in WordLimit (extensions.js): every change
        // that would pass it — typed, pasted or dropped — is refused whole.
        wordLimit,
        onWordLimit: (info) => setLimitNotice({ ...info, at: Date.now() }),
      }),
      ...(extensions || []),
    ],
    content: initialRef.current,
    editorProps: {
      attributes: {
        // minHeight is baked in at creation — it never changes for a
        // given host (dialog vs full-page note), so this needs no reactivity.
        // A note is a page: roomier type, and its host sets the margins.
        // A description is a field: compact, padded like one.
        class: chromeless ? "tiptap-prose tiptap-page focus:outline-none" : "tiptap-prose focus:outline-none px-3 py-2",
        style: `min-height: ${minHeight}`,
      },
      handlePaste(view, event) {
        // Real HTML on the clipboard already round-trips through TipTap's
        // own parser, which does a better job than re-reading it as text.
        const clipboard = event?.clipboardData;
        if (!clipboard || clipboard.getData("text/html")) return false;

        const text = clipboard.getData("text/plain");
        if (!looksLikeMarkdown(text)) return false;

        try {
          const html = marked.parse(text, { async: false, gfm: true, breaks: true });
          if (typeof html !== "string" || !html.trim()) return false;
          // insertContent parses through the editor's SCHEMA, so anything
          // the schema doesn't define — script tags, images, raw HTML
          // passthrough — is dropped rather than trusted.
          editor?.commands.insertContent(html);
          return true;
        } catch {
          // Never lose a paste to a parser error; fall back to plain text.
          return false;
        }
      },
    },
    // Plain URLs already in the text become links as it opens. That's
    // not an edit, so it's kept out of onChange (no autosave on open).
    onCreate({ editor: created }) {
      linkifyExistingUrls(created);
    },
    onUpdate({ editor: updated, transaction }) {
      if (transaction?.getMeta(LINKIFY_ON_LOAD)) return;
      onChange?.(normalizeOutput({
        isEmpty: updated.isEmpty,
        json: updated.getJSON(),
        text: updated.getText(),
      }));
    },
    onFocus() { setFocused(true); setEverFocused(true); onFocusChangeRef.current?.(true); },
    onBlur() {
      // Defer so opening a picker (which momentarily blurs) doesn't flash
      // the toolbar closed; the picker sets pickerOpen synchronously.
      setTimeout(() => {
        if (linkEditingRef.current) return;
        setFocused(false);
        onFocusChangeRef.current?.(false);
      }, 0);
    },
  });

  useEffect(() => () => editor?.destroy(), [editor]);

  // `editable` above is only read when the editor is created; keep it in
  // step if the host flips `disabled` later. No update event: toggling
  // editability isn't an edit and mustn't trigger an autosave.
  useEffect(() => {
    if (editor && editor.isEditable === !!disabled) editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  // Push live task state into the decoration plugin. This dispatches a
  // META-ONLY transaction: docChanged stays false, so TipTap does not fire
  // onUpdate and the note is NOT re-saved. That matters — without it every
  // task status change anywhere in the app would rewrite every open note.
  const statusKey = useMemo(
    () => (taskStatusById ? [...taskStatusById.entries()].map(([k, v]) => k + ':' + v).sort().join(',') : ''),
    [taskStatusById]
  );
  useEffect(() => {
    if (!editor || !taskStatusById) return;
    editor.view.dispatch(editor.state.tr.setMeta(taskLinkStateKey, taskStatusById));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, statusKey]);

  // Hand the editor instance up so the page can read the selection, apply
  // the taskLink mark after a task is created, and restore the caret.
  useEffect(() => {
    if (editor) onEditorReady?.(editor);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  const active = !disabled && (focused || pickerOpen);
  const showToolbar = toolbar === "docked" && !disabled && (everFocused || pickerOpen);

  return (
    <div
      className={cn(
        "transition-colors",
        // Chromeless: the note IS the page, so no card around the words.
        chromeless
          ? "h-full"
          : cn(
              "rounded-lg border bg-surface-card dark:bg-night-sunken transition-[border-color,box-shadow]",
              // Focused, it takes the same ring every other field does.
              active
                ? "border-ink-900 ring-[3px] ring-ink-900/10 dark:border-sun-400 dark:ring-sun-400/20"
                : "border-border-strong"
            )
      )}
    >
      <EditorContent editor={editor} />
      {limitNotice && (
        <p
          role="status"
          data-testid="richtext-limit-notice"
          className={cn(
            "pb-1.5 text-[11px] font-medium text-red-600 dark:text-red-400",
            chromeless ? "sticky bottom-0 bg-surface-card py-1" : "px-3"
          )}
        >
          {limitNotice.over === 1
            ? `That's 1 word over the ${limitNotice.limit.toLocaleString()}-word limit.`
            : `That's ${limitNotice.over.toLocaleString()} words over the ${limitNotice.limit.toLocaleString()}-word limit.`}
        </p>
      )}
      {editor && (
        <LinkBubble
          editor={editor}
          follow={links?.follow}
          nameOf={links?.nameOf}
          onEditingChange={(editing) => {
            linkEditingRef.current = editing;
            if (editing) {
              setFocused(true);
              setEverFocused(true);
              onFocusChangeRef.current?.(true);
            }
          }}
        />
      )}
      {showToolbar && (
        <div
          data-richtext-toolbar
          // In a full-page note the body scrolls, so the toolbar sticks to
          // the bottom instead of drifting off with the text.
          className={cn(
            "transition-opacity",
            !active && "opacity-50 hover:opacity-100",
            chromeless && "sticky bottom-0 z-10 rounded-md border border-ink-200 bg-white dark:border-night-line-strong dark:bg-night-sunken"
          )}
        >
          <Toolbar
            editor={editor}
            onPickerOpenChange={setPickerOpen}
            wordLimit={wordLimit}
            onMakeTask={onMakeTask}
          />
        </div>
      )}
    </div>
  );
}
