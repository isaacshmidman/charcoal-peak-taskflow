// @ts-check
/**
 * @file A priority's colour, chosen from a row of dots. Each dot is a radio
 * with the colour's name (said, and shown on hover), and the chosen one's
 * name is written over the row. Arrows move and choose, as radios do.
 */
import { COLOR_OPTIONS } from "@/lib/colors";
import { cn } from "@/lib/utils";

const STEP = /** @type {Record<string, number>} */ ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 });

/** @param {{ label: string, value: string, onChange: (value: string) => void }} props */
export default function ColorDots({ label, value, onChange }) {
  const at = Math.max(0, COLOR_OPTIONS.findIndex((option) => option.value === value));
  /** @param {React.KeyboardEvent<HTMLDivElement>} e */
  const onKeyDown = (e) => {
    const step = STEP[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const next = (at + step + COLOR_OPTIONS.length) % COLOR_OPTIONS.length;
    onChange(COLOR_OPTIONS[next].value);
    /** @type {HTMLElement | undefined} */ (e.currentTarget.children[next])?.focus();
  };
  return (
    <div>
      <p aria-hidden="true" className="px-1 text-xs text-ink-500 dark:text-ink-400">Colour: {COLOR_OPTIONS[at].label}</p>
      <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap">
        {COLOR_OPTIONS.map((option, i) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={i === at}
            aria-label={option.label}
            title={option.label}
            tabIndex={i === at ? 0 : -1}
            onClick={() => onChange(option.value)}
            className="group flex h-8 w-8 items-center justify-center rounded-full outline-none"
          >
            <span
              className={cn(
                "h-4 w-4 rounded-full ring-offset-2 ring-offset-[var(--surface-page)] group-focus-visible:ring-2 group-focus-visible:ring-ink-500",
                option.class,
                i === at ? "ring-2 ring-ink-900 dark:ring-ink-100" : "group-hover:ring-1 group-hover:ring-ink-400",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
