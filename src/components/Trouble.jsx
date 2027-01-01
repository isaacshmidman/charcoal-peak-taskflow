// @ts-check
/**
 * @file Something went wrong, in place of what couldn't be shown: a cloud
 * over the sun, what happened, and what to do. It leans on nothing that
 * could itself be what broke: only markup and the theme's colours.
 */
import { cn } from "@/lib/utils";

const button =
  "inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent";

/**
 * @param {{ title: string, children: import("react").ReactNode, full?: boolean, testid?: string,
 *   actions: Array<{ label: string, onClick: () => void, main?: boolean }> }} props
 *   `full`: it has the window to itself
 */
export default function Trouble({ title, children, actions, full = false, testid }) {
  return (
    <div role="alert" data-testid={testid} className={cn("flex justify-center px-4", full ? "fixed inset-0 items-center bg-surface-page" : "pt-[14vh]")}>
      <div className="w-full max-w-sm rounded-[1.75rem] bg-surface-page px-4 py-6 text-center">
        <svg viewBox="0 0 160 96" width="150" aria-hidden="true" className="mx-auto">
          <circle cx="98" cy="38" r="25" fill="#ffbf2e" />
          <g className="fill-ink-200 dark:fill-night-high">
            <rect x="16" y="52" width="118" height="32" rx="16" />
            <circle cx="56" cy="50" r="24" />
            <circle cx="92" cy="57" r="17" />
          </g>
        </svg>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-ink-900 dark:text-ink-100">{title}</h1>
        <p className="mt-2 text-[15px] leading-6 text-ink-600 dark:text-ink-300">{children}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {actions.map(({ label, onClick, main }) => (
            <button
              key={main ? "main" : label}
              type="button"
              onClick={onClick}
              className={cn(button, main ? "bg-primary text-primary-foreground hover:bg-[var(--primary-hover)]" : "border-[1.5px] border-border-strong text-ink-900 hover:bg-selected dark:text-ink-100")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
