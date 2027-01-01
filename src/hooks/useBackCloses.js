// @ts-check
/**
 * @file While something lies over the page (a form, a dialog, the search,
 * More, the map), the browser's Back closes it and stays on the page.
 *
 *   useBackCloses(open, () => setOpen(false));
 *
 * ui/dialog.jsx and ui/alert-dialog.jsx use it, so dialogs need nothing.
 *
 * Each open thing is one step in the history, at the same address. Closing
 * it any other way takes the step out again. The steps are told apart by
 * the router's own depth (`history.state.idx`), which a replace keeps, so
 * a page that writes its state into the address while a dialog is open
 * keeps both the state and the step:
 *
 *  - two things closing and opening in one go share a step (and React's
 *    StrictMode, which runs the effect twice, pushes only one);
 *  - going to another page from inside one leaves its step behind, and
 *    Back passes over it later;
 *  - nested ones close one at a time, the top one first.
 */
import { useEffect, useRef } from "react";

const MARK = "zBack";

/** @typedef {{ idx: number, close: () => void, open: boolean, path: string, href: string }} Step */

/** @type {Step[]} one per step pushed, the newest last */
let steps = [];
/** Depths of steps left behind under a page gone to from inside them. */
const left = new Set();
/** Where in the history the page is now. */
let at = 0;
/** Set while a traversal of our own is on its way. @type {{ href: string | null } | null} */
let unwinding = null;
/** @type {Step[]} asked for while unwinding */
let queued = [];
let listening = false;
let scheduled = false;

/** Another site or a fresh load on its way (signing out, paying), which a step taken out now would call off. @type {string | null} */
let leaving = null;

const depth = () => Number(window.history.state?.idx) || 0;

function push(/** @type {Step} */ step) {
  const idx = depth() + 1;
  Object.assign(step, { idx, path: window.location.pathname, href: window.location.href });
  steps.push(step);
  window.history.pushState({ ...window.history.state, idx, [MARK]: true }, "");
}

/** Take out the closed steps the page is standing on. */
function unwind() {
  scheduled = false;
  if (unwinding || leaving) return;
  let count = 0;
  let href = null;
  const here = depth();
  while (steps.length && !steps[steps.length - 1].open && steps[steps.length - 1].idx === here - count) {
    const step = /** @type {Step} */ (steps.pop());
    href ??= step.href;
    count += 1;
  }
  // Closed, but the page has moved on from them: they stay behind. (One
  // closed under an open one waits for it.)
  const above = steps.map((step) => step.open).lastIndexOf(true) + 1;
  for (const step of steps.splice(above)) left.add(step.idx);
  if (!count) return;
  unwinding = { href };
  window.history.go(-count);
}

function scheduleUnwind() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(unwind, 0);
}

/**
 * Give a step back to something that stayed open when Back asked it to go.
 * Anything it opened in answer (an "are you sure?") stays above it.
 */
function restore(/** @type {Step} */ step) {
  const newer = steps.filter((each) => each.idx >= step.idx);
  push(step);
  if (!newer.length) return;
  steps.pop();
  const depths = [...newer.map((each) => each.idx), step.idx];
  steps.splice(steps.indexOf(newer[0]), 0, step);
  [step, ...newer].forEach((each, i) => { each.idx = depths[i]; });
}

function onPop() {
  const from = at;
  at = depth();
  if (unwinding) {
    const { href } = unwinding;
    unwinding = null;
    // Asked to leave while the step was being taken out: ask again.
    if (leaving) {
      window.location.assign(leaving);
      return;
    }
    // What was written into the address while it was open still stands.
    if (href && href !== window.location.href) {
      window.history.replaceState(window.history.state, "", href);
      window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    }
    const waiting = queued;
    queued = [];
    waiting.filter((step) => step.open).forEach(push);
    return;
  }
  const over = steps.filter((step) => step.idx > at);
  if (!over.length) {
    // A step with nothing on it looks like the page under it: pass over.
    const stale = !steps.some((step) => step.idx === at) && (left.has(at) || window.history.state?.[MARK]);
    if (stale && from !== at) window.history.go(from > at ? -1 : 1);
    return;
  }
  steps = steps.filter((step) => step.idx <= at);
  // The address the page had stays, whatever was written while it was open.
  const href = over[over.length - 1].href;
  if (new URL(href).pathname === window.location.pathname && href !== window.location.href) {
    window.history.replaceState(window.history.state, "", href);
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  }
  for (const step of over.reverse()) {
    if (!step.open) continue;
    step.close();
    // It chose to stay open: it gets its step back.
    setTimeout(() => { if (step.open && !steps.includes(step)) restore(step); }, 60);
  }
  scheduleUnwind();
}

/** Keep count of where the page is, and of what a replace does to a step. */
function listen() {
  if (listening) return;
  listening = true;
  at = depth();
  const { pushState, replaceState } = window.history;
  window.history.pushState = function pushed(...args) {
    pushState.apply(this, args);
    at = depth();
    for (const idx of left) if (idx >= at) left.delete(idx);
  };
  window.history.replaceState = function replaced(...args) {
    replaceState.apply(this, args);
    at = depth();
    const step = steps.find((each) => each.idx === at);
    if (!step) return;
    // Another page written over the step: it is that page's entry now, and
    // closing must not go back from it.
    if (step.path !== window.location.pathname) steps = steps.filter((each) => each !== step);
    else step.href = window.location.href;
  };
  window.addEventListener("popstate", onPop);
  // @ts-ignore: not in every browser yet; without it this is only a little less careful.
  window.navigation?.addEventListener("navigate", (/** @type {any} */ event) => {
    if (event.destination.sameDocument || event.downloadRequest != null) return;
    leaving = event.destination.url;
    // It may come to nothing (a download, a page that asks to stay).
    setTimeout(() => { leaving = null; }, 4000);
  });
}

/**
 * Put a step in the history for something that has opened.
 * @param {() => void} close
 * @returns {() => void} call when it has closed
 */
export function holdBack(close) {
  listen();
  const top = steps[steps.length - 1];
  let step = top && !top.open && top.idx === depth() && !unwinding ? top : null;
  if (step) Object.assign(step, { close, open: true });
  else {
    step = { idx: 0, close, open: true, path: "", href: "" };
    if (unwinding) queued.push(step);
    else push(step);
  }
  const held = step;
  return () => {
    // A step taken over by something newer is no longer this one's.
    if (held.close !== close) return;
    held.open = false;
    if (steps.includes(held)) scheduleUnwind();
  };
}

/**
 * @param {boolean} open
 * @param {(() => void) | undefined} close
 */
export function useBackCloses(open, close) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return undefined;
    return holdBack(() => closeRef.current?.());
  }, [open]);
}

/** For tests: as if the page had just been loaded. */
export function forgetBackSteps() {
  steps = [];
  queued = [];
  left.clear();
  unwinding = null;
  leaving = null;
  at = depth();
}
