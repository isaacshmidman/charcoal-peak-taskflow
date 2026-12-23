// @ts-nocheck
/**
 * @file One block on Home: its name, a count, its content. It stands
 * straight on its hill (pages/Home.jsx draws the hills behind the rows of
 * blocks and says which one this is on, `land`), so it has no frame.
 *
 * While the page is being customized the same frame carries three
 * controls and no more: a grip to drag the block by, a settings button,
 * and remove. The settings panel holds everything else about the block
 * (how wide, its own few settings, earlier or later), each said in
 * words. The block's content is held still meanwhile, so arranging the
 * page can't tick a task, and the block keeps its size, so the page
 * being arranged is the page as it will be.
 *
 * Dragging: the grip picks the block up, and letting go over another
 * block puts it in that block's place (pages/Home.jsx does the moving).
 * With the keyboard on the grip, the arrow keys move it one place.
 */
import { useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowLeft, ArrowRight, ChevronRight, GripVertical, Settings2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { HOME_SIZES, HOME_SIZE_LABELS } from "@/lib/home-blocks";

/** The outline of a block, for while the page's data is on the way: bars where its name and rows will be. */
export function HomeBlockOutline({ land, place, rows = 3 }) {
  return (
    <div className={cn("land relative flex min-w-0 flex-col !bg-transparent pt-2", `land-${land}`, land >= 2 && "dark")} style={place}>
      <span className="mb-2 h-5 w-32 rounded-full bg-[rgb(var(--land-edge-c))]" />
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="flex h-[3.4rem] items-center gap-3">
          <span className="h-5 w-5 shrink-0 rounded-full bg-[rgb(var(--land-edge-c))]" />
          <span className="h-3.5 rounded-full bg-[rgb(var(--land-edge-c))]" style={{ width: `${62 - i * 11}%` }} />
        </span>
      ))}
    </div>
  );
}

const tool =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:bg-selected focus-visible:text-ink-900 disabled:pointer-events-none disabled:opacity-30 data-[state=open]:bg-selected data-[state=open]:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100 dark:focus-visible:text-ink-100 dark:data-[state=open]:text-ink-100";

const moveButton =
  "inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md border border-border-strong px-2 text-[12px] text-ink-700 outline-none transition-colors hover:bg-selected focus-visible:bg-selected disabled:pointer-events-none disabled:opacity-40 dark:text-ink-200";

/**
 * @param {{
 *   id: string, name: string, size: string, count?: import("react").ReactNode, to?: string,
 *   editing?: boolean, first?: boolean, last?: boolean, settings?: import("react").ReactNode,
 *   land: number, place: import("react").CSSProperties,
 *   onMove?: (step: -1 | 1) => void, onResize?: (size: string) => void, onRemove?: () => void,
 *   children: import("react").ReactNode,
 * }} props
 */
export default function HomeBlock({ id, name, size, count, to, land, place, editing = false, first, last, settings, onMove, onResize, onRemove, children }) {
  const drag = useDraggable({ id, disabled: !editing });
  const drop = useDroppable({ id, disabled: !editing });
  const setRefs = (element) => { drag.setNodeRef(element); drop.setNodeRef(element); };
  const lifted = drag.isDragging;
  // Moving a block with the arrow keys moves its grip in the page, and a
  // moved element drops the keyboard. It is handed back, so the next arrow
  // press moves the same block again.
  const grip = useRef(null);
  const keepFocus = useRef(false);
  useLayoutEffect(() => {
    if (!keepFocus.current) return;
    keepFocus.current = false;
    grip.current?.focus();
  });
  const moveByKey = (step) => {
    keepFocus.current = true;
    onMove?.(step);
  };
  const target = editing && drop.isOver && !lifted;

  const counted = count != null && count !== "" && (
    <span className="shrink-0 text-[15px] font-normal tracking-normal tabular-nums text-ink-600 dark:text-ink-300" data-testid={`home-count-${id}`}>{count}</span>
  );

  return (
    <section
      ref={setRefs}
      aria-label={name}
      data-testid={`home-block-${id}`}
      data-size={size}
      data-drop-target={target || undefined}
      style={{ ...place, ...(lifted && drag.transform ? { transform: `translate3d(${drag.transform.x}px, ${drag.transform.y}px, 0)` } : null) }}
      className={cn(
        "land relative flex min-w-0 flex-col",
        `land-${land}`,
        land >= 2 && "dark",
        // An outline only while arranging: drawn outside the block, so nothing moves.
        editing && "rounded-xl outline-dashed outline-[1.5px] outline-offset-[6px] outline-ink-500 dark:outline-ink-400",
        // In the hand it floats above the page (the one time a block has a shadow).
        lifted ? "z-40 opacity-95 shadow-pop" : "!bg-transparent",
        // Where it would land.
        target && "outline outline-[2.5px] outline-ink-900 dark:outline-sun-400",
      )}
    >
      <header className={cn("mb-0.5 flex min-h-[2.5rem] items-center gap-x-1.5", editing && "-ml-1")}>
        {editing && (
          <button
            type="button"
            ref={grip}
            className={cn(tool, "cursor-grab touch-none active:cursor-grabbing")}
            aria-label={`Drag ${name} to another place`}
            title="Drag to move (or use the arrow keys)"
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); if (!first) moveByKey(-1); }
              if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); if (!last) moveByKey(1); }
            }}
            {...drag.listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
        <h2 className="flex min-w-0 flex-1 text-[1.45rem] font-semibold leading-tight tracking-[-0.02em] text-ink-900 dark:text-ink-50">
          {to && !editing ? (
            // The whole heading row leads to the page that shows this in full;
            // the arrow after it says so.
            <Link
              to={to}
              aria-label={name}
              className="group/head flex min-w-0 flex-1 items-baseline gap-2 rounded outline-none hover:text-ink-900 focus-visible:underline dark:hover:text-ink-100"
            >
              <span className="truncate">{name}</span>
              {counted}
              <ChevronRight className="-ml-0.5 h-4 w-4 shrink-0 self-center text-ink-600 opacity-0 transition-opacity group-hover/head:opacity-100 group-focus-visible/head:opacity-100 dark:text-ink-200 [@media(hover:none)]:opacity-60" />
            </Link>
          ) : (
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate">{name}</span>
              {counted}
            </span>
          )}
        </h2>

        {editing && (
          <div className="ml-auto flex items-center gap-0.5">
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={tool} aria-label={`Settings for ${name}`} title="Settings">
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[17rem] p-3.5" data-testid={`home-settings-${id}`}>
                <p className="pb-2.5 text-[13px] font-semibold text-ink-900 dark:text-ink-100">{name}</p>
                <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-2.5">
                  {/* Width means nothing in the phone's single column. */}
                  <span className="hidden text-[12px] text-ink-500 dark:text-ink-400 sm:block">Width</span>
                  <div role="group" aria-label={`Width of ${name}`} className="ds-seg hidden w-full sm:inline-flex">
                    {HOME_SIZES.map((option) => (
                      <button
                        key={option}
                        type="button"
                        className="ds-seg-item h-7 flex-1 px-1.5 text-[12px]"
                        aria-pressed={size === option}
                        onClick={() => onResize?.(option)}
                      >
                        {HOME_SIZE_LABELS[option]}
                      </button>
                    ))}
                  </div>
                  {settings}
                  <span className="text-[12px] text-ink-500 dark:text-ink-400">Move</span>
                  <div className="flex gap-1.5">
                    <button type="button" className={moveButton} disabled={first} onClick={() => onMove?.(-1)} aria-label={`Move ${name} earlier`}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Earlier
                    </button>
                    <button type="button" className={moveButton} disabled={last} onClick={() => onMove?.(1)} aria-label={`Move ${name} later`}>
                      Later
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              className={cn(tool, "hover:text-red-500 dark:hover:text-red-300")}
              onClick={onRemove}
              aria-label={`Remove ${name}`}
              title="Remove from Home"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      <div
        className={cn("flex min-h-0 flex-1 flex-col", editing && "pointer-events-none select-none opacity-50")}
        // Held still while arranging: out of reach of the pointer and the keyboard.
        inert={editing ? "" : undefined}
        aria-hidden={editing || undefined}
      >
        {children}
      </div>
    </section>
  );
}
