// @ts-check
/**
 * @file The list that "/" and "[[" bring up (suggest.js), under the caret.
 * It never takes the focus: the words go on being typed, which narrows it.
 * Up and Down move, Enter or Tab picks, Escape puts it away.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { suggestKey } from "./suggest";
import { cn } from "@/lib/utils";

/**
 * @typedef {{ id: string, label: string, hint?: string, icon?: React.ComponentType<any>,
 *   run: (editor: any) => void }} Suggestion
 */

const LABELS = { blocks: "Put in", notes: "Link to a note" };
const GAP = 6;

/**
 * @param {{
 *   editor: any,
 *   items: (kind: "blocks" | "notes", query: string) => Suggestion[],
 * }} props
 */
export default function SuggestMenu({ editor, items }) {
  const [asking, setAsking] = useState(/** @type {import("./suggest").Asking | null} */ (null));
  const [active, setActive] = useState(0);
  const [at, setAt] = useState(/** @type {{ left: number, top: number } | null} */ (null));
  const listRef = useRef(/** @type {HTMLUListElement | null} */ (null));

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const look = () => setAsking(suggestKey.getState(editor.state) ?? null);
    const away = () => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(suggestKey, "close")); };
    look();
    editor.on("transaction", look);
    editor.on("blur", away);
    return () => {
      editor.off("transaction", look);
      editor.off("blur", away);
    };
  }, [editor]);

  const found = asking ? items(asking.kind, asking.query) : [];
  // "notes" stays up to say nothing matches; "/" with no match is just words.
  const open = Boolean(asking) && (found.length > 0 || asking?.kind === "notes");
  const lit = Math.min(active, Math.max(found.length - 1, 0));
  const about = asking ? `${asking.kind}:${asking.from}:${asking.query}` : "";
  useEffect(() => setActive(0), [about]);

  const close = () => editor.view.dispatch(editor.state.tr.setMeta(suggestKey, "close"));
  const pick = (/** @type {Suggestion} */ item) => {
    if (!asking) return;
    editor.chain().focus().deleteRange({ from: asking.from, to: asking.to }).run();
    item.run(editor);
  };

  const onKey = (/** @type {KeyboardEvent} */ event) => {
    if (!open || event.isComposing) return false;
    if (event.key === "Escape") {
      // Used up here, so it doesn't also leave the page's full view.
      event.preventDefault();
      close();
      return true;
    }
    if (!found.length) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      setActive((lit + (event.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
      return true;
    }
    if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) {
      pick(found[lit]);
      return true;
    }
    return false;
  };
  useEffect(() => {
    const storage = editor?.storage?.noteSuggest;
    if (!storage) return undefined;
    storage.onKey = onKey;
    return () => { if (storage.onKey === onKey) storage.onKey = null; };
  });

  // Under the caret, or over it where there is no room below.
  useLayoutEffect(() => {
    if (!open || !asking || editor.isDestroyed) return undefined;
    const place = () => {
      const list = listRef.current;
      let caret;
      try {
        caret = editor.view.coordsAtPos(asking.from);
      } catch {
        return;
      }
      const height = list?.offsetHeight || 0;
      const width = list?.offsetWidth || 240;
      // The keyboard covers the foot of the window on a phone.
      const foot = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
      const below = caret.bottom + GAP;
      const top = below + height > foot - GAP && caret.top - GAP - height > 0 ? caret.top - GAP - height : below;
      const left = Math.max(8, Math.min(caret.left, window.innerWidth - width - 8));
      setAt((was) => (was && was.left === left && was.top === top ? was : { left, top }));
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, asking, found.length, editor]);

  // The one lit is read out, though the focus stays in the words.
  useEffect(() => {
    const dom = editor?.isDestroyed ? null : editor?.view.dom;
    if (!dom || !open || !found[lit]) return undefined;
    dom.setAttribute("aria-controls", "note-suggest");
    dom.setAttribute("aria-activedescendant", `note-suggest-${found[lit].id}`);
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  });

  if (!open || !asking) return null;
  return createPortal(
    <ul
      ref={listRef}
      id="note-suggest"
      role="listbox"
      aria-label={LABELS[asking.kind]}
      data-testid="note-suggest"
      // A press here must not take the caret, or the list would close under it.
      onMouseDown={(e) => e.preventDefault()}
      style={at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: "hidden" }}
      className="fixed z-50 max-h-[18rem] w-60 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-border-hairline bg-popover p-1 text-popover-foreground shadow-pop"
    >
      {found.map((item, i) => {
        const Icon = item.icon;
        return (
          <li
            key={item.id}
            id={`note-suggest-${item.id}`}
            role="option"
            aria-selected={i === lit}
            // Only a pointer that moves lights a row: one resting where the list appears doesn't.
            onPointerMove={() => setActive(i)}
            onClick={() => pick(item)}
            className={cn(
              "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm [@media(pointer:coarse)]:min-h-11",
              i === lit && "bg-selected"
            )}
          >
            {Icon && <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-500 dark:text-ink-400" />}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.hint && <span className="shrink-0 text-[11px] text-ink-400 dark:text-ink-500">{item.hint}</span>}
          </li>
        );
      })}
      {!found.length && <li role="presentation" className="px-2.5 py-2 text-sm text-ink-500 dark:text-ink-400">No note by that name</li>}
    </ul>,
    document.body
  );
}
