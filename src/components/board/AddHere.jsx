// @ts-check
/** @file The round plus by a hill's or a mountain's name: a new task, there. */
import { Plus } from "lucide-react";

/** @param {{ label: string, onClick: () => void }} props */
export default function AddHere({ label, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-current text-ink-700 outline-none transition-colors after:absolute after:-inset-2 hover:bg-ink-900 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-500 dark:text-ink-200 dark:hover:bg-ink-50 dark:hover:text-ink-900"
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
