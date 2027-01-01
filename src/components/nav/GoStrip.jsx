/**
 * @file "g, then what?": a small card by the bar with each place and its
 * letter, shown when g has been pressed and nothing has followed
 * (hooks/useGlobalShortcuts.js).
 */
import { goToShown } from "@/lib/go-to";

export default function GoStrip() {
  return (
    // Under the bar along the top; on a phone, over the bar at the foot.
    <div role="status" data-testid="go-strip" className="pointer-events-none fixed inset-x-4 bottom-24 z-40 mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-2xl border border-border-hairline bg-surface-card px-4 py-3 text-[13px] text-ink-700 shadow-pop dark:text-ink-200 sm:bottom-auto sm:top-[calc(var(--header-height)+0.25rem)]">
      <p className="pb-2 font-semibold text-ink-900 dark:text-ink-50">g, then</p>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5">
        {goToShown().map(([key, , name]) => (
          <li key={key} className="flex items-center gap-2">
            <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-ink-200 px-1 text-[11px] font-semibold dark:border-night-line-strong">{key}</kbd>
            <span className="min-w-0 truncate">{name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
