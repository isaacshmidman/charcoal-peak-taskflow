import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * The Zephyrly tick box: a circle that fills with sun and takes an ink
 * tick when checked, like every sun and every lit window in the app.
 * Unchecked it is a quiet ring; `tone` draws that ring another way.
 *
 * Controlled only: pass `checked` + `onCheckedChange`.
 *
 * A consumer `onClick` (e.g. stopPropagation inside swipeable task rows)
 * runs BEFORE the toggle, and both always fire — preventDefault does not
 * suppress the toggle, because row consumers call it as part of their
 * normal click hygiene, not to cancel the check.
 *
 * Sizes: `task` = TaskCard's w-6 (w-5 from tablets up) with a larger tap area · `default` = w-5 for
 * forms and lists · `sm` = w-4 for dense calendar rows · `part` = a subtask's.
 * On a touch screen `task` and `part` answer within 44 pixels.
 *
 * @typedef {Omit<import("react").ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
 *   checked?: boolean,
 *   onCheckedChange?: (checked: boolean) => void,
 *   size?: "sm" | "default" | "task" | "part",
 *   tone?: string,   // classes for the unchecked ring; default is neutral
 * }} CheckboxProps
 */

const sizeClasses = {
  sm: "w-4 h-4 [&_svg]:w-3 [&_svg]:h-3",
  default: "w-5 h-5 [&_svg]:w-3.5 [&_svg]:h-3.5",
  // Drawn at 24px on a phone and 20px where there is a pointer; the
  // invisible ::before makes the area a finger can hit larger (44px on a
  // touch screen; its insets are measured from inside the 2px border).
  task: "relative w-6 h-6 sm:w-5 sm:h-5 [&_svg]:w-4 [&_svg]:h-4 sm:[&_svg]:w-3.5 sm:[&_svg]:h-3.5 before:absolute before:-inset-2 before:content-[''] [@media(pointer:coarse)]:before:-inset-3 sm:[@media(pointer:coarse)]:before:-inset-3.5",
  // A subtask's: 20px, answering within 32px, or 44px for a finger.
  part: "relative w-5 h-5 [&_svg]:w-3.5 [&_svg]:h-3.5 before:absolute before:-inset-2 before:content-[''] [@media(pointer:coarse)]:before:-inset-3.5",
}

/** @type {import("react").ForwardRefExoticComponent<CheckboxProps & import("react").RefAttributes<HTMLButtonElement>>} */
const Checkbox = React.forwardRef(function Checkbox(
  { className, checked = false, onCheckedChange, onClick, size = "default", tone, disabled, ...props },
  ref
) {
  const handleClick = (event) => {
    onClick?.(event);
    onCheckedChange?.(!checked);
  };

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        "shrink-0 rounded-full border-2 flex items-center justify-center transition-colors touch-manipulation",
        // A click on the tick must land on the box itself: inside a <label>,
        // a click on the tick made the label click the box a second time,
        // so a ticked box could never be unticked.
        "[&_svg]:pointer-events-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        "disabled:opacity-50 disabled:pointer-events-none",
        checked
          ? "bg-sun-400 border-sun-500 text-ink-900 dark:border-sun-400"
          : tone || "border-ink-400 dark:border-ink-500 hover:border-ink-900 dark:hover:border-ink-200 bg-transparent",
        sizeClasses[size] || sizeClasses.default,
        className
      )}
      ref={ref}
      {...props}
    >
      {checked && <Check strokeWidth={3} />}
    </button>
  );
})
Checkbox.displayName = "Checkbox"

export { Checkbox }
