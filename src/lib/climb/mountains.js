// @ts-check
/**
 * @file The real mountains (lib/climb/metres.js) as small pictures: each
 * always the same shape, and as tall as it is beside the others. They stand
 * along the top of the range, and each expedition is one of them.
 */
import { MOUNTAINS } from "@/lib/climb/metres";
import { rng } from "@/lib/sky";

/** @typedef {[number, number]} Point */

/** A picture as tall as this, the tallest mountain nearly as tall. */
export const TALL = 330;
/** Taller is taller, but the first ones are still mountains. @param {number} height */
const tall = (height) => (height / 8849) ** 0.74 * (TALL - 34);

/** A mountain's outline, its foot at 0 and its left side as points to climb. @param {number} index */
function mountain(index) {
  const { height } = MOUNTAINS[index];
  const h = tall(height);
  const r = rng(index * 97 + 11);
  const half = 90 + h * 0.62;
  const left = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5;
    return /** @type {Point} */ ([-half * (1 - t) + (i && i < 5 ? (r() - 0.5) * 15 : 0), -h * t ** 1.18 + (i && i < 5 ? (r() - 0.5) * h * 0.06 : 0)]);
  });
  const right = Array.from({ length: 5 }, (_, i) => {
    const t = (i + 1) / 5;
    return /** @type {Point} */ ([half * t + (i < 4 ? (r() - 0.5) * 15 : 0), -h * (1 - t) ** 1.12 + (i < 4 ? (r() - 0.5) * h * 0.06 : 0)]);
  });
  // Snow, from a third of the way down on the tall ones.
  const line = height < 2500 ? 0 : 0.2 + (height / 8849) * 0.24;
  return { h, half, left, all: [...left, ...right], line };
}
export const SHAPES = MOUNTAINS.map((_, i) => mountain(i));
/** @typedef {ReturnType<typeof mountain>} Shape */

export const path = (/** @type {Point[]} */ points) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** The point a part of the way up a mountain's side. @param {Point[]} points  from its foot @param {number} t */
export function partway(points, t) {
  const top = -points[points.length - 1][1];
  const want = -top * t;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    if (b[1] <= want) {
      const f = (want - a[1]) / (b[1] - a[1] || 1);
      return { at: /** @type {Point} */ ([a[0] + (b[0] - a[0]) * f, want]), before: points.slice(0, i) };
    }
  }
  return { at: points[points.length - 1], before: points };
}

/** The side away from the light. @param {Shape} shape */
export const shadeOn = (shape) => `M0 ${-shape.h}${shape.all.slice(6).map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join("")}L${shape.half * 0.12} 0L${shape.h * 0.05} ${-shape.h * 0.4}z`;

/** The snow on its top. @param {Shape} shape */
export function snowOn(shape) {
  const y = -shape.h * (1 - shape.line);
  const l = partway(shape.left, 1 - shape.line).at[0];
  const r0 = partway([...shape.all.slice(5)].reverse(), 1 - shape.line).at[0];
  const w = r0 - l;
  return `M0 ${-shape.h}L${l} ${y}L${l + w * 0.17} ${y - 7}L${l + w * 0.3} ${y + 13}L${l + w * 0.45} ${y - 3}L${l + w * 0.6} ${y + 17}L${l + w * 0.77} ${y - 6}L${r0} ${y}z`;
}
