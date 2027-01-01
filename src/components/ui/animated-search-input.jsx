import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { ClearButton } from "@/components/ui/clear-button";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

/**
 * Search input that animates its width open/closed, matching the sort menu transition style.
 * Expanded width is ~1.5x the legacy `w-40`, but capped on small viewports so it never pushes
 * the other header icons off-screen.
 *
 * Close triggers (all animate):
 *   - Pressing the external toggle button (button sets `open` to false in the parent).
 *   - Escape, which empties the box on the way.
 *   - Clicking/tapping anywhere outside the input AND outside any element marked
 *     `data-search-toggle` or `data-search-cancel` (buttons that close it
 *     their own way),
 *     while the box is empty. With words in it it stays, so a list cut short
 *     by them never looks like the whole list.
 *
 * Once something is typed, an x at the right edge empties the box and
 * leaves it open with the caret in it.
 *
 * @param {{
 *   open: boolean,
 *   value: string,
 *   onChange: (value: string) => void,
 *   onClose: () => void,
 *   placeholder?: string,
 *   className?: string,
 * }} props
 */
export function AnimatedSearchInput({ open, value, onChange, onClose, placeholder = "Search...", className }) {
  const wrapperRef = /** @type {import("react").MutableRefObject<HTMLDivElement | null>} */ (useRef(null));
  const inputRef = /** @type {import("react").MutableRefObject<HTMLInputElement | null>} */ (useRef(null));

  // Focus the field whenever the box opens. `autoFocus` only fires on the
  // initial mount, so re-opening an already-mounted input (via the toggle
  // button or the "/" keyboard shortcut) wouldn't move the caret without this.
  // Focus synchronously after commit (not via rAF, which is paused in
  // background tabs) — the input is always mounted, so it's focusable here.
  // A box that arrives with words already in it (Back, a reload) is left
  // alone: nobody asked to type, and a phone would raise its keyboard.
  useEffect(() => {
    if (open && !inputRef.current?.value) inputRef.current?.focus();
  }, [open]);
  // "/" takes the caret at once, while the key is still being handled, open
  // or not: waiting for the box to open would lose the letters typed fast
  // after it (and hand them to the other shortcuts).
  useShortcutEvent(SHORTCUT_EVENTS.search, () => inputRef.current?.focus({ preventScroll: true }));

  useEffect(() => {
    if (!open || value) return undefined;
    /** @param {PointerEvent} event */
    const handler = (event) => {
      const target = event.target;
      if (!target || !(target instanceof Node)) return;
      if (wrapperRef.current && wrapperRef.current.contains(target)) return;
      // The toggle and a phone's "Cancel" close it themselves: closing here
      // first would move the page under the finger before the press lands.
      if (target instanceof Element && target.closest("[data-search-toggle], [data-search-cancel]")) return;
      onClose();
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [open, value, onClose]);

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "relative transition-all duration-200 ease-out",
        open
          ? "w-[min(15rem,calc(100vw-14rem))] sm:w-60 opacity-100"
          : "w-0 opacity-0"
      )}
    >
      <Input
        ref={inputRef}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
        tabIndex={open ? 0 : -1}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.stopPropagation();
          onChange("");
          onClose();
          // Back to the magnifier, once it can take the caret again.
          const row = wrapperRef.current?.closest("header") ?? wrapperRef.current?.parentElement;
          const toggle = row?.querySelector("[data-search-toggle]");
          setTimeout(() => /** @type {HTMLElement | null | undefined} */ (toggle)?.focus(), 0);
        }}
        className={cn(
          "h-9 w-full bg-white dark:bg-night-sunken border-ink-100 dark:border-night-line whitespace-nowrap",
          open ? "px-3" : "p-0 border-0",
          open && value && "pr-8",
          className
        )}
      />
      {open && value ? (
        <ClearButton
          className="absolute right-1.5 top-1/2 -translate-y-1/2"
          onClick={() => { onChange(""); inputRef.current?.focus(); }}
        />
      ) : null}
    </div>
  );
}
