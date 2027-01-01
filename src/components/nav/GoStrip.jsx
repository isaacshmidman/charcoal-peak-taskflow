/**
 * @file "g, then what?": where each letter goes, shown when g has been
 * pressed and nothing has followed (hooks/useGlobalShortcuts.js).
 */
import { goToShown } from "@/lib/go-to";

export default function GoStrip() {
  return (
    <div role="status" data-testid="go-strip" className="pointer-events-none fixed inset-x-4 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-2xl border border-border-hairline bg-surface-card px-4 py-2.5 text-[13px] text-ink-700 shadow-pop dark:text-ink-200 sm:bottom-6">
      <span className="font-semibold text-ink-900 dark:text-ink-50">g, then</span>
      {goToShown().map(([key, , name]) => (
        <span key={key} className="flex items-center gap-1.5">
          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-ink-200 px-1 text-[11px] font-semibold dark:border-night-line-strong">{key}</kbd>
          {name}
        </span>
      ))}
    </div>
  );
}
