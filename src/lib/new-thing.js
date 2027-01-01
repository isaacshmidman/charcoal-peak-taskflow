// @ts-check
/**
 * @file "New task" and "New note", from anywhere. A page with a form of its
 * own opens it, so the task starts with what that page is showing; anywhere
 * else the form opens over the page (lib/task-window.js), and nobody is
 * sent away from where they were.
 */
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { openNewTask } from "@/lib/task-window";

/** Pages that open their own "new task" form when asked. */
const ADDS_TASKS = new Set(["/Home", "/Today", "/Active", "/Groupings", "/Calendar", "/Mountain"]);

/** @param {string} pathname  @param {string} [title] words already typed */
export function newTask(pathname, title) {
  if (title) openNewTask({ title });
  else if (ADDS_TASKS.has(pathname)) emitShortcut(SHORTCUT_EVENTS.newTask);
  else openNewTask();
}

/**
 * A note is made on the Notes page, so this goes there first.
 * @param {(to: string) => void} navigate
 * @param {string} pathname
 * @param {string} [title]
 */
export function newNote(navigate, pathname, title) {
  const make = () => emitShortcut(SHORTCUT_EVENTS.newTask, title ? { title } : undefined);
  if (pathname === "/Notes") {
    make();
    return;
  }
  navigate("/Notes");
  // Once the page being left has stopped listening.
  setTimeout(make, 50);
}

/** What the thing that "n" or + makes is called on this page. @param {string} pathname */
export const newLabel = (pathname) => (pathname === "/Notes" ? "New note" : "New task");
