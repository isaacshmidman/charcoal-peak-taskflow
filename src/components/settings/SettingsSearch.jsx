// @ts-check
/**
 * @file The search at the top of Settings: everyday words ("sound", "dark",
 * "24") find the single setting, and choosing it opens its page with that
 * setting lit (useLitSetting). The words stay in the address, so Back
 * returns to what was found.
 */
import { useEffect, useRef } from "react";
import { ChevronRight, Search } from "lucide-react";
import { ClearButton } from "@/components/ui/clear-button";
import { Input } from "@/components/ui/input";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { findSettings, sectionName } from "@/lib/settings-sections";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

/** @param {{ words: string, onWords: (words: string) => void, onChoose: (item: import("@/lib/settings-sections").SettingItem) => void, className?: string }} props */
export default function SettingsSearch({ words, onWords, onChoose, className }) {
  const box = useRef(/** @type {HTMLInputElement | null} */ (null));
  const list = useRef(/** @type {HTMLUListElement | null} */ (null));
  const found = findSettings(words);
  useShortcutEvent(SHORTCUT_EVENTS.search, () => box.current?.focus());

  /** Up and down move between the box and what it found. @param {number} at */
  const focusRow = (at) => {
    if (at < 0) box.current?.focus();
    else list.current?.querySelectorAll("button")[Math.min(at, found.length - 1)]?.focus();
  };
  return (
    <div className={className} role="search">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500 dark:text-ink-400" />
        <Input
          ref={box}
          value={words}
          onChange={(e) => onWords(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && found[0]) onChoose(found[0]);
            if (e.key === "ArrowDown") { e.preventDefault(); focusRow(0); }
            if (e.key === "Escape" && words) { e.preventDefault(); e.stopPropagation(); onWords(""); }
          }}
          enterKeyHint="go"
          aria-label="Search settings"
          placeholder="Search settings"
          className={cn("h-10 bg-surface-card pl-9 text-ink-900 dark:bg-night-sunken dark:text-ink-100", words && "pr-9")}
        />
        {words && (
          <ClearButton className="absolute right-2 top-1/2 -translate-y-1/2" onClick={() => { onWords(""); box.current?.focus(); }} />
        )}
      </div>
      <p role="status" className="sr-only">{words.trim() ? `${found.length} ${found.length === 1 ? "setting" : "settings"} found` : ""}</p>
      {words.trim() && (found.length ? (
        <ul ref={list} className="ds-list mt-3" data-testid="settings-found">
          {found.map((item, i) => (
            <li key={item.label}>
              <button
                type="button"
                onClick={() => onChoose(item)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                  e.preventDefault();
                  focusRow(e.key === "ArrowDown" ? i + 1 : i - 1);
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-selected focus-visible:bg-selected"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink-900 dark:text-ink-100">{item.label}</span>
                  <span className="block text-xs text-ink-500 dark:text-ink-400">{sectionName(item.section)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-1 pt-3 text-sm text-ink-600 dark:text-ink-300">No setting like that.</p>
      ))}
    </div>
  );
}

/** How long a found setting stays lit. */
const LIT_FOR = 2600;
/** How long to wait for a page that is still loading before lighting the fallback. */
const WAIT_FOR = 1500;

/**
 * Scroll to the setting asked for, light it, and put the keyboard on its
 * control. Text boxes are left alone, so no keyboard springs up on a phone.
 * @param {string | null} part  the element's id
 * @param {string | undefined} fallback  lit instead if it never shows
 * @param {unknown} where  the open section: a new one starts over
 */
export function useLitSetting(part, fallback, where) {
  useEffect(() => {
    if (!part) return undefined;
    const started = Date.now();
    /** @type {HTMLElement | null} */
    let lit = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const look = () => {
      const found = document.getElementById(part)
        || (Date.now() - started > WAIT_FOR && fallback ? document.getElementById(fallback) : null);
      if (!found) {
        if (Date.now() - started < WAIT_FOR * 2) timer = setTimeout(look, 60);
        return;
      }
      lit = found;
      // A whole section starts at its top; a single row sits mid-window.
      found.scrollIntoView?.({ block: found.offsetHeight > window.innerHeight / 2 ? "start" : "center" });
      found.setAttribute("data-lit", "");
      const control = /** @type {HTMLElement | null} */ (found.querySelector('button:not([disabled]), [role="switch"]:not([disabled])'));
      if (!found.contains(document.activeElement)) control?.focus({ preventScroll: true });
      timer = setTimeout(() => found.removeAttribute("data-lit"), LIT_FOR);
    };
    timer = setTimeout(look, 0);
    return () => {
      clearTimeout(timer);
      lit?.removeAttribute("data-lit");
    };
  }, [part, fallback, where]);
}
