// @ts-check
/**
 * @file Asking for a task's form from anywhere, over whatever page is open.
 * The one that answers is mounted in Layout (components/tasks/TaskWindow.jsx).
 * A request made before it is there waits for it.
 */
/** @typedef {{ kind: "open", id: string } | { kind: "new", draft: Record<string, any> | null }} TaskRequest */

/** @type {((request: TaskRequest) => void) | null} */
let answer = null;
/** @type {TaskRequest | null} */
let waiting = null;

/** @param {TaskRequest} request */
function ask(request) {
  if (answer) answer(request);
  else waiting = request;
}

/** Open a task that exists. @param {string} id */
export const openTask = (id) => ask({ kind: "open", id });

/**
 * Open the form on a new task. `draft` sets fields it starts with, such as
 * { title, due_date, tags }.
 * @param {Record<string, any> | null} [draft]
 */
export const openNewTask = (draft = null) => ask({ kind: "new", draft });

/**
 * For the window itself.
 * @param {(request: TaskRequest) => void} heard
 */
export function onTaskRequest(heard) {
  answer = heard;
  if (waiting) {
    const request = waiting;
    waiting = null;
    heard(request);
  }
  return () => { if (answer === heard) answer = null; };
}
