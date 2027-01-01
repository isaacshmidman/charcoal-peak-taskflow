// @ts-nocheck
/**
 * @file The pieces every task-shaped form is built from, so the task
 * form and the subtask form are the same thing at two sizes:
 *
 *   FormDialog  the dialog itself — a quiet heading, a body that scrolls,
 *               and a footer that stays put (delete left, actions right).
 *   Field       one property on one line: a quiet label, then its control.
 *   DateField   the date button and its pop-up calendar (DatePopover is
 *               the pop-up alone, for a date that isn't shown as a field).
 */
import { useId, useRef, useState } from "react";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fromDateStr, toDateStr } from "@/lib/dates";
import { quickDays } from "@/lib/quick-days";
import { cn } from "@/lib/utils";
import { inTitle } from "./keep-caret.js";

/** How far a pull has to go to close, and how quick a shorter one has to be (px per ms). */
const PULL_CLOSES = 90;
const FLICK = 0.5;

/**
 * On a phone the form is put away as a sheet is anywhere: pulled down by its
 * head. The form follows the finger, and goes back if let go early.
 * @param {() => void} close
 */
function usePullDown(close) {
  const from = useRef(/** @type {{ id: number, y: number, at: number, sheet: HTMLElement } | null} */ (null));
  const end = (/** @type {import("react").PointerEvent<HTMLElement>} */ e, /** @type {boolean} */ mayClose) => {
    const start = from.current;
    if (!start || e.pointerId !== start.id) return;
    from.current = null;
    const pulled = e.clientY - start.y;
    const quick = pulled > 30 && pulled / Math.max(1, e.timeStamp - start.at) > FLICK;
    if (mayClose && (pulled > PULL_CLOSES || quick)) { close(); return; }
    start.sheet.style.transition = "translate 200ms";
    start.sheet.style.translate = "";
  };
  return {
    onPointerDown: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => {
      // A finger on a narrow screen, and not on the button that lives there.
      if (e.pointerType !== "touch" || window.innerWidth >= 768 || /** @type {Element} */ (e.target).closest("button")) return;
      const sheet = /** @type {HTMLElement | null} */ (e.currentTarget.closest("[role=dialog]"));
      if (!sheet) return;
      from.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp, sheet };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      sheet.style.transition = "none";
    },
    onPointerMove: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => {
      const start = from.current;
      if (start && e.pointerId === start.id) start.sheet.style.translate = `0 ${Math.max(0, e.clientY - start.y)}px`;
    },
    onPointerUp: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => end(e, true),
    onPointerCancel: (/** @type {import("react").PointerEvent<HTMLElement>} */ e) => end(e, false),
  };
}

/**
 * @param {{
 *   open: boolean,
 *   onOpenChange: (open: boolean) => void,
 *   title: string,
 *   testid?: string,
 *   onKeyDown?: (e: KeyboardEvent) => void,
 *   focusTitle?: boolean,                      // put the caret in the title on open
 *   footerStart?: import("react").ReactNode,   // the delete button
 *   footerEnd: import("react").ReactNode,      // cancel + the main action
 *   side?: import("react").ReactNode,          // a picture at its left, on a wide screen
 *   titleAside?: import("react").ReactNode,    // after the heading, such as "Saved"
 *   titleEnd?: import("react").ReactNode,      // a small button at the heading's far end
 *   children: import("react").ReactNode,
 * }} props
 */
export function FormDialog({ open, onOpenChange, title, testid, onKeyDown, focusTitle, footerStart, footerEnd, side, titleAside, titleEnd, children }) {
  const pull = usePullDown(() => onOpenChange(false));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // The body scrolls, not the dialog: the title bar and the buttons
        // stay where they are however long the form gets.
        // Hung from the top, not centred. A centred form re-centres every
        // time it grows — a time row appears, a subtask is added, a file
        // is attached — which moves the whole form, including the control
        // just clicked. Hung from the top it only ever grows downward.
        // (The top is where a full-height form would be if centred.)
        // Arrives with a short drop: the stock slide is measured from a
        // centred dialog and would fall half the form's height.
        className={cn(
          "top-[max(4dvh,calc(50dvh-23rem))] flex max-h-[min(92dvh,46rem)] translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:!slide-out-to-top-2 data-[state=open]:!slide-in-from-top-2 sm:max-w-lg",
          side && "lg:max-w-[57rem]",
        )}
        // Radix would focus the first control whatever it is. A new item
        // wants the caret in its title; an existing one wants nothing
        // focused (on a phone that would throw the keyboard up over it).
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (focusTitle && window.matchMedia?.("(pointer: fine)").matches) {
            e.currentTarget.querySelector("[data-title-input]")?.focus();
          }
        }}
        // Something inside that has its own use for Escape (the link box:
        // Escape abandons the link) keeps it. The dialog listens ahead of
        // everything on the page, so without this the same keypress also
        // closed the form — and a new task closed is a new task lost.
        // Pressing Undo in a message must not close the form under it.
        onInteractOutside={(e) => {
          if (e.target instanceof Element && e.target.closest("[data-testid=delete-toast-region]")) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (e.target instanceof Element && e.target.closest("[data-own-escape]")) e.preventDefault();
        }}
        aria-describedby={undefined}
        data-testid={testid}
      >
        <form onSubmit={(e) => e.preventDefault()} onKeyDown={onKeyDown} className={cn("flex min-h-0 min-w-0 flex-1 flex-col", side && "lg:min-h-[min(92dvh,38rem)]")}>
          <div {...pull} data-testid="form-head" className="relative flex items-baseline gap-2 px-5 pb-1 pt-4 text-[13px] leading-none text-ink-500 max-md:touch-none max-md:select-none max-md:pb-2 dark:text-ink-400">
            {/* Says the form can be pulled down, where it can. */}
            <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-ink-200 md:hidden dark:bg-night-high" />
            <DialogTitle className="text-[13px] font-medium leading-none tracking-normal">{title}</DialogTitle>
            {titleAside}
            {/* Out of the flow, so the heading is the same height with it or without. */}
            {titleEnd && <div className="absolute right-3 top-2">{titleEnd}</div>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pb-5 pt-1" data-testid="form-body">
            {children}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border-hairline px-5 py-3">
            <div className="flex items-center">{footerStart}</div>
            <div className="flex items-center gap-2">{footerEnd}</div>
          </div>
        </form>
        {/* After the form, so Tab reaches the title first. */}
        {side && <div className="order-first hidden w-[25rem] shrink-0 lg:block">{side}</div>}
      </DialogContent>
    </Dialog>
  );
}

/**
 * One property, one line. The label sits in a fixed column so every
 * control starts at the same edge.
 *
 * @param {{
 *   label: string,
 *   hint?: import("react").ReactNode,   // a line of help under the control
 *   className?: string,
 *   children: import("react").ReactNode,
 * }} props
 */
export function Field({ label, hint, className, children, ...props }) {
  const id = useId();
  return (
    <div className={cn("grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-3", className)} {...props}>
      <span id={id} className="select-none text-[13px] leading-9 text-ink-500 dark:text-ink-400">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="min-w-0">
        {children}
        {hint ? <p className="mt-1.5 text-[11px] leading-snug text-ink-400 dark:text-ink-500">{hint}</p> : null}
      </div>
    </div>
  );
}

/** The big, boxless title at the top of a form. */
export const formTitleClass =
  "py-1 text-[1.65rem] font-semibold leading-8 tracking-[-0.03em] placeholder:font-medium placeholder:text-ink-300 max-[389px]:placeholder:text-[1.3rem] dark:placeholder:text-ink-600";

/** "Mon, Nov 9" — with the year only when it isn't this one. */
export function friendlyDate(dateStr) {
  const date = fromDateStr(dateStr);
  const todayStr = toDateStr(new Date());
  if (dateStr === todayStr) return `Today · ${format(date, "EEE, MMM d")}`;
  if (dateStr === toDateStr(addDays(new Date(), 1))) return `Tomorrow · ${format(date, "EEE, MMM d")}`;
  return format(date, date.getFullYear() === new Date().getFullYear() ? "EEE, MMM d" : "EEE, MMM d, yyyy");
}

/**
 * The pop-up month, around whatever opens it. Picking a day closes it —
 * one click, done. `children` is the trigger (one element).
 *
 * @param {{
 *   value: string,                       // "yyyy-MM-dd" or ""
 *   onChange: (next: string) => void,    // "" when cleared
 *   clearLabel?: string,                 // omit to offer no way to clear
 *   shortcuts?: boolean,                 // the quick days (lib/quick-days)
 *   lead?: { label: string, date: string }[],  // jumps above the month
 *   clearTestid?: string,
 *   align?: "start" | "center" | "end",
 *   children: import("react").ReactNode,
 * }} props
 */
export function DatePopover({ value, onChange, clearLabel, shortcuts = true, lead = [], clearTestid, align = "start", children }) {
  const [open, setOpen] = useState(false);
  const pick = (next) => { onChange(next); setOpen(false); };
  const quick = quickDays();
  // Opened while typing the title: the caret goes back there afterwards.
  const typing = useRef(/** @type {Element | null} */ (null));
  const change = (next) => {
    if (next) typing.current = inTitle() ? document.activeElement : null;
    setOpen(next);
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align={align}
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => {
          if (!typing.current?.isConnected) return;
          e.preventDefault();
          /** @type {HTMLElement} */ (typing.current).focus();
        }}
      >
        {lead.length > 0 && (
          <div className="grid grid-cols-2 gap-1 border-b border-border-hairline p-2">
            {lead.map((day) => (
              <Button
                key={day.label}
                type="button"
                variant="ghost"
                size="sm"
                className={cn("h-auto flex-col gap-0 px-2 py-1 text-xs", value === day.date && "bg-selected")}
                onClick={() => pick(day.date)}
              >
                <span>{day.label}</span>{" "}
                <span className="text-[11px] font-normal text-ink-500 dark:text-ink-400">{format(fromDateStr(day.date), "EEE, MMM d")}</span>
              </Button>
            ))}
          </div>
        )}
        <Calendar
          mode="single"
          selected={value ? fromDateStr(value) : undefined}
          defaultMonth={value ? fromDateStr(value) : undefined}
          onSelect={(date) => { if (date) pick(toDateStr(date)); }}
          showOutsideDays
          fixedWeeks
        />
        {(shortcuts || (clearLabel && value)) && (
          <div className="flex flex-wrap items-center gap-1 border-t border-border-hairline p-2">
            {shortcuts && (
              // Two by two once there are four, so none is left on a line alone.
              <div className={cn("grid w-full gap-1", quick.length > 3 ? "grid-cols-2" : "grid-cols-3")}>
                {quick.map((day) => (
                  <Button
                    key={day.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn("h-auto flex-col gap-0 px-2 py-1 text-xs", value === day.date && "bg-selected")}
                    onClick={() => pick(day.date)}
                  >
                    <span>{day.label}</span>{" "}
                    <span className="text-[11px] font-normal text-ink-500 dark:text-ink-400">{format(fromDateStr(day.date), "EEE, MMM d")}</span>
                  </Button>
                ))}
              </div>
            )}
            {clearLabel && value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid={clearTestid}
                className="ml-auto h-7 px-2 text-xs text-ink-500 dark:text-ink-400"
                onClick={() => pick("")}
              >
                {clearLabel}
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The date button of a form: a DatePopover behind a full-width button.
 *
 * @param {{
 *   value: string,
 *   onChange: (next: string) => void,
 *   placeholder?: string,
 *   clearLabel?: string,
 *   shortcuts?: boolean,
 *   testid?: string,
 *   clearTestid?: string,
 *   className?: string,
 *   note?: string,                       // quietly at the button's far end
 * }} props
 */
export function DateField({ value, onChange, placeholder = "No date", clearLabel, shortcuts = true, testid, clearTestid, className, note = "" }) {
  return (
    <DatePopover value={value} onChange={onChange} clearLabel={clearLabel} shortcuts={shortcuts} clearTestid={clearTestid}>
      <Button
        type="button"
        variant="outline"
        data-testid={testid}
        className={cn(
          "h-9 w-full justify-start gap-2 px-3 text-sm font-normal",
          !value && "text-ink-400 dark:text-ink-500",
          className
        )}
      >
        <CalendarIcon className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" />
        <span className="truncate">{value ? friendlyDate(value) : placeholder}</span>
        {note && <span className="ml-auto shrink-0 pl-1 text-[11px] text-ink-400 dark:text-ink-500">{note}</span>}
      </Button>
    </DatePopover>
  );
}
