// @ts-check
/**
 * @file The one menu in a task page's header: the list's order, choosing
 * several and copying, and whatever the page adds of its own. The order opens
 * beside the button, where the list can be seen changing under it.
 */
import { useRef, useState } from "react";
import { Copy, ListChecks, ListOrdered, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import NavTip from "@/components/nav/NavTip";
import { headerIconButton } from "@/components/PageHeader";
import MultiSortPanel from "@/components/tasks/MultiSortPanel";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useBackCloses } from "@/hooks/useBackCloses";
import { tasksAsText } from "@/lib/tasks-as-text";
import { orderWords } from "@/lib/task-sort";

/** @param {{ title?: string, due_date?: string | null }[]} tasks */
async function copyAsText(tasks) {
  try {
    await navigator.clipboard.writeText(tasksAsText(tasks));
    showDeleteToast({ label: `Copied ${tasks.length} task${tasks.length === 1 ? "" : "s"}` });
  } catch {
    showDeleteToast({ label: "Couldn't copy. Your browser didn't allow it." });
  }
}

/**
 * Lines a page adds. One that opens something asks with `after`, so it opens
 * once the menu has gone and closing it comes back to the menu's button.
 * @typedef {(after: (open: () => void) => void) => import("react").ReactNode} Extra
 */

/**
 * @param {{
 *   tasks: any[],                 // as the page lists them: what is copied
 *   onChoose: () => void,
 *   empty?: boolean,              // nothing in sight to choose
 *   sorts: string[],
 *   usual: string[],              // the page's own order
 *   onSortsChange: (sorts: string[]) => void,
 *   page: string,                 // as MultiSortPanel knows it
 *   lead?: Extra,                 // menu items above the list's own
 *   tail?: Extra,                 // and below them
 * }} props
 */
export default function ListMenu({ tasks, onChoose, empty = !tasks.length, sorts, usual, onSortsChange, page, lead, tail }) {
  const [ordering, setOrdering] = useState(false);
  /** What to open once the menu has closed to make way for it. */
  const next = useRef(/** @type {(() => void) | null} */ (null));
  const after = (/** @type {() => void} */ open) => { next.current = open; };
  const button = useRef(/** @type {HTMLButtonElement | null} */ (null));
  useBackCloses(ordering, () => setOrdering(false));

  return (
    <Popover open={ordering} onOpenChange={setOrdering}>
      <NavTip label="List options" end>
        <DropdownMenu>
          <PopoverAnchor asChild>
            <DropdownMenuTrigger asChild>
              <Button ref={button} type="button" variant="ghost" size="icon" aria-label="List options" className={headerIconButton}>
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
          </PopoverAnchor>
          <DropdownMenuContent
            align="end"
            className="min-w-[14rem]"
            onCloseAutoFocus={(e) => {
              const open = next.current;
              if (!open) return;
              next.current = null;
              e.preventDefault();
              // From the button, so that is where closing it leads back to.
              button.current?.focus();
              open();
            }}
          >
            {lead?.(after)}
            <DropdownMenuItem className="justify-between gap-6" onSelect={() => after(() => setOrdering(true))}>
              <span className="flex items-center gap-2"><ListOrdered className="h-4 w-4" aria-hidden="true" />Order</span>
              <span className="text-xs text-ink-500 dark:text-ink-400">{orderWords(sorts, usual) || "usual"}</span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={empty} onSelect={onChoose}>
              <ListChecks className="h-4 w-4" aria-hidden="true" />Choose several
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!tasks.length} onSelect={() => copyAsText(tasks)}>
              <Copy className="h-4 w-4" aria-hidden="true" />Copy as text
            </DropdownMenuItem>
            {tail?.(after)}
          </DropdownMenuContent>
        </DropdownMenu>
      </NavTip>
      <PopoverContent
        align="end"
        aria-label="Order of the list"
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto p-3"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // Not when a press elsewhere closed it: focus is already there.
          if (document.activeElement === document.body) button.current?.focus();
        }}
      >
        <MultiSortPanel inline sorts={sorts} onSortsChange={onSortsChange} page={page} />
      </PopoverContent>
    </Popover>
  );
}
