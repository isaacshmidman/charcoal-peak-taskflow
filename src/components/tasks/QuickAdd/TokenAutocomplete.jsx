// @ts-nocheck
/**
 * @file Presentational dropdown for QuickAdd token completion. Anchored
 * full-input-width below the input (the TagsField precedent, calmer than
 * caret-mirroring). Selection uses onMouseDown + preventDefault so the
 * input never blurs; keyboard state lives in useTokenCompletion.
 */
import Flag from "@/components/tasks/Flag";
import { cn } from "@/lib/utils";

export default function TokenAutocomplete({ open, items, activeIndex, onHover, onSelect }) {
  if (!open) return null;
  return (
    <div
      className="absolute top-full left-0 right-0 z-50 mt-1 bg-surface-card border border-border-strong rounded-lg shadow-lg overflow-hidden max-h-48 overflow-y-auto"
      data-testid="quickadd-autocomplete"
    >
      {items.map((item, index) => (
        <button
          key={item.key}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault(); // keep the input focused
            onSelect(item);
          }}
          onMouseEnter={() => onHover(index)}
          className={cn(
            "w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm text-ink-700 dark:text-ink-200",
            index === activeIndex && "bg-ink-50 dark:bg-night-raised"
          )}
        >
          {item.sigil === "!" && (
            <Flag silent priority={item} />
          )}
          {item.sigil === "#" && (
            <span className="text-ink-400 dark:text-ink-500 shrink-0">#</span>
          )}
          <span className="truncate">{item.create ? <>{item.label} <span className="text-ink-400 dark:text-ink-500">new tag</span></> : item.label}</span>
        </button>
      ))}
    </div>
  );
}
