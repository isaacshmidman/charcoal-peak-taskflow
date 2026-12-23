// @ts-nocheck
/**
 * @file Folding and unfolding the map. While it moves, the sheet is a row
 * of upright strips, each a copy of its part of the drawing, creased
 * forwards and backwards by turns like any walking map. Once it lies flat
 * the strips are taken away and the real one is underneath.
 */

/**
 * Cut the part of the drawing that shows into strips, in `host`.
 * @param {HTMLElement} host
 * @param {HTMLCanvasElement} canvas
 * @param {{ folds: number, width: number, height: number, scroll?: number, scale: number }} size
 */
export function cut(host, canvas, { folds, width, height, scroll = 0, scale }) {
  host.replaceChildren();
  const w = width / folds;
  for (let i = 0; i < folds; i += 1) {
    const strip = document.createElement("div");
    strip.className = "map-strip";
    strip.style.width = `${w + 0.5}px`;
    strip.style.height = `${height}px`;
    const part = document.createElement("canvas");
    part.width = Math.ceil(w * scale);
    part.height = Math.ceil(height * scale);
    part.getContext("2d").drawImage(canvas, Math.round(i * w * scale), Math.round(scroll * scale), part.width, part.height, 0, 0, part.width, part.height);
    const shade = document.createElement("i");
    strip.append(part, shade);
    host.append(strip);
  }
}

/** Fold the strips to an angle: 0 is flat, 90 is shut. @param {HTMLElement} host @param {number} degrees @param {number} width */
export function crease(host, degrees, width) {
  const strips = host.children;
  const n = strips.length;
  if (!n) return;
  const w = width / n;
  const a = (degrees * Math.PI) / 180;
  const across = w * Math.cos(a);
  const from = width / 2 - (n * across) / 2;
  for (let i = 0; i < n; i += 1) {
    const back = i % 2 === 1;
    strips[i].style.transform = `translate3d(${from + i * across}px, 0, ${back ? -w * Math.sin(a) : 0}px) rotateY(${back ? -degrees : degrees}deg)`;
    strips[i].lastChild.style.opacity = String(Math.abs(Math.sin(a)) * (back ? 0.12 : 0.42));
  }
}

const settle = (t) => { const c = 1.15; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const gather = (t) => t * t * (3 - 2 * t);

/**
 * Move between two angles.
 * @param {HTMLElement} host
 * @param {{ from: number, to: number, ms: number, width: number, opening?: boolean, onDone: () => void }} move
 * @returns {() => void} stop
 */
export function fold(host, { from, to, ms, width, opening = false, onDone }) {
  let frame = 0;
  let began = 0;
  crease(host, from, width);
  const go = (now) => {
    began ||= now;
    const t = Math.min(1, (now - began) / ms);
    crease(host, from + (to - from) * (opening ? settle(t) : gather(t)), width);
    if (t < 1) frame = requestAnimationFrame(go);
    else onDone();
  };
  frame = requestAnimationFrame(go);
  return () => cancelAnimationFrame(frame);
}
