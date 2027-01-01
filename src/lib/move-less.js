// @ts-check
/**
 * @file "Move less" (Settings → Appearance) does on this device what the
 * system's "reduce motion" does. Code that moves things asks the browser
 * that question itself, in many places and through framer-motion, so the
 * answer is given there: one place, and nothing else has to know. The
 * stylesheet's half is in index.css (`html[data-motion="less"]`).
 */

/**
 * @param {() => boolean} wanted  whether this device has chosen to move less
 * @param {string} changed  the window event that says the choice may differ
 */
export function heedMoveLess(wanted, changed) {
  if (typeof window === "undefined" || !window.matchMedia) return;
  const real = window.matchMedia.bind(window);
  /** Everyone waiting to hear that an answer changed. @type {Set<() => void>} */
  const heard = new Set();

  window.matchMedia = (query) => {
    const list = real(query);
    if (!query.includes("prefers-reduced-motion")) return list;
    const ifStill = !query.includes("no-preference");
    const matches = () => (wanted() ? ifStill : list.matches);
    /** @type {Map<Function, () => void>} */
    const told = new Map();
    const add = (/** @type {any} */ listener) => {
      if (told.has(listener)) return;
      const tell = () => listener({ matches: matches(), media: list.media });
      told.set(listener, tell);
      heard.add(tell);
      list.addEventListener?.("change", tell);
    };
    const remove = (/** @type {any} */ listener) => {
      const tell = told.get(listener);
      if (!tell) return;
      told.delete(listener);
      heard.delete(tell);
      list.removeEventListener?.("change", tell);
    };
    return /** @type {MediaQueryList} */ (/** @type {unknown} */ ({
      get matches() { return matches(); },
      media: list.media,
      onchange: null,
      addEventListener: (/** @type {string} */ _type, /** @type {any} */ listener) => add(listener),
      removeEventListener: (/** @type {string} */ _type, /** @type {any} */ listener) => remove(listener),
      addListener: add,
      removeListener: remove,
    }));
  };

  const all = () => heard.forEach((tell) => tell());
  window.addEventListener(changed, all);
  window.addEventListener("storage", all);
}
