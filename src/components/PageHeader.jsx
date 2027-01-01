// @ts-nocheck
/**
 * @file The top of every page: its title, a line under it, and its
 * actions — one component, so every page opens the same way.
 *
 * It stays put while the page scrolls (`.ds-page-head` in index.css): the
 * title doesn't leave with the content, and what scrolls passes under it.
 * It is the top of the sky, or paper beside the picture on a wide screen,
 * so at rest it has no edge. On a phone and a tablet the sky's foot, with
 * its hills, follows it (`band`, which a page can swap for its own).
 *
 *   <PageHeader title="Today" sub="6 tasks">
 *     <PageSearch … />
 *     <Button>New task</Button>
 *   </PageHeader>
 *
 * `below` is a second row for pages that need one (the calendar's range
 * and view switch). `back` puts a back arrow before the title.
 */
import { useEffect } from "react";
import { ChevronLeft, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedSearchInput } from "@/components/ui/animated-search-input";
import { SkyBand } from "@/components/sky/Scenery";
import NavTip from "@/components/nav/NavTip";
import { usePref } from "@/lib/device-prefs";
import { cn } from "@/lib/utils";

/** The look of a quiet icon button in a page header. */
export const headerIconButton =
  "h-9 w-9 text-ink-600 dark:text-ink-300 hover:text-ink-900 dark:hover:text-ink-100";

export default function PageHeader({ title, sub, back, backLabel = "Back", titleAfter, children, below, className, band }) {
  return (
    <>
    <header className={cn("ds-page-head on-sky", className)}>
      <div className="relative flex min-h-[2.75rem] items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          {back && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(headerIconButton, "-ml-2 shrink-0")}
              onClick={back}
              aria-label={backLabel}
              title={backLabel}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <h1 className={cn("ds-page-title -mb-[0.12em] truncate pb-[0.12em]", String(title).length > 13 && "max-sm:text-[1.45rem] max-sm:leading-[1.4]")}>{title}</h1>
              {titleAfter}
            </div>
            {sub != null && sub !== "" && <p className="ds-page-sub truncate">{sub}</p>}
          </div>
        </div>
        {/* On a phone an open search box has the line to itself. */}
        {children && <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 max-sm:[&:has([data-search-open])>:not([data-search-open])]:hidden">{children}</div>}
      </div>
      {below}
    </header>
    {band === undefined ? <SkyBand /> : band}
    </>
  );
}

/**
 * The search box every list page has: a magnifier that opens a field
 * beside it, and on a phone across the header's whole title line. Closing
 * it clears the search; while it holds words it stays open.
 *
 * @param {{ open: boolean, onOpenChange: (open: boolean) => void, value: string,
 *   onChange: (value: string) => void, label?: string, placeholder?: string }} props
 */
export function PageSearch({ open, onOpenChange, value, onChange, label = "Search", placeholder }) {
  const isOpen = open || !!value;
  const singleKeys = usePref("singleKeys") === "on";
  // Words from the address open it for good, so emptying them doesn't shut it.
  useEffect(() => { if (value) onOpenChange(true); }, [value, onOpenChange]);
  const close = () => { onChange(""); onOpenChange(false); };
  return (
    <>
      <div
        data-search-open={isOpen || undefined}
        className={cn(isOpen && "max-sm:absolute max-sm:inset-x-0 max-sm:top-0 max-sm:z-10 max-sm:flex max-sm:h-10 max-sm:items-center max-sm:gap-1 max-sm:bg-[var(--sky-top)] max-sm:[&>div]:!w-full max-sm:[&>div]:flex-1")}
      >
        <AnimatedSearchInput open={isOpen} value={value} onChange={onChange} onClose={() => onOpenChange(false)} placeholder={placeholder ?? (label === "Search" ? undefined : label)} />
        {isOpen && (
          // A word, not a second x beside the one that empties the box.
          <Button type="button" variant="ghost" data-search-cancel className={cn(headerIconButton, "w-auto shrink-0 px-2 text-[15px] font-medium sm:hidden")} onClick={close}>
            Cancel
          </Button>
        )}
      </div>
      <NavTip label={isOpen ? "Close search" : label} keys={!isOpen && singleKeys ? "/" : undefined} className={cn(isOpen && "max-sm:hidden")}>
        <Button
          type="button"
          aria-label={isOpen ? "Close search" : label}
          variant="ghost"
          size="icon"
          data-search-toggle
          className={headerIconButton}
          // Keep the field focused while this closes it.
          onMouseDown={(event) => { if (isOpen) event.preventDefault(); }}
          onClick={() => { if (isOpen) close(); else onOpenChange(true); }}
        >
          <Search className="h-4 w-4" />
        </Button>
      </NavTip>
    </>
  );
}
