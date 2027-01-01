// @ts-nocheck
/**
 * @file Expandable subtask checklist within a TaskCard. Owns the
 * chevron toggle, the auto-expand-on-add behavior, the animated
 * open/close, per-subtask row (checkbox + title + due date + reorder +
 * delete, and a right-press menu), and "Add subtask" (a one-line box in place
 * when the page can add from here, `onAddPart`, where a pasted list makes a
 * part a line; otherwise the subtask form). Folded, the line says which part
 * is next, with its own tick box. Finished parts sit under the open ones once
 * the ticking has stopped. Opened, a long list shows its first ten open parts
 * and how many more there are. A task with no parts has nothing here at all.
 *
 * State that moved here from TaskCard.jsx:
 *   - `subtasksExpanded` (was line 51 of original)
 *   - `prevSubtaskCount` ref + auto-expand effect (was lines 77–83)
 *
 * The parent's `didSwipeRef` is passed in so subtask click handlers
 * can still guard against accidental clicks during a horizontal swipe
 * on the parent card.
 */
// React default import is required: vitest's esbuild transform compiles
// JSX in this file to classic React.createElement calls (the app build
// uses the automatic runtime and doesn't need it).
import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { RowPresence } from "@/components/ui/row-presence";
import { dayTimeLabel, lateLabel } from "@/lib/dates";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Plus,
  X,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import RowMenu from "./RowMenu.jsx";
import { useRowMenu } from "./useRowMenu";
import { pastedLines } from "./pasteLines";
import { readableTitle } from "./titleLinks";

/** The most parts an opened task shows before "12 more". */
const SHOWN = 10;

/** How long a ticked or unticked part holds its place. */
const SETTLE_MS = 1000;

/**
 * The parts as listed: open ones first, each group in its own order. A part
 * just ticked stays where it is until the ticking has stopped, so the next
 * press lands on what was under the pointer.
 */
function useSettled(subtasks) {
  const doneIds = subtasks.filter((s) => s.status === "done").map((s) => s.id);
  const [below, setBelow] = useState(() => new Set(doneIds));
  const key = doneIds.join();
  useEffect(() => {
    const timer = setTimeout(() => setBelow(new Set(key ? key.split(",") : [])), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  const isBelow = (part) => below.has(String(part.id));
  return { ordered: [...subtasks.filter((s) => !isBelow(s)), ...subtasks.filter(isBelow)], isBelow };
}

/** The tasks whose parts were left open, on this device. */
const OPEN_KEY = "parts_open";
function readOpen() {
  try {
    const kept = JSON.parse(localStorage.getItem(OPEN_KEY) || "[]");
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
}
function keepOpen(id, open) {
  const others = readOpen().filter((other) => other !== id);
  // The last few hundred are plenty.
  try { localStorage.setItem(OPEN_KEY, JSON.stringify(open ? [...others, id].slice(-300) : others)); } catch { /* storage is off */ }
}

/** A quiet control that comes up under the pointer, and is always there for a finger. */
const quiet = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-0 transition-[color,opacity] focus-visible:opacity-100 group-hover/sub:opacity-100 [@media(hover:none)]:opacity-100";

export default function SubtaskList({
  task,
  subtasks,
  didSwipeRef,
  onToggleDone,
  onEdit,
  onEditSubtask,
  onDelete,
  onReorderSubtasks,
  onAddSubtask,
  onAddPart = undefined,
  // On the path: the folded line keeps clear of it.
  trail = false,
}) {
  const [subtasksExpanded, setExpanded] = useState(() => readOpen().includes(task.id));
  const setSubtasksExpanded = (open) => { setExpanded(open); keepOpen(task.id, open); };
  const [adding, setAdding] = useState(false);
  const [newPart, setNewPart] = useState("");
  const [all, setAll] = useState(false);
  const prevSubtaskCount = useRef(subtasks.length);
  const { ordered, isBelow } = useSettled(subtasks);
  const rowMenu = useRowMenu();
  const [menuFor, setMenuFor] = useState(null);
  const menuPart = subtasks.find((s) => s.id === menuFor);

  useEffect(() => {
    if (subtasks.length > prevSubtaskCount.current) {
      setSubtasksExpanded(true);
    }
    prevSubtaskCount.current = subtasks.length;
  }, [subtasks.length]);

  const hasSubtasks = subtasks.length > 0;
  // Whether any row is still MOUNTED, which outlasts `hasSubtasks` for as
  // long as a removed row is animating out. The section collapses on
  // hasSubtasks (that visual contraction is deliberate), but it must not
  // go inert/aria-hidden until the exit has finished — hiding the subtree
  // out from under a row mid-exit is what stranded it there, still
  // present when undo added the restored row.
  const [rowsMounted, setRowsMounted] = useState(subtasks.length > 0);
  useEffect(() => {
    if (subtasks.length > 0) setRowsMounted(true);
  }, [subtasks.length]);
  const rowsPresent = hasSubtasks || rowsMounted;
  // Deliberately NOT `&& hasSubtasks`. Removing the last subtask used to
  // flip this false, which collapsed the container to grid-rows-[0fr] and
  // marked it inert WHILE the row was still animating out — so the row's
  // exit stalled inside a hidden subtree and never unmounted. It was then
  // still sitting there when undo added the restored row, which is what
  // made the reappearance judder. The row's own exit drives the removal
  // now; this only reflects the user's expand/collapse.
  const showRows = subtasksExpanded;
  const doneSubtasks = subtasks.filter((s) => s.status === "done").length;
  const wasSwipe = () => !!didSwipeRef?.current;
  const nextPart = ordered.find((s) => s.status !== "done");
  // The first ten still open, and any just ticked that hasn't moved down yet.
  const first = ordered.length > SHOWN ? ordered.filter((s) => !isBelow(s)).slice(0, SHOWN) : ordered;
  const shown = all ? ordered : first;
  const more = ordered.length - first.length;

  if (!rowsPresent) return null;

  const edit = (sub) => { if (wasSwipe()) return; onEditSubtask ? onEditSubtask(sub) : onEdit(sub); };

  // OUTER collapse — the whole section (chevron row + subtask rows)
  // animates closed when the LAST subtask is deleted, instead of
  // unmounting at a render boundary. The early
  // `if (!subtasks.length) return null` we used to have made
  // TaskCard's root `motion.div layout` see a discrete height drop
  // at that boundary and scale-animate the card — squashing the
  // card's text during the contraction. With a CSS grid collapse the
  // height change happens gradually BETWEEN framer snapshots, so the
  // projection tree never sees a jump and the text never distorts.
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows] duration-200 ease-out",
        hasSubtasks ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
    >
      <div className="overflow-hidden min-h-0">
        <div className={cn("flex min-w-0 items-center px-3", !subtasksExpanded && nextPart && "[@media(pointer:coarse)]:min-h-11", trail && "max-lg:pl-14 [.land_&]:max-lg:pl-[52px]")}>
          <button
            type="button"
            aria-expanded={subtasksExpanded}
            onClick={(e) => { e.stopPropagation(); setSubtasksExpanded(!subtasksExpanded); }}
            className={cn("flex min-h-8 items-center gap-1 rounded text-sm tabular-nums text-ink-500 dark:text-ink-400 sm:text-xs", !subtasksExpanded && nextPart ? "shrink-0" : "min-w-0")}
          >
            {subtasksExpanded ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
            <span className="sr-only">Subtasks: </span>
            <span className="truncate">
              {doneSubtasks} of {subtasks.length}
              {subtasksExpanded || !nextPart ? " done" : ", next:"}
            </span>
          </button>
          {/* The next part, to tick without opening. Its box stands before its
              name, so it stays put as one name follows another. */}
          {!subtasksExpanded && nextPart && (
            <>
              {/* The box answers a finger well past its own edges, and no further than these margins. */}
              <Checkbox
                size="part"
                checked={false}
                className="mx-2 !h-4 !w-4 [@media(pointer:coarse)]:mx-3.5 [@media(pointer:coarse)]:before:!-inset-4"
                aria-label={`Mark ${nextPart.title} done`}
                data-testid={`next-part-toggle-${task.id}`}
                onClick={(e) => e.stopPropagation()}
                onCheckedChange={() => onToggleDone(nextPart)}
              />
              {/* A press on the name opens the list, as the count does; the
                  keyboard has the count. */}
              <span
                onClick={(e) => { e.stopPropagation(); setSubtasksExpanded(true); }}
                className="min-w-0 flex-1 cursor-pointer truncate py-1.5 text-sm text-ink-500 dark:text-ink-400 sm:text-xs"
              >
                {readableTitle(nextPart.title || "")}
              </span>
            </>
          )}
        </div>

        {/* INNER collapse — the user-driven expand/collapse. Pure CSS
            grid-rows transition (0fr ↔ 1fr, the Radix-accordion trick)
            instead of a framer height tween, for the same reason as
            above: CSS changes height between framer snapshots, so the
            root card's layout projection never contests it and the
            cards below reflow natively every frame. Content stays
            mounted; `inert` keeps it out of the tab order. */}
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-200 ease-out",
            showRows ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          )}
          inert={showRows ? undefined : ""}
          aria-hidden={!showRows}
        >
          <div className="overflow-hidden min-h-0">
            <div
              className={cn(
                // NB: no `space-y-*` here. space-y is a `* + *` top-margin,
                // so deleting the FIRST row makes the new-first row lose
                // its margin in one CSS recalc → a ~6px instant jump that
                // desyncs from the smooth collapse. The per-row spacing is
                // now `pb-1.5` ON each row, so it collapses WITH the row.
                "px-3 pb-1.5 ml-10 transition-opacity duration-200",
                showRows ? "opacity-100" : "opacity-0"
              )}
            >
            {/* Per-item AnimatePresence collapses a deleted row's height
                (+ its own bottom padding) to 0 over 150ms. Siblings rise
                and the card contracts via pure document FLOW tracking that
                single collapsing height — no framer `layout` FLIP on the
                rows, which would add a SECOND, slightly-out-of-step force
                on the same sibling. One animation drives everything, so
                the sibling's rise and the card's contraction stay locked. */}
            <RowPresence
              initial={false}
              onExitComplete={() => { if (subtasks.length === 0) setRowsMounted(false); }}
            >
              {shown.map((sub) => {
                const subIdx = ordered.indexOf(sub);
                const subOverdue = sub.due_date && new Date(sub.due_date + "T00:00:00") < new Date(new Date().setHours(0,0,0,0)) && sub.status !== "done";
                // A part moves among its own kind: open, or finished.
                const canMove = (dir) => !!ordered[subIdx + dir] && isBelow(ordered[subIdx + dir]) === isBelow(sub);
                const moveSubtask = (dir) => {
                  if (!onReorderSubtasks || !canMove(dir)) return;
                  const reordered = [...ordered];
                  const newIdx = subIdx + dir;
                  [reordered[subIdx], reordered[newIdx]] = [reordered[newIdx], reordered[subIdx]];
                  onReorderSubtasks(reordered);
                };
                return (
                  <motion.div
                    key={sub.id}
                    // No `layout` — the row's height collapse on exit is
                    // the single source of motion; siblings + the card
                    // follow via flow.
                    //
                    // paddingBottom is ANIMATED rather than left to a
                    // `pb-1.5` class. A class-based padding isn't part of
                    // the exit, so a removed row collapsed its height to 0
                    // but kept 6px of padding — leaving a permanent ghost
                    // gap, and a second visible jump when the row came
                    // back. Animating it means the row really does reach 0.
                    initial={{ opacity: 0, height: 0, paddingBottom: 0 }}
                    animate={{ opacity: 1, height: "auto", paddingBottom: 6 }}
                    exit={{ opacity: 0, height: 0, paddingBottom: 0 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="group/sub cursor-pointer overflow-hidden"
                    data-light-id={sub.id}
                    // Its own press: the task's row behind must not open too.
                    onClick={(e) => { e.stopPropagation(); edit(sub); }}
                    onContextMenu={(e) => { setMenuFor(sub.id); rowMenu.onContextMenu(e); }}
                    // A finger held on a part is not held on the task.
                    onTouchStart={(e) => e.stopPropagation()}
                  >
                    {/* Inside, so the row can still close to nothing on its way out. */}
                    <div className="flex min-h-8 items-center gap-2 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:gap-3">
                    {onReorderSubtasks && (
                      <div className="flex">
                        <button aria-label={`Move ${sub.title} up`} type="button" onClick={(e) => { e.stopPropagation(); moveSubtask(-1); }} disabled={!canMove(-1)} className={cn(quiet, "text-ink-400 hover:text-ink-700 disabled:!opacity-20 dark:text-ink-500 dark:hover:text-ink-200")}>
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button aria-label={`Move ${sub.title} down`} type="button" onClick={(e) => { e.stopPropagation(); moveSubtask(1); }} disabled={!canMove(1)} className={cn(quiet, "text-ink-400 hover:text-ink-700 disabled:!opacity-20 dark:text-ink-500 dark:hover:text-ink-200")}>
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <Checkbox
                      size="part"
                      checked={sub.status === "done"}
                      aria-label={sub.status === "done" ? `Mark ${sub.title} not done` : `Mark ${sub.title} done`}
                      onClick={(e) => e.stopPropagation()}
                      onCheckedChange={() => onToggleDone(sub)}
                    />
                    <button type="button" aria-label={`Edit ${sub.title}`} title={sub.title} onClick={(e) => { e.stopPropagation(); edit(sub); }} className={cn("min-w-0 flex-1 truncate rounded text-left text-sm font-medium text-ink-900 dark:text-ink-100 sm:text-xs", sub.status === "done" && "line-through !text-ink-400 dark:!text-ink-500")}>
                      {sub.title}
                    </button>
                    {sub.due_date && (
                      <span className={cn("shrink-0 text-sm sm:text-xs", subOverdue ? "font-medium text-red-600 dark:text-red-400 [.land.dark_&]:text-sun-300" : "text-ink-500 dark:text-ink-400")}>
                        {subOverdue ? lateLabel(sub.due_date) : dayTimeLabel(sub.due_date, sub.task_time)}
                      </span>
                    )}
                    <button type="button" aria-label={`Delete subtask ${sub.title}`}
                      className={cn(quiet, "text-ink-400 hover:text-red-500 dark:text-ink-500 dark:hover:text-red-300")}
                      onClick={(e) => { e.stopPropagation(); if (wasSwipe()) return; onDelete(sub); }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    </div>
                  </motion.div>
                );
              })}
            </RowPresence>
              {more > 0 && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setAll((was) => !was); }}
                  className="flex min-h-8 items-center rounded pr-2 text-sm font-medium tabular-nums text-ink-600 hover:text-ink-900 dark:text-ink-300 dark:hover:text-ink-100 sm:text-xs"
                >
                  {all ? "Show fewer" : `${more} more`}
                </button>
              )}
              {onAddPart && adding ? (
                <input
                  autoFocus
                  value={newPart}
                  onChange={(e) => setNewPart(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => { if (!newPart.trim()) setAdding(false); }}
                  onPaste={(e) => {
                    const lines = pastedLines(e.clipboardData.getData("text/plain"));
                    if (lines.length < 2) return;
                    e.preventDefault();
                    // What was typed around the caret joins the first and last lines.
                    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
                    lines[0] = `${newPart.slice(0, from ?? newPart.length)}${lines[0]}`.trim();
                    lines[lines.length - 1] = `${lines[lines.length - 1]}${newPart.slice(to ?? newPart.length)}`.trim();
                    onAddPart(task, lines);
                    setAll(true);
                    setNewPart("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setNewPart(""); setAdding(false); }
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (!newPart.trim()) return;
                    onAddPart(task, newPart.trim());
                    setAll(true);
                    setNewPart("");
                  }}
                  aria-label={`New subtask of ${task.title}`}
                  placeholder="New subtask, then Enter"
                  className="h-8 w-full rounded-md border border-border-hairline bg-transparent px-2 text-base text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 dark:text-ink-100 sm:text-xs [@media(pointer:coarse)]:h-11"
                />
              ) : (onAddPart || onAddSubtask) && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); if (onAddPart) setAdding(true); else onAddSubtask(task); }}
                  className="flex min-h-8 items-center gap-1 rounded text-sm text-ink-500 transition-colors hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100 sm:text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Add subtask
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {menuPart && rowMenu.used && (
        <RowMenu
          menu={rowMenu.menu}
          task={menuPart}
          done={menuPart.status === "done"}
          onOpen={edit}
          onToggle={() => onToggleDone(menuPart)}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
