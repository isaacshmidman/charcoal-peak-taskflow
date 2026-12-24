// @ts-check
/**
 * @file The journal's pages turning. What is on the page just before it
 * changes is copied onto a leaf of its own, and the leaf is turned over the
 * page that has already taken its place. So the new page is there, and can
 * be written on, from the first moment; the leaf is only a picture on its
 * way out, hidden from screen readers and in nobody's way.
 *
 * In the open book a leaf turns about the spine, onwards or back. In the
 * pocket notebook on a phone it goes up over the wire. A page that is
 * deleted is torn out.
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** @typedef {"on" | "back" | "tear"} Way */

const lessMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const el = (/** @type {string} */ className, /** @type {Partial<CSSStyleDeclaration>} */ style = {}) => {
  const node = document.createElement("div");
  node.className = className;
  Object.assign(node.style, style);
  return node;
};

/** A picture of a page: all of its words, none of its workings. @param {HTMLElement} page */
function copyOf(page) {
  const copy = /** @type {HTMLElement} */ (page.cloneNode(true));
  const fields = page.querySelectorAll("textarea, input");
  copy.querySelectorAll("textarea, input").forEach((field, i) => { /** @type {HTMLTextAreaElement} */ (field).value = /** @type {HTMLTextAreaElement} */ (fields[i]).value; });
  for (const node of [copy, .../** @type {NodeListOf<HTMLElement>} */ (copy.querySelectorAll("*"))]) {
    ["data-testid", "contenteditable", "role", "aria-label", "tabindex"].forEach((name) => node.removeAttribute(name));
    if (!(node instanceof SVGElement)) { node.removeAttribute("id"); continue; }
    // A drawing points at its own parts by their ids. The page it came from
    // may be put away, and parts that aren't shown can't be used: it has its own.
    if (node.id) node.id = `${node.id}leaf`;
    for (const { name, value } of [...node.attributes]) if (value.startsWith("url(#")) node.setAttribute(name, value.replace(")", "leaf)"));
  }
  Object.assign(copy.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "flex", boxShadow: "none" });
  copy.inert = true;
  return copy;
}

/** A leaf, which has two sides, and a side of it, which is only seen from its own. */
const LEAF = { position: "absolute", inset: "0", transformStyle: "preserve-3d", transformOrigin: "0 50%", overflow: "visible", backfaceVisibility: "visible" };
const FACE = { position: "absolute", inset: "0", overflow: "hidden", backfaceVisibility: "hidden" };

const EASE = "cubic-bezier(.5,.04,.22,1)";

/**
 * @param {string} showing  what is on the page now: a turn is played when it changes after a `lift`
 * @returns {{ book: import("react").RefObject<HTMLDivElement | null>, lift: (way: Way) => void }}
 *   `book`: for the element the pages are in. `lift`: call it just before the page is changed.
 */
export function usePageTurn(showing) {
  const book = useRef(/** @type {HTMLDivElement | null} */ (null));
  const lifted = useRef(/** @type {{ copy: HTMLElement, scrolled: number, box: DOMRect, way: Way, wire: boolean } | null} */ (null));
  const turning = useRef(/** @type {(() => void) | null} */ (null));

  const lift = useCallback((/** @type {Way} */ way) => {
    turning.current?.();
    lifted.current = null;
    if (!book.current || lessMotion()) return;
    const wire = window.matchMedia("(max-width: 639px)").matches;
    const pages = /** @type {HTMLElement[]} */ ([...book.current.querySelectorAll(".journal-page")]);
    const page = wire ? pages.find((p) => p.offsetParent) : pages.find((p) => p.classList.contains("journal-page-end"));
    if (!page) return;
    lifted.current = { copy: copyOf(page), scrolled: page.querySelector(".journal-dots")?.scrollTop ?? 0, box: page.getBoundingClientRect(), way, wire };
    // Pressed the page already open: there is nothing to turn.
    setTimeout(() => { lifted.current = null; }, 600);
  }, []);

  useLayoutEffect(() => {
    const was = lifted.current;
    lifted.current = null;
    if (!was || !book.current?.animate) return undefined;
    const { copy, box, way, wire } = was;
    const at = book.current.getBoundingClientRect();
    const place = { left: `${box.left - at.left}px`, top: `${box.top - at.top}px`, width: `${box.width}px`, height: `${box.height}px` };
    const holder = el("journal-leaf", place);
    // Turned over, it lies on the left page, and is no wider than that.
    const left = book.current.querySelector(".journal-page-start")?.getBoundingClientRect().width || 0;
    if (!wire && way !== "tear") holder.style.clipPath = `inset(-90px 0 0 ${-left - 1}px)`;
    if (wire) holder.style.perspectiveOrigin = "50% 0";
    holder.setAttribute("aria-hidden", "true");
    const front = el("");
    front.append(copy);
    const shade = el("", { background: "linear-gradient(to right, rgb(30 18 4 / .5), rgb(30 18 4 / .12))", opacity: "0" });
    front.append(shade);
    shade.style.position = "absolute"; shade.style.inset = "0";
    const behind = el("journal-paper journal-dots", { ...FACE, transform: wire ? "rotateX(180deg)" : "rotateY(180deg)" });
    const dim = el("", { position: "absolute", inset: "0", background: "linear-gradient(to left, rgb(40 24 6 / .42), rgb(40 24 6 / .16) 30%, rgb(40 24 6 / .1))" });
    behind.append(dim);

    /** @type {Animation[]} */
    const moves = [];
    const move = (/** @type {Element} */ node, /** @type {Keyframe[]} */ frames, /** @type {number} */ duration, easing = EASE) => moves.push(node.animate(frames, { duration, easing, fill: "both" }));

    if (way === "tear") {
      holder.append(front);
      front.style.transformOrigin = wire ? "50% 0" : "0 0";
      front.style.boxShadow = "0 24px 60px rgb(3 27 33 / .35)";
      move(front, [
        { transform: "none", opacity: 1 },
        { transform: "translate(14px, 6px) rotate(2.5deg)", opacity: 1, offset: 0.28 },
        { transform: "translate(90px, 74vh) rotate(16deg)", opacity: 0 },
      ], 620, "cubic-bezier(.5,0,.8,.5)");
    } else if (way === "back" && !wire) {
      // A blank side comes up off the left page, and the page before this one goes down with it.
      const leaf = el("", LEAF);
      leaf.append(behind);
      const edge = el("", { width: "70px", inset: "0 auto 0 0", left: "0", background: "linear-gradient(to right, rgb(40 24 6 / .28), transparent)", opacity: "0" });
      holder.append(front, edge, leaf);
      move(leaf, [{ transform: "rotateY(-180deg)" }, { transform: "rotateY(-172deg)", offset: 0.06 }, { transform: "rotateY(-90deg)", offset: 0.46 }, { transform: "rotateY(-90deg)" }], 700, "linear");
      move(front, [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 0)", offset: 0.46 }, { clipPath: "inset(0 0 0 70%)", offset: 0.76 }, { clipPath: "inset(0 0 0 100%)" }], 700, "linear");
      move(edge, [{ transform: "none", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.47 }, { transform: `translateX(${box.width * 0.7}px)`, opacity: 1, offset: 0.76 }, { transform: `translateX(${box.width - 70}px)`, opacity: 0 }], 700, "linear");
    } else {
      const leaf = el("", { ...LEAF, transformOrigin: wire ? "50% 0" : "0 50%" });
      Object.assign(front.style, FACE);
      leaf.append(front, behind);
      holder.append(leaf);
      const [axis, to] = wire ? ["X", 94] : ["Y", -180];
      const long = wire ? 380 : 760;
      move(leaf, [{ transform: `rotate${axis}(0deg)` }, { transform: `rotate${axis}(${to}deg)` }], long);
      // On the holder: a leaf that is itself see-through is drawn flat, and shows its words from behind.
      move(holder, [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], long, "linear");
      move(shade, [{ opacity: 0 }, { opacity: 0.9 }], long * 0.6, "linear");
      move(dim, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0.4 }], long, "linear");
    }

    book.current.append(holder);
    const scroller = copy.classList.contains("journal-dots") ? copy : copy.querySelector(".journal-dots");
    if (scroller) scroller.scrollTop = was.scrolled;

    const end = () => { moves.forEach((m) => m.cancel()); holder.remove(); if (turning.current === end) turning.current = null; };
    turning.current = end;
    Promise.all(moves.map((m) => m.finished)).then(end, () => {});
    return undefined;
  }, [showing]);

  useEffect(() => () => turning.current?.(), []);
  return { book, lift };
}
