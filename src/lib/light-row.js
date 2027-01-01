// @ts-check
/**
 * @file Showing where a row went: it is softly filled for about a second, and
 * scrolled to when it is out of sight. For a task just added, moved, or
 * brought back by Undo.
 *
 *   lightRow(task.id);
 *   lightRow([a.id, b.id]);            // several; the first is scrolled to
 *   lightRow(id, { scroll: false });   // only if it is there to be seen
 *
 * The row need not be drawn yet: it is waited for, up to a second, and found
 * again if the list draws it somewhere else meanwhile. Under "move less" the
 * fill is still (light-row.css).
 */
import "./light-row.css";

const STEP_MS = 50;
const WAIT_MS = 1000;
const LIT_MS = 1200;
/** What stands at the foot of a phone's screen. */
const PHONE_BAR = 72;

/** The latest lighting of each element, so an earlier one doesn't put it out. */
const latest = new WeakMap();

/** @param {string} id */
function find(id) {
  const safe = String(id).replace(/["\\]/g, "\\$&");
  const all = document.querySelectorAll(`[data-row-id="${safe}"], [data-testid="compact-task-${safe}"], [data-light-id="${safe}"]`);
  return /** @type {HTMLElement | undefined} */ ([...all].find((el) => !el.closest("[inert], [aria-hidden='true']")));
}

/** Scroll to it only if it can't be seen: a page that needn't move stays put. @param {HTMLElement} el */
function bringIntoSight(el) {
  const box = el.getBoundingClientRect();
  // Under a page's header, which stays as the page scrolls, is out of sight too.
  const head = el.closest("[data-frame]")?.querySelector(".ds-page-head") ?? document.querySelector(".ds-page-head");
  // A list's own heading can be stuck under that.
  const stuck = el.closest(".ds-list")?.querySelector("h2")?.offsetHeight ?? 0;
  let top = Math.max(0, head?.getBoundingClientRect().bottom ?? 0) + stuck;
  let bottom = window.innerHeight - (window.matchMedia?.("(max-width: 639px)").matches ? PHONE_BAR : 0);
  // A column that scrolls by itself hides what is past its own ends.
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    if (up.scrollHeight > up.clientHeight && /auto|scroll/.test(getComputedStyle(up).overflowY)) {
      const frame = up.getBoundingClientRect();
      top = Math.max(top, frame.top);
      bottom = Math.min(bottom, frame.bottom);
    }
  }
  if (box.top >= top - 1 && box.bottom <= bottom + 1) return;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView?.({ block: "center", inline: "nearest", behavior: still ? "auto" : "smooth" });
}

/** @param {HTMLElement} el @returns {object} this lighting */
function light(el) {
  const mine = {};
  latest.set(el, mine);
  if (el.hasAttribute("data-row-lit")) {
    // Again from the start.
    el.removeAttribute("data-row-lit");
    void el.offsetWidth;
  }
  el.setAttribute("data-row-lit", "");
  return mine;
}

/**
 * @param {string | null | undefined | (string | null | undefined)[]} id  a task's id, or several
 * @param {{ scroll?: boolean }} [options]
 */
export function lightRow(id, { scroll = true } = {}) {
  if (typeof document === "undefined") return;
  const wanted = /** @type {string[]} */ ([id].flat().filter(Boolean));
  if (!wanted.length) return;
  const started = Date.now();
  let toScroll = scroll;
  /** @type {Map<string, { el: HTMLElement, mine: object, since: number }>} */
  const lit = new Map();
  const waiting = new Set(wanted);

  const put = (/** @type {{ el: HTMLElement, mine: object }} */ { el, mine }) => {
    if (latest.get(el) === mine) el.removeAttribute("data-row-lit");
  };
  const look = () => {
    const now = Date.now();
    for (const each of [...waiting]) {
      const was = lit.get(each);
      if (was && now - was.since >= LIT_MS) {
        put(was);
        waiting.delete(each);
        continue;
      }
      const el = find(each);
      if (el && el !== was?.el) {
        if (was) put(was);
        lit.set(each, { el, mine: light(el), since: was?.since ?? now });
        if (toScroll && (each === wanted[0] || now - started >= WAIT_MS / 2)) {
          toScroll = false;
          bringIntoSight(el);
        }
      } else if (!el && !was && now - started >= WAIT_MS) {
        waiting.delete(each);
      }
    }
    if (waiting.size) setTimeout(look, STEP_MS);
  };
  // After the change that moved it has been drawn.
  setTimeout(look, STEP_MS);
}
