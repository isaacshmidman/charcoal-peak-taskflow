// @ts-check
/**
 * @file What every scene of the climb is drawn with: the colours of the sky
 * as it is right now (the same CSS variables the rest of the app's
 * landscape uses, so the climb is under the same sky), and a canvas that
 * keeps its size and only runs while it can be seen.
 */
import { useEffect, useRef } from "react";
import { mix } from "@/lib/sun";
import { skyNow } from "@/hooks/useSky";

/**
 * @typedef {{
 *   sky: string[], hill: string[], edge: string[], body: string, glow: string, cloud: string, snow: string,
 *   dark: boolean, stars: number, up: boolean, progress: number, part: string,
 * }} Colours
 */

/** @param {Record<string, string>} [own]  colours to use instead of the page's (the camp is always at night) @returns {Colours} */
export function coloursNow(own) {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const of = (/** @type {string} */ name) => (own?.[name] ?? style.getPropertyValue(name)).trim() || "#0f434d";
  const { up, progress, part } = skyNow();
  const dark = own ? true : root.classList.contains("dark");
  return {
    sky: ["--sky-top", "--sky-mid", "--sky-low"].map(of),
    hill: [0, 1, 2, 3, 4, 5].map((i) => of(`--hill-${i}`)),
    edge: [0, 1, 2, 3, 4, 5].map((i) => of(`--edge-${i}`)),
    body: of("--sky-body"),
    glow: of("--sky-glow"),
    cloud: of("--cloud"),
    snow: dark ? mix(of("--edge-0"), "#dfeef0", 0.45) : mix("#ffffff", of("--sky-low"), 0.12),
    dark,
    stars: Number(of("--stars")) || 0,
    up,
    progress,
    part,
  };
}

/** A hex colour with some of what is behind it showing. @param {string} hex @param {number} a */
export const see = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export const stillWanted = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * @typedef {{ frame: (ctx: CanvasRenderingContext2D, size: { w: number, h: number }, dt: number, time: number) => void, moving?: () => boolean, still?: (() => void), sharp?: number }} Scene
 *   `moving`: something is happening that should be smooth. Otherwise the
 *   scene is drawn half as often, to go easy on a battery. `sharp`: the
 *   most canvas pixels to one of the page's (2).
 */

/**
 * Draw a scene on a canvas for as long as it is on the page.
 * For someone who asked for less motion it is a picture: `still` puts
 * everything where it would come to rest, and it is drawn when told to.
 * @param {Scene} scene
 */
export function useStage(scene) {
  const ref = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const redraw = useRef(() => {});
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return undefined;
    const still = stillWanted();
    const size = { w: 0, h: 0 };
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      const sharp = Math.min(scene.sharp ?? 2, window.devicePixelRatio || 1);
      if (size.w === w && size.h === h && canvas.width === Math.round(w * sharp)) return;
      Object.assign(size, { w, h });
      canvas.width = Math.round(w * sharp);
      canvas.height = Math.round(h * sharp);
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    };
    let last = performance.now();
    let id = 0;
    let odd = false;
    const paint = (/** @type {number} */ now, /** @type {number} */ dt) => {
      fit();
      if (size.w && size.h) scene.frame(ctx, size, dt, now / 1000);
    };
    // Scrolled out of sight there is nothing to draw.
    let seen = true;
    const eye = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    eye?.observe(canvas);
    const loop = (/** @type {number} */ now) => {
      id = requestAnimationFrame(loop);
      if (!seen) { last = now; return; }
      odd = !odd;
      if (odd && scene.moving && !scene.moving()) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      paint(now, dt);
    };
    redraw.current = () => { if (still) { scene.still?.(); paint(0, 0); } };
    if (still) redraw.current();
    else id = requestAnimationFrame(loop);
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (still) redraw.current(); });
    watch?.observe(canvas);
    return () => { cancelAnimationFrame(id); watch?.disconnect(); eye?.disconnect(); };
  }, [scene]);
  return /** @type {const} */ ([ref, redraw]);
}
