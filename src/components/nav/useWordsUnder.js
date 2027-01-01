// @ts-check
/**
 * @file Whether anything to read lies under something that stands over the
 * page (the climber on the phone's bar), looked at whenever the page comes
 * to rest or changes.
 */
import { useEffect, useState } from "react";

/** How far apart the places looked at are, in pixels: closer than a word is wide or tall. */
const STEP = 10;

/** @param {DOMRect} a @param {DOMRect} b */
const meet = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** @param {Element} element @param {DOMRect} box */
function hasWordsIn(element, box) {
  if (element.matches("input, textarea, select")) return true;
  const range = document.createRange();
  return [...element.childNodes].some((node) => {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false;
    range.selectNodeContents(node);
    return [...range.getClientRects()].some((line) => meet(line, box));
  });
}

/** @param {Element} mark  what stands there @param {Element} own  its frame, whose words don't count */
export function wordsUnder(mark, own) {
  if (!document.elementsFromPoint) return false;
  const box = mark.getBoundingClientRect();
  if (!box.width) return false;
  /** @type {Set<Element>} */
  const seen = new Set();
  for (let x = box.left + 2; x < box.right; x += STEP) {
    for (let y = box.top + 2; y < box.bottom; y += STEP) {
      for (const element of document.elementsFromPoint(x, y)) {
        if (seen.has(element) || own.contains(element)) continue;
        seen.add(element);
        // Only the page's own words: not the bar's, and not what is read out only.
        if (element.closest("#page") && !element.closest(".sr-only") && hasWordsIn(element, box)) return true;
      }
    }
  }
  return false;
}

/**
 * @param {import("react").RefObject<HTMLElement | null>} frame
 * @param {string} selector  what in the frame stands over the page
 * @param {string} where  the address, so a new page is looked at
 */
export function useWordsUnder(frame, selector, where) {
  const [under, setUnder] = useState(false);
  useEffect(() => {
    let timer = 0;
    const look = () => {
      const own = frame.current;
      const mark = own?.querySelector(selector);
      setUnder(!!own && !!mark && wordsUnder(mark, own));
    };
    const soon = () => {
      clearTimeout(timer);
      timer = window.setTimeout(look, 300);
    };
    soon();
    // A page's words arrive after the page, and rows come and go.
    const watch = new MutationObserver(soon);
    const page = document.getElementById("page");
    if (page) watch.observe(page, { childList: true, subtree: true, characterData: true });
    window.addEventListener("scroll", soon, { passive: true, capture: true });
    window.addEventListener("resize", soon);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
      window.removeEventListener("scroll", soon, { capture: true });
      window.removeEventListener("resize", soon);
    };
  }, [frame, selector, where]);
  return under;
}
