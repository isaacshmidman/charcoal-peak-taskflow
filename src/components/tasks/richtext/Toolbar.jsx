// @ts-nocheck
/**
 * @file Docked formatting toolbar for RichDescriptionEditor. Receives
 * the TipTap `editor` instance, and is shown/hidden by the parent based
 * on editor focus.
 *
 * iOS hardening: every control fires on `onMouseDown` with
 * `preventDefault()` so tapping a button never blurs the editable
 * (keeps the selection + keyboard up). The same goes for the menus
 * (style/colour/highlight/font/lists): they float above the page in a
 * portal, so the scrolling body of a form can't cut them off, and they
 * never take focus. The parent keeps the toolbar visible while one is
 * open (`onPickerOpenChange(true)`).
 *
 * With a mouse the bar wraps onto a second line when it has to. On a
 * touch screen it stays one line and scrolls sideways, the way a phone's
 * own format bar does — two lines of buttons over a keyboard leave no
 * room for the words.
 *
 * A note on a phone asks for `phone` instead: five buttons a thumb can't
 * miss (text style, bold, list, checklist, More), and everything else named
 * in the panel More opens.
 */
import { useEffect, useReducer, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Baseline,
  Highlighter,
  Type,
  ListChecks,
  ListPlus,
  List as ListIcon,
  Indent,
  Outdent,
  ChevronDown,
  Undo2,
  Redo2,
  Heading,
  RemoveFormatting,
  Link2,
  Ellipsis,
  ListOrdered,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { isMacLike } from "@/lib/shortcuts";

// 10 readable text colors (Tailwind ~500). "Default" clears the mark.
const TEXT_COLORS = [
  { label: "Red", hex: "#ef4444" },
  { label: "Orange", hex: "#f97316" },
  { label: "Amber", hex: "#f59e0b" },
  { label: "Green", hex: "#22c55e" },
  { label: "Teal", hex: "#14b8a6" },
  { label: "Blue", hex: "#3b82f6" },
  { label: "Indigo", hex: "#6366f1" },
  { label: "Violet", hex: "#8b5cf6" },
  { label: "Pink", hex: "#ec4899" },
  { label: "Slate", hex: "#64748b" },
];

// 5 pastel highlight colors. "None" clears.
// Yellow is deliberately ABSENT: the reserved --brand-yellow means "a task
// exists for this span" (richtext/taskLink.js), so a hand-made yellow would
// be indistinguishable from a real task link. Purple took its slot, and a
// boot migration rewrote the pale yellow this used to offer.
const HIGHLIGHTS = [
  { label: "Purple", hex: "#e9d5ff" },
  { label: "Green", hex: "#bbf7d0" },
  { label: "Blue", hex: "#bfdbfe" },
  { label: "Pink", hex: "#fbcfe8" },
  { label: "Orange", hex: "#fed7aa" },
];

// The journal's own handwriting, then 10 web-safe / system font stacks. "Default" clears.
const FONTS = [
  { label: "Default", stack: "" },
  { label: "Handwriting", stack: 'Kalam, "Segoe Print", cursive' },
  { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  { label: "Helvetica", stack: "Helvetica, Arial, sans-serif" },
  { label: "Georgia", stack: "Georgia, serif" },
  { label: "Times New Roman", stack: '"Times New Roman", Times, serif' },
  { label: "Courier New", stack: '"Courier New", Courier, monospace' },
  { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  { label: "Trebuchet MS", stack: '"Trebuchet MS", Tahoma, sans-serif' },
  { label: "Garamond", stack: 'Garamond, "Times New Roman", serif' },
  { label: "System UI", stack: "system-ui, sans-serif" },
  { label: "Monospace", stack: "ui-monospace, SFMono-Regular, monospace" },
];

// Block styles. These were reachable only by typing markdown ("# ",
// "> ", "```"), which nobody discovers by accident. Each preview is drawn
// in roughly the style it applies.
const TEXT_STYLES = [
  { key: "paragraph", label: "Normal text", className: "text-xs" },
  { key: "h1", label: "Heading 1", level: 1, className: "text-base font-semibold" },
  { key: "h2", label: "Heading 2", level: 2, className: "text-sm font-semibold" },
  { key: "h3", label: "Heading 3", level: 3, className: "text-xs font-semibold" },
  { key: "quote", label: "Quote", className: "text-xs italic text-ink-500 dark:text-ink-400" },
  { key: "code", label: "Code block", className: "text-xs font-mono" },
];

// Marks "Clear formatting" removes. Deliberately a list, not
// unsetAllMarks(): that would also strip taskLink and silently cut a note
// span loose from the task made out of it.
const CLEARABLE_MARKS = ["bold", "italic", "underline", "strike", "code", "textStyle", "highlight"];

// List marker options. Each applies the right list + style attr.
const LIST_OPTIONS = [
  { key: "task", label: "Checklist", glyph: "☑" },
  { key: "disc", label: "Bullet •", glyph: "•" },
  { key: "circle", label: "Bullet ○", glyph: "○" },
  { key: "dash", label: "Bullet –", glyph: "–" },
  { key: "decimal", label: "Numbers 1.", glyph: "1." },
  { key: "lower-alpha", label: "Letters a.", glyph: "a." },
  { key: "upper-roman", label: "Roman I.", glyph: "I." },
];

/** A toolbar icon button. Uses onMouseDown+preventDefault for iOS focus. */
function TBtn({ active, disabled, onAction, title, children, testid, className }) {
  // Where the finger went down, to tell a tap from a swipe along the bar.
  const touchStart = useRef(null);
  return (
    <button
      type="button"
      data-testid={testid}
      title={title}
      aria-label={title}
      aria-pressed={!!active}
      disabled={disabled}
      onMouseDown={(e) => { e.preventDefault(); if (!disabled) onAction(); }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        touchStart.current = null;
        const t = e.changedTouches?.[0];
        // Scrolling the bar and lifting the finger over a button isn't a
        // press. (No start point = a synthetic event: treat it as a tap.)
        if (start && t && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) return;
        e.preventDefault();
        if (!disabled) onAction();
      }}
      className={cn(
        "inline-flex items-center justify-center h-7 min-w-7 px-1 rounded-md transition-colors shrink-0",
        // On is a quiet press, not a block of the primary colour: several
        // can be on at once, and in the dark the primary is bright yellow.
        active
          ? "bg-ink-900/10 text-ink-900 dark:bg-white/15 dark:text-ink-50"
          : "text-ink-600 dark:text-ink-300 hover:bg-selected",
        disabled && "opacity-40 cursor-not-allowed",
        className
      )}
    >
      {children}
    </button>
  );
}

/**
 * A menu that opens from a toolbar button. It floats in a portal and
 * moves itself to stay on screen, so it is never cut off by the box it
 * sits in. Nothing in it takes focus: the caret stays in the text.
 */
function Picker({ icon: Icon, title, open, setOpen, onOpenChange, children, openUp = true, testid, big = false }) {
  const triggerRef = useRef(null);
  const change = (next) => { setOpen(next); onOpenChange?.(next); };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverAnchor asChild>
        <button
          ref={triggerRef}
          type="button"
          title={title}
          aria-label={title}
          aria-haspopup="menu"
          aria-expanded={open}
          data-testid={testid}
          onMouseDown={(e) => { e.preventDefault(); change(!open); }}
          className={cn(
            "inline-flex shrink-0 items-center gap-0.5 h-7 px-1.5 rounded-md text-ink-600 dark:text-ink-300 transition-colors",
            open ? "bg-selected" : "hover:bg-selected",
            big && "h-11 min-w-12 justify-center rounded-lg"
          )}
        >
          <Icon className={big ? "w-5 h-5" : "w-4 h-4"} />
          {!big && <ChevronDown className="w-3 h-3" />}
        </button>
      </PopoverAnchor>
      <PopoverContent
        // A bar docked under the editor opens upward; one pinned above the
        // note opens downward. Either flips if there isn't room.
        side={openUp ? "top" : "bottom"}
        align="start"
        collisionPadding={8}
        data-richtext-toolbar
        className="w-auto rounded-lg p-1.5"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        // The button toggles the menu itself; without this, pressing it
        // while open would close the menu and at once open it again.
        onInteractOutside={(e) => { if (triggerRef.current?.contains(e.target)) e.preventDefault(); }}
        // A press in the menu's padding must not take the caret either.
        onMouseDown={(e) => e.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** One thing in the phone's More panel: its picture and its name. */
function MoreItem({ icon: Icon, label, active, disabled, onAction, testid }) {
  return (
    <button
      type="button"
      data-testid={testid}
      aria-pressed={active === undefined ? undefined : !!active}
      disabled={disabled}
      onMouseDown={(e) => { e.preventDefault(); if (!disabled) onAction(); }}
      className={cn(
        "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] text-ink-700 dark:text-ink-200",
        active ? "bg-ink-900/10 dark:bg-white/15" : "hover:bg-selected",
        disabled && "opacity-40"
      )}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

export default function Toolbar({ editor, onPickerOpenChange, wordLimit = 500, onMakeTask, placement = "docked", sayLeft = false, phone = false }) {
  // Everything below reads live editor state (active marks, the selection
  // for Make task, undo availability), so the bar re-renders on every
  // editor transaction itself. It used to rely on its host re-rendering —
  // true for the docked bar inside RichDescriptionEditor, but not for the
  // Notes bar, which sits outside it: selecting text there left Make task
  // disabled and the Bold/Italic states stale.
  const [, rerender] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!editor) return undefined;
    editor.on("transaction", rerender);
    return () => editor.off("transaction", rerender);
  }, [editor]);

  const [colorOpen, setColorOpen] = useState(false);
  const [hlOpen, setHlOpen] = useState(false);
  const [fontOpen, setFontOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  if (!editor) return null;

  const apply = (fn) => { fn(); };

  // Whichever picker is open keeps the toolbar alive (parent reads this).
  const anyPickerOpen = (next) => onPickerOpenChange?.(next);
  // A choice closes its picker, the way every other menu in the app
  // behaves. The editor keeps focus (mousedown never blurred it), so the
  // toolbar stays up.
  const pick = (setOpen, fn) => { fn(); setOpen(false); anyPickerOpen(false); };

  const setTextStyle = (key) => {
    const chain = editor.chain().focus();
    const inQuote = editor.isActive("blockquote");
    if (key === "paragraph") {
      chain.setParagraph();
      if (inQuote) chain.lift("blockquote");
    } else if (key === "quote") {
      chain.setParagraph();
      if (!inQuote) chain.setBlockquote();
    } else if (key === "code") {
      chain.setCodeBlock();
    } else {
      const level = TEXT_STYLES.find((t) => t.key === key)?.level;
      chain.setHeading({ level });
    }
    chain.run();
  };

  const clearFormatting = () => {
    const chain = editor.chain().focus();
    for (const mark of CLEARABLE_MARKS) chain.unsetMark(mark);
    // Headings and code blocks back to body text, out of any quote. Lists
    // stay: they're structure, not formatting.
    chain.setParagraph();
    if (editor.isActive("blockquote")) chain.lift("blockquote");
    chain.run();
  };

  const headingLevel = [1, 2, 3].find((level) => editor.isActive("heading", { level }));
  const activeStyle =
    editor.isActive("codeBlock") ? "code"
      : editor.isActive("blockquote") ? "quote"
        : headingLevel ? `h${headingLevel}`
          : "paragraph";

  const setListType = (key) => {
    const chain = editor.chain().focus();
    if (key === "task") {
      chain.toggleTaskList().run();
      return;
    }
    if (key === "disc" || key === "circle" || key === "dash") {
      // Ensure we're in a bullet list, then set the marker style.
      if (!editor.isActive("bulletList")) chain.toggleBulletList().run();
      editor.chain().focus().updateAttributes("bulletList", { listStyleType: key }).run();
      return;
    }
    // ordered variants
    if (!editor.isActive("orderedList")) chain.toggleOrderedList().run();
    editor.chain().focus().updateAttributes("orderedList", { listStyleType: key }).run();
  };

  const indent = () => {
    if (editor.isActive("listItem")) editor.chain().focus().sinkListItem("listItem").run();
    else if (editor.isActive("taskItem")) editor.chain().focus().sinkListItem("taskItem").run();
    else editor.chain().focus().indentParagraph().run();
  };
  const outdent = () => {
    if (editor.isActive("listItem")) editor.chain().focus().liftListItem("listItem").run();
    else if (editor.isActive("taskItem")) editor.chain().focus().liftListItem("taskItem").run();
    else editor.chain().focus().outdentParagraph().run();
  };

  const words = editor.storage.characterCount?.words?.() ?? 0;
  // The selection IS the task title, so Make task stays disabled until
  // there is one. Safe to read during render: the toolbar already
  // re-renders per transaction (every editor.isActive() call below relies
  // on that), so this tracks the caret live.
  const hasSelection = editor.state.selection.to > editor.state.selection.from;
  const makeTask = () => {
    const { from, to } = editor.state.selection;
    const text = editor.state.doc.textBetween(from, to, " ").trim();
    if (text) onMakeTask(text, { from, to });
  };
  const closeMore = (fn) => pick(setMoreOpen, fn);

  // A note's room is large: where asked (`sayLeft`), nothing is counted until
  // four fifths of it is used, and then it is what is left, warm near the end.
  // Once full, the note says so itself (notes/NoteCanvas.jsx).
  const showLeft = sayLeft && words >= wordLimit * 0.8 && words < wordLimit;
  const nearlyFull = sayLeft && words >= wordLimit * 0.9;
  const counter = (!sayLeft || showLeft) && (
    <span
      data-testid="richtext-words"
      data-print-hide
      className={cn(
        "shrink-0 px-1 text-[11px] leading-7 tabular-nums",
        nearlyFull ? "font-semibold text-sun-700 dark:text-sun-300"
          : words >= wordLimit ? "text-red-500 dark:text-red-400 font-semibold" : "text-ink-400 dark:text-ink-500"
      )}
    >
      {showLeft ? `${Math.max(0, wordLimit - words).toLocaleString()} words left` : `${words}/${wordLimit}`}
    </span>
  );

  const styleMenu = (
    <div className="w-40">
      {TEXT_STYLES.map((t) => (
        <button
          key={t.key}
          type="button"
          data-testid={`richtext-style-${t.key}`}
          onMouseDown={(e) => { e.preventDefault(); pick(setStyleOpen, () => setTextStyle(t.key)); }}
          className={cn(
            "w-full text-left px-2 py-1.5 rounded text-ink-700 dark:text-ink-200 hover:bg-selected",
            phone && "min-h-11",
            activeStyle === t.key && "bg-selected"
          )}
        >
          <span className={t.className}>{t.label}</span>
        </button>
      ))}
      <div className="my-1 h-px bg-[var(--border-hairline)]" />
      <button
        type="button"
        data-testid="richtext-clear-formatting"
        onMouseDown={(e) => { e.preventDefault(); pick(setStyleOpen, clearFormatting); }}
        className={cn("w-full flex items-center gap-2 text-left text-xs px-2 py-1.5 rounded text-ink-700 dark:text-ink-200 hover:bg-selected", phone && "min-h-11")}
      >
        <RemoveFormatting className="w-3.5 h-3.5 text-ink-500 dark:text-ink-400" />
        Clear formatting
      </button>
    </div>
  );

  // The swatches and the fonts: in their own menus, or in the phone's More.
  const swatch = phone ? "h-9 w-9" : "w-6 h-6";
  const none = cn("mt-1.5 w-full text-[11px] text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 py-1 rounded hover:bg-selected", phone && "min-h-10");
  const colors = (close) => (
    <>
      <div className={cn("grid grid-cols-5 gap-1", phone ? "justify-items-center" : "w-[150px]")}>
        {TEXT_COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={c.label}
            aria-label={`${c.label} text`}
            onMouseDown={(e) => { e.preventDefault(); close(() => editor.chain().focus().setColor(c.hex).run()); }}
            className={cn("rounded-full border border-ink-200 dark:border-night-line-strong", swatch)}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>
      <button type="button" onMouseDown={(e) => { e.preventDefault(); close(() => editor.chain().focus().unsetColor().run()); }} className={none}>
        Default color
      </button>
    </>
  );
  const highlights = (close) => (
    <>
      <div className={cn("flex gap-1", phone && "justify-around")}>
        {HIGHLIGHTS.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={c.label}
            aria-label={`${c.label} highlight`}
            onMouseDown={(e) => { e.preventDefault(); close(() => editor.chain().focus().toggleHighlight({ color: c.hex }).run()); }}
            className={cn("rounded border border-ink-200 dark:border-night-line-strong", swatch)}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>
      <button type="button" onMouseDown={(e) => { e.preventDefault(); close(() => editor.chain().focus().unsetHighlight().run()); }} className={none}>
        No highlight
      </button>
    </>
  );
  const fonts = (close) =>
    FONTS.map((f) => (
      <button
        key={f.label}
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          close(() => {
            if (f.stack) editor.chain().focus().setFontFamily(f.stack).run();
            else editor.chain().focus().unsetFontFamily().run();
          });
        }}
        className={cn("w-full text-left text-xs px-2 py-1.5 rounded text-ink-700 dark:text-ink-200 hover:bg-selected", phone && "min-h-11")}
        style={{ fontFamily: f.stack || undefined }}
      >
        {f.label}
      </button>
    ));

  if (phone) {
    const big = "h-11 min-w-12 rounded-lg";
    const heading = "px-1 pb-1 pt-3 text-[11px] font-medium text-ink-500 dark:text-ink-400";
    return (
      <div className="px-2 py-1">
        {showLeft && <p className="text-right">{counter}</p>}
        <div className="flex items-center justify-between" data-testid="richtext-toolbar-row">
          <Picker big icon={Heading} title="Text style" testid="richtext-style" open={styleOpen} setOpen={setStyleOpen} onOpenChange={anyPickerOpen}>
            {styleMenu}
          </Picker>
          <TBtn className={big} title="Bold" active={editor.isActive("bold")} onAction={() => editor.chain().focus().toggleBold().run()}>
            <Bold className="h-5 w-5" />
          </TBtn>
          <TBtn className={big} title="List" testid="richtext-list" active={editor.isActive("bulletList") || editor.isActive("orderedList")} onAction={() => (editor.isActive("orderedList") ? editor.chain().focus().toggleOrderedList() : editor.chain().focus().toggleBulletList()).run()}>
            <ListIcon className="h-5 w-5" />
          </TBtn>
          <TBtn className={big} title="Checklist" active={editor.isActive("taskList")} onAction={() => editor.chain().focus().toggleTaskList().run()}>
            <ListChecks className="h-5 w-5" />
          </TBtn>
          <Picker big icon={Ellipsis} title="More ways to write" testid="richtext-more" open={moreOpen} setOpen={setMoreOpen} onOpenChange={anyPickerOpen}>
            <div className="max-h-[min(22rem,var(--radix-popover-content-available-height))] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain" data-testid="richtext-more-panel">
              <div className="grid grid-cols-3 gap-1">
                <MoreItem icon={Undo2} label="Undo" testid="richtext-undo" disabled={!editor.can().undo()} onAction={() => editor.chain().focus().undo().run()} />
                <MoreItem icon={Redo2} label="Redo" testid="richtext-redo" disabled={!editor.can().redo()} onAction={() => editor.chain().focus().redo().run()} />
                {onMakeTask && <MoreItem icon={ListPlus} label="Make task" testid="richtext-make-task" disabled={!hasSelection} onAction={() => closeMore(makeTask)} />}
                <MoreItem icon={Italic} label="Italic" active={editor.isActive("italic")} onAction={() => closeMore(() => editor.chain().focus().toggleItalic().run())} />
                <MoreItem icon={UnderlineIcon} label="Underline" active={editor.isActive("underline")} onAction={() => closeMore(() => editor.chain().focus().toggleUnderline().run())} />
                <MoreItem icon={Strikethrough} label="Strikethrough" active={editor.isActive("strike")} onAction={() => closeMore(() => editor.chain().focus().toggleStrike().run())} />
                <MoreItem icon={Link2} label="Link" testid="richtext-link" onAction={() => closeMore(() => editor.commands.openLinkEditor())} />
                <MoreItem icon={ListOrdered} label="Numbers" active={editor.isActive("orderedList")} onAction={() => closeMore(() => editor.chain().focus().toggleOrderedList().run())} />
                <MoreItem icon={Indent} label="Indent" onAction={indent} />
                <MoreItem icon={Outdent} label="Outdent" onAction={outdent} />
              </div>
              <p className={heading}>Text color</p>
              {colors(closeMore)}
              <p className={heading}>Highlight</p>
              {highlights(closeMore)}
              <p className={heading}>Font</p>
              {fonts(closeMore)}
            </div>
          </Picker>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex items-end gap-1 px-1.5 py-1",
      placement === "docked"
        // Docked under the editor: only a top rule. No fill of its own, so
        // there is nothing to square off the box's rounded corners.
        ? "border-t border-border-hairline"
        : placement === "flush"
          // Docked to a pane edge: the wrapper draws the rule, so this
          // adds no border or radius that could double up on it.
          ? ""
          // Standalone bar: its own rounded box.
          : "rounded-lg border border-border-hairline"
    )}>
      <div className="richtext-toolbar-row flex min-w-0 flex-1 flex-wrap items-center gap-0.5" data-testid="richtext-toolbar-row">
      {/* Undo/redo. Cmd+Z covers a keyboard; a phone has nothing else. */}
      <TBtn title="Undo" testid="richtext-undo" disabled={!editor.can().undo()} onAction={() => editor.chain().focus().undo().run()}>
        <Undo2 className="w-4 h-4" />
      </TBtn>
      <TBtn title="Redo" testid="richtext-redo" disabled={!editor.can().redo()} onAction={() => editor.chain().focus().redo().run()}>
        <Redo2 className="w-4 h-4" />
      </TBtn>

      <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />

      {/* Text style */}
      <Picker icon={Heading} title="Text style" testid="richtext-style" open={styleOpen} setOpen={setStyleOpen} onOpenChange={anyPickerOpen} openUp={placement !== "standalone"}>
        {styleMenu}
      </Picker>

      <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />

      <TBtn title="Bold" active={editor.isActive("bold")} onAction={() => apply(() => editor.chain().focus().toggleBold().run())}>
        <Bold className="w-4 h-4" />
      </TBtn>
      <TBtn title="Italic" active={editor.isActive("italic")} onAction={() => apply(() => editor.chain().focus().toggleItalic().run())}>
        <Italic className="w-4 h-4" />
      </TBtn>
      <TBtn title="Underline" active={editor.isActive("underline")} onAction={() => apply(() => editor.chain().focus().toggleUnderline().run())}>
        <UnderlineIcon className="w-4 h-4" />
      </TBtn>
      <TBtn title="Strikethrough" active={editor.isActive("strike")} onAction={() => apply(() => editor.chain().focus().toggleStrike().run())}>
        <Strikethrough className="w-4 h-4" />
      </TBtn>
      {/* Opens the link bar's editor at the selection (LinkBubble.jsx). */}
      <TBtn
        title={`Link (${isMacLike() ? "⌘" : "Ctrl"}K)`}
        testid="richtext-link"
        active={editor.isActive("link")}
        onAction={() => editor.commands.openLinkEditor()}
      >
        <Link2 className="w-4 h-4" />
      </TBtn>

      <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />

      {/* Text color */}
      <Picker icon={Baseline} title="Text color" open={colorOpen} setOpen={setColorOpen} onOpenChange={anyPickerOpen} openUp={placement !== "standalone"}>
        {colors((fn) => pick(setColorOpen, fn))}
      </Picker>

      {/* Highlight */}
      <Picker icon={Highlighter} title="Highlight" open={hlOpen} setOpen={setHlOpen} onOpenChange={anyPickerOpen} openUp={placement !== "standalone"}>
        {highlights((fn) => pick(setHlOpen, fn))}
      </Picker>

      {/* Font */}
      <Picker icon={Type} title="Font" open={fontOpen} setOpen={setFontOpen} onOpenChange={anyPickerOpen} openUp={placement !== "standalone"}>
        <div className="w-44 max-h-56 overflow-y-auto">{fonts((fn) => pick(setFontOpen, fn))}</div>
      </Picker>

      <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />

      {/* Lists */}
      <Picker icon={ListIcon} title="Lists" open={listOpen} setOpen={setListOpen} onOpenChange={anyPickerOpen} openUp={placement !== "standalone"}>
        <div className="w-40">
          {LIST_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); pick(setListOpen, () => setListType(o.key)); }}
              className="w-full flex items-center gap-2 text-left text-xs px-2 py-1.5 rounded text-ink-700 dark:text-ink-200 hover:bg-selected"
            >
              <span className="w-5 text-center text-ink-500 dark:text-ink-400">{o.glyph}</span>
              {o.label}
            </button>
          ))}
        </div>
      </Picker>
      <TBtn title="Checklist" active={editor.isActive("taskList")} onAction={() => editor.chain().focus().toggleTaskList().run()}>
        <ListChecks className="w-4 h-4" />
      </TBtn>

      <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />

      <TBtn title="Decrease indent" onAction={outdent}>
        <Outdent className="w-4 h-4" />
      </TBtn>
      <TBtn title="Increase indent" onAction={indent}>
        <Indent className="w-4 h-4" />
      </TBtn>

      {/* Make task — only mounted by hosts that support it (notes), and
          only usable with text selected, since the selection IS the task
          title. Same onMouseDown+preventDefault rule as every other
          control here, so it never blurs the editable on iOS. */}
      {onMakeTask && (
        <>
          <span className="w-px h-4 bg-[var(--border-hairline)] mx-1 shrink-0" />
          <TBtn
            title={hasSelection ? "Make task from selection" : "Select text to make a task"}
            disabled={!hasSelection}
            testid="richtext-make-task"
            onAction={makeTask}
          >
            <ListPlus className="w-4 h-4" />
          </TBtn>
        </>
      )}

      </div>

      {/* Word counter — outside the row, so it stays put while the row scrolls. */}
      {counter}
    </div>
  );
}
