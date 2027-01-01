// @ts-nocheck
/**
 * @file The link bar: a small bubble under a link while the caret is in
 * it, showing where the link really goes (whatever its text says) with
 * Open, Edit and Remove. The same bubble is the editor for adding a link,
 * opened by the toolbar's Link button or ⌘K (SafeLink.openLinkEditor).
 *
 * A plain click in a link only moves the caret, so link text stays
 * editable; opening is this bar's job (or ⌘/Ctrl-click). Buttons act on
 * mousedown with preventDefault, like the toolbar, so they never blur the
 * editable on iOS. Only the URL input takes focus.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BubbleMenu } from "@tiptap/react/menus";
import { ExternalLink, Link2, Pencil, Unlink } from "lucide-react";
import { LINK_BUBBLE_KEY } from "./extensions";
import { linkLabel, normalizeLinkInput, openLink, safeHref } from "./links";

function BarButton({ title, testid, onAction, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      data-testid={testid}
      onMouseDown={(e) => { e.preventDefault(); onAction(); }}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-600 hover:bg-selected dark:text-ink-300"
    >
      {children}
    </button>
  );
}

/**
 * @param {{
 *   editor: any,
 *   onEditingChange?: (editing: boolean) => void,
 *   follow?: (href: string) => boolean,   // a link the app opens itself: true when it has
 *   nameOf?: (href: string) => string,    // what to show instead of the address; "" for the address
 * }} props
 */
export default function LinkBubble({ editor, onEditingChange, follow, nameOf }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  // For onHide, which the bubble plugin may hold from an earlier render.
  const editingRef = useRef(false);

  const setEditingState = (next) => {
    editingRef.current = next;
    setEditing(next);
    onEditingChange?.(next);
  };

  // Clicking away mid-edit abandons the edit. Read through a ref so the
  // options object below never changes identity (see there).
  const onHideRef = useRef(null);
  onHideRef.current = () => {
    if (!editingRef.current) return;
    editor.storage.link.editorOpen = false;
    setEditingState(false);
  };

  // BubbleMenu re-dispatches its options whenever shouldShow or options
  // change identity, and this editor re-renders on every transaction — so
  // fresh objects per render loop forever. Both are built once.
  const bubbleProps = useMemo(
    () => ({
      shouldShow: ({ editor: ed }) => ed.isEditable && (ed.storage.link?.editorOpen || ed.isActive("link")),
      options: {
        placement: "bottom-start",
        offset: 6,
        flip: true,
        shift: { padding: 8 },
        onHide: () => onHideRef.current?.(),
      },
    }),
    []
  );

  const inLink = editor.isActive("link");
  const href = safeHref(editor.getAttributes("link").href);

  // Re-place the bar once its contents change. The bubble plugin positions
  // it as it opens — often before React has filled it in — so it was
  // measured narrow and then grew rightwards off a phone's screen. A
  // layout effect runs right after React writes the new contents.
  useLayoutEffect(() => {
    if (editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(LINK_BUBBLE_KEY, "updatePosition"));
  }, [editor, inLink, href, editing, error]);

  const startEditing = () => {
    const { from, to, empty } = editor.state.selection;
    const selected = empty ? "" : editor.state.doc.textBetween(from, to, " ").trim();
    // Editing an existing link starts from its address; a selection that
    // is itself an address starts from that; otherwise start empty.
    setDraft(inLink ? href || "" : normalizeLinkInput(selected) ? selected : "");
    setError("");
    setEditingState(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const close = ({ refocus = true } = {}) => {
    editor.storage.link.editorOpen = false;
    setEditingState(false);
    setError("");
    if (refocus) editor.chain().focus().run();
    // With the caret outside any link there's nothing left to show.
    if (!editor.isActive("link")) editor.view.dispatch(editor.state.tr.setMeta(LINK_BUBBLE_KEY, "hide"));
  };

  // Toolbar button / ⌘K flag an open request through the extension's
  // storage; this re-renders on every transaction, so it sees it at once.
  useEffect(() => {
    if (editor.storage.link?.editorOpen && !editing) startEditing();
  });

  const save = () => {
    const next = normalizeLinkInput(draft);
    if (!next) {
      setError("Enter a web address or an email.");
      return;
    }
    const chain = editor.chain().focus();
    if (editor.isActive("link")) {
      chain.extendMarkRange("link").setLink({ href: next });
    } else if (editor.state.selection.empty) {
      // Nothing selected: the address itself becomes the link text. Unset
      // the stored mark after, or the next word typed would join the link.
      chain
        .insertContent({ type: "text", text: draft.trim(), marks: [{ type: "link", attrs: { href: next } }] })
        .unsetMark("link");
    } else {
      chain.setLink({ href: next });
    }
    chain.run();
    close({ refocus: false });
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    close({ refocus: false });
  };

  return (
    <BubbleMenu
      editor={editor}
      pluginKey={LINK_BUBBLE_KEY}
      updateDelay={0}
      shouldShow={bubbleProps.shouldShow}
      options={bubbleProps.options}
      className="z-50"
      data-testid="richtext-link-bubble"
    >
      <div className="flex max-w-[calc(100vw-2rem)] items-center gap-0.5 rounded-lg border border-border-hairline bg-popover p-1 shadow-pop">
        {editing ? (
          <form
            // Tells a dialog around the editor that Escape here is ours.
            data-own-escape=""
            className="flex items-center gap-1"
            onSubmit={(e) => { e.preventDefault(); save(); }}
          >
            <Link2 className="ml-1 h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" />
            <div className="flex flex-col">
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setError(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
                }}
                placeholder="Paste or type a link"
                aria-label="Link address"
                data-testid="richtext-link-input"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                // 16px on phones so iOS doesn't zoom on focus.
                className="h-7 w-56 max-w-[60vw] rounded-md border border-border-strong bg-surface-card px-2 text-base text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-ink-900 focus:ring-[3px] focus:ring-ink-900/10 dark:bg-night-sunken dark:focus:border-sun-400 dark:focus:ring-sun-400/20 md:text-sm"
              />
              {error && <span className="px-1 pt-0.5 text-[11px] text-red-600 dark:text-red-400">{error}</span>}
            </div>
            <button
              type="submit"
              data-testid="richtext-link-save"
              className="h-7 shrink-0 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-[var(--primary-hover)]"
            >
              Save
            </button>
          </form>
        ) : (
          href && (
            <>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                title={href}
                data-testid="richtext-link-label"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => { if (!(e.metaKey || e.ctrlKey) && follow?.(href)) e.preventDefault(); }}
                className="max-w-[14rem] truncate px-1.5 text-xs font-medium text-ink-900 underline decoration-sun-600 decoration-[1.5px] underline-offset-2 dark:text-ink-100 dark:decoration-sun-400"
              >
                {nameOf?.(href) || linkLabel(href)}
              </a>
              <BarButton title="Open link" testid="richtext-link-open" onAction={() => { if (!follow?.(href)) openLink(href); }}>
                <ExternalLink className="h-3.5 w-3.5" />
              </BarButton>
              <BarButton title="Edit link" testid="richtext-link-edit" onAction={startEditing}>
                <Pencil className="h-3.5 w-3.5" />
              </BarButton>
              <BarButton title="Remove link" testid="richtext-link-remove" onAction={remove}>
                <Unlink className="h-3.5 w-3.5" />
              </BarButton>
            </>
          )
        )}
      </div>
    </BubbleMenu>
  );
}
