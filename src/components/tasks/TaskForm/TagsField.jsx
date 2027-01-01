// @ts-nocheck
/**
 * @file The Tags row: one box that holds the chosen tags and the caret.
 *
 * Type to filter the saved tags or to make a new one; Enter, Tab or a comma
 * adds it. Backspace in an empty box marks the last one and a second takes
 * it off. The list of suggestions starts with the tags used last; it
 * floats, so the form's scrolling body never cuts it off.
 */
import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { afterPress } from "@/lib/afterPress";
import { sameTag } from "@/lib/task-form-words";
import { cn } from "@/lib/utils";

/** How many suggestions show at once; the rest are found by typing. */
const SHOWN = 8;

/**
 * `lastUsed`: when each tag was last on a task that changed, as ISO stamps.
 * `first`: the tags of an earlier task with nearly these words, offered first.
 */
export default function TagsField({ form, setForm, savedTags, lastUsed = {}, first = [] }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  // Escape hides the list until the next keystroke, without closing the form.
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  // Enter picks from the list only once the arrows have been used (or something typed).
  const [arrowed, setArrowed] = useState(false);
  // The tag one more Backspace would take off.
  const [marked, setMarked] = useState(false);
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const tags = form.tags || [];

  const typed = text.trim();
  const rank = (name) => { const at = first.indexOf(name); return at < 0 ? first.length : at; };
  const found = savedTags
    .map((tag) => tag.name)
    .filter((name) => !tags.includes(name))
    .filter((name) => !typed || name.toLowerCase().includes(typed.toLowerCase()))
    // Sorting keeps the saved order (by name) among equals.
    .sort((a, b) => rank(a) - rank(b) || (lastUsed[b] || "").localeCompare(lastUsed[a] || ""));
  const matches = found.slice(0, SHOWN);
  const more = found.length - matches.length;
  const isNew =
    !!typed &&
    !tags.some((tag) => tag.toLowerCase() === typed.toLowerCase()) &&
    !savedTags.some((tag) => tag.name.toLowerCase() === typed.toLowerCase());
  // What the list offers, in order: saved tags that match, then "make a new one".
  const options = [...matches.map((name) => ({ name, create: false })), ...(isNew ? [{ name: typed, create: true }] : [])];
  const open = focused && !dismissed && options.length > 0;
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0));

  const add = (name) => {
    const wanted = String(name || "").trim();
    if (wanted) {
      setForm((f) => {
        const tag = sameTag(wanted, [...(f.tags || []), ...savedTags.map((t) => t.name)]);
        return (f.tags || []).includes(tag) ? f : { ...f, tags: [...(f.tags || []), tag] };
      });
    }
    setText("");
    setActive(0);
    setArrowed(false);
  };
  const remove = (tag) => setForm((f) => ({ ...f, tags: (f.tags || []).filter((t) => t !== tag) }));

  const onKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key !== "Backspace") setMarked(false);
    const takes = e.key === "Enter" || (e.key === "Tab" && !e.shiftKey);
    if (takes || e.key === ",") {
      // With nothing typed and nothing arrowed to, there is nothing to take:
      // Tab moves on, and Enter does nothing here (Mod+Enter still reaches
      // the form).
      if (!typed && !(open && arrowed && takes)) {
        if (e.key === ",") e.preventDefault();
        return;
      }
      e.preventDefault();
      // Stop the dialog's Mod+Enter / title-Enter handlers seeing it.
      e.stopPropagation();
      // A saved tag that matches exactly wins over the highlighted row,
      // so typing a whole tag and pressing Enter always adds THAT tag.
      const exact = found.find((name) => name.toLowerCase() === typed.toLowerCase());
      if (e.key === ",") add(exact || typed);
      else add(exact || (open ? options[activeIndex]?.name : typed));
    } else if (e.key === "Backspace" && !text && tags.length) {
      if (marked) remove(tags[tags.length - 1]);
      setMarked(!marked);
    } else if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      // The first press points at the first row; only then does it move on.
      setActive((i) => (arrowed || typed ? (Math.min(i, options.length - 1) + 1) % options.length : 0));
      setArrowed(true);
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      setActive((i) => (Math.min(i, options.length - 1) - 1 + options.length) % options.length);
      setArrowed(true);
    }
  };

  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) setDismissed(true); }}>
      <PopoverAnchor asChild>
        <div
          ref={boxRef}
          // Clicking the padding focuses the input, like any text box.
          onMouseDown={(e) => { if (e.target === boxRef.current) { e.preventDefault(); inputRef.current?.focus(); } }}
          className={cn(
            "flex min-h-9 min-w-0 cursor-text flex-wrap items-center gap-1.5 rounded-lg border border-border-strong bg-surface-card px-2 py-[5px] transition-[border-color,box-shadow] dark:bg-night-sunken",
            "focus-within:border-ink-900 focus-within:ring-[3px] focus-within:ring-ink-900/10 dark:focus-within:border-sun-400 dark:focus-within:ring-sun-400/20"
          )}
        >
          {tags.map((tag, index) => (
            <span
              key={tag}
              data-marked={(marked && index === tags.length - 1) || undefined}
              className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-ink-100 py-0.5 pl-2 pr-1 text-xs font-medium text-ink-800 data-[marked]:ring-2 data-[marked]:ring-ink-900 dark:bg-night-high dark:text-ink-100 dark:data-[marked]:ring-ink-100"
            >
              {/* A tag with no spaces still has to wrap inside the box. */}
              <span dir="auto" className="min-w-0 [overflow-wrap:anywhere]">{tag}</span>
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => remove(tag)}
                // On a touch screen it answers within 32px, without growing the chip.
                className="relative rounded p-0.5 text-ink-400 transition-colors hover:text-red-600 dark:text-ink-500 dark:hover:text-red-400 [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-2"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={text}
            aria-label="Add a tag"
            dir="auto"
            placeholder={tags.length ? "" : "Add a tag"}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="done"
            onChange={(e) => {
              // A comma takes what is before it. Read here too, for keyboards
              // that don't say which key was pressed, and for pasted lists.
              const parts = e.target.value.split(",");
              const rest = parts.pop();
              parts.forEach(add);
              setText(parts.length ? rest.trimStart() : rest);
              setDismissed(false); setActive(0); setArrowed(false); setMarked(false);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => { setFocused(true); setDismissed(false); }}
            // The typed tag becomes a chip once the mouse is up: a new chip
            // can wrap the box onto another line, and doing that mid-press
            // would move whatever is being clicked.
            onBlur={() => { setFocused(false); setMarked(false); setArrowed(false); if (typed) afterPress(() => add(typed)); }}
            className="h-6 min-w-[3rem] flex-1 bg-transparent px-1 text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="max-h-48 w-[var(--radix-popover-trigger-width)] overflow-y-auto overscroll-contain rounded-lg p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        // A click back in the box isn't "outside" — the caret is still there.
        onInteractOutside={(e) => { if (boxRef.current?.contains(e.target)) e.preventDefault(); }}
      >
        {options.map((option, index) => (
          <button
            key={`${option.create ? "new" : "tag"}:${option.name}`}
            type="button"
            // mousedown, not click: the input must not blur first (blur
            // adds whatever is typed, which would add the wrong tag).
            onMouseDown={(e) => { e.preventDefault(); add(option.name); }}
            onMouseEnter={() => setActive(index)}
            className={cn(
              "block w-full truncate rounded-md px-2 py-1.5 text-left text-sm text-foreground",
              index === activeIndex && "bg-selected"
            )}
          >
            {option.create ? <>Create “{option.name}”</> : option.name}
          </button>
        ))}
        {more > 0 && <p className="px-2 py-1.5 text-[11px] text-ink-400 dark:text-ink-500">{more} more, keep typing</p>}
      </PopoverContent>
    </Popover>
  );
}
