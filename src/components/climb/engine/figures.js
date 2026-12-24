// @ts-check
/**
 * @file The climber and the dog. Both stand on whatever ground they are
 * given: their feet are put on it, and the knees and elbows are worked out
 * from there, so they walk up a slope as well as along the flat and never
 * slide.
 *
 * `ground(d)` gives the point on the ground `d` ahead (in the figure's own
 * units, about a pixel each at size 1; the climber is 58 tall).
 */
import { chosen, COATS, HATS, JACKETS, look, PACKS, SKINS } from "@/lib/climb/look";

/** @typedef {[number, number]} P */
/** @typedef {{ jacket: string, jacketShade: string, pack: string, packShade: string, legs: string, legsFar: string, skin: string, hat: string, boot: string, dog: string, dogDark: string, metal: string }} Kit */

/** What they are wearing, as chosen in Settings (lib/climb/look.js). @param {boolean} dark @returns {Kit} */
export const kit = (dark) => {
  const choice = look();
  const cloth = (/** @type {import("@/lib/climb/look").Cloth} */ { light, shade, dark: night, darkShade }) => (dark ? [night, darkShade] : [light, shade]);
  const [jacket, jacketShade] = cloth(chosen(JACKETS, choice.jacket));
  const [pack, packShade] = cloth(chosen(PACKS, choice.pack));
  const [hat] = cloth(chosen(HATS, choice.hat));
  const coat = chosen(COATS, choice.dog);
  return {
    jacket, jacketShade, pack, packShade, hat,
    legs: dark ? "#c9d6d3" : "#f4ead6", legsFar: dark ? "#98aaa8" : "#cfc3aa",
    skin: chosen(SKINS, choice.skin).light, boot: "#3a2417",
    dog: dark ? coat.dark : coat.light, dogDark: coat.ears, metal: dark ? "#b9c9cb" : "#f1f5f4",
  };
};

const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
const mixP = (/** @type {P} */ a, /** @type {P} */ b, /** @type {number} */ t) => /** @type {P} */ ([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
const frac = (/** @type {number} */ v) => v - Math.floor(v);
const smooth = (/** @type {number} */ t) => t * t * (3 - 2 * t);
const unit = (/** @type {number} */ x, /** @type {number} */ y) => { const l = Math.hypot(x, y) || 1; return /** @type {P} */ ([x / l, y / l]); };

/** Where the knee or elbow goes between two ends. @param {P} a @param {P} b @param {number} l1 @param {number} l2 @param {number} bend  1 or -1 @returns {P} */
export function joint(a, b, l1, l2, bend) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const d = Math.max(0.001, Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy)));
  const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const angle = Math.atan2(dy, dx) + Math.acos(c) * bend;
  return [a[0] + Math.cos(angle) * l1, a[1] + Math.sin(angle) * l1];
}

/** @param {CanvasRenderingContext2D} ctx @param {P[]} points @param {number} width @param {string} colour */
export function limb(ctx, points, width, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** The dog's head, looking along `dir`. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} k @param {number} dir @param {number} time @param {Kit} c */
export function dogHead(ctx, x, y, k, dir, time, c, panting = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * k, k);
  // The far ear, the skull and snout, the near ear.
  const flap = Math.sin(time * 9) * (panting ? 1.4 : 0.4);
  ctx.fillStyle = c.dog;
  ctx.beginPath(); ctx.ellipse(0, 0, 5.4, 4.8, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.roundRect(2, -0.8, 7.6, 4.4, 2.1); ctx.fill();
  ctx.fillStyle = "#fff4e2";
  ctx.beginPath(); ctx.roundRect(3.4, 1.4, 5.6, 2.3, 1.1); ctx.fill();
  if (panting) { ctx.fillStyle = "#e86a6a"; ctx.beginPath(); ctx.roundRect(5.2, 3.2, 2, 3.4 + flap * 0.3, 1); ctx.fill(); }
  ctx.fillStyle = "#24150c";
  ctx.beginPath(); ctx.arc(9.2, 0, 1.25, 0, 7); ctx.fill();
  if (frac(time * 0.23) > 0.035) { ctx.beginPath(); ctx.arc(2.6, -1.2, 0.85, 0, 7); ctx.fill(); }
  ctx.fillStyle = c.dogDark;
  ctx.beginPath(); ctx.moveTo(-3.4, -4); ctx.quadraticCurveTo(-7.4 - flap * 0.4, -1, -5.2, 4.6 + flap * 0.5); ctx.quadraticCurveTo(-2.2, 3, -0.4, -3.6); ctx.fill();
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ ground: (d: number) => P, k: number, dir: number, phase: number, moving: number, time: number, c: Kit, sitting?: number }} pose
 */
export function drawDog(ctx, { ground, k, dir, phase, moving, time, c, sitting = 0 }) {
  const hipG = ground(-8 * dir);
  const chestG = ground(8 * dir);
  const bounce = Math.abs(Math.sin(phase * Math.PI * 2)) * 2.4 * moving * k;
  const hip = /** @type {P} */ ([hipG[0], hipG[1] - (12.5 - sitting * 7) * k - bounce]);
  const chest = /** @type {P} */ ([chestG[0], chestG[1] - (13.2 + sitting * 1.5) * k - bounce * 0.7]);
  const leg = (/** @type {P} */ from, /** @type {number} */ base, /** @type {number} */ shift, /** @type {string} */ colour) => {
    const p = frac(phase * 2 + shift);
    const reach = moving * (p < 0.5 ? lerp(5.5, -5.5, p * 2) : lerp(-5.5, 5.5, smooth((p - 0.5) * 2)));
    const lift = moving * (p < 0.5 ? 0 : Math.sin((p - 0.5) * 2 * Math.PI) * 4.4) * k;
    const g = ground((base + reach) * dir);
    const foot = /** @type {P} */ ([g[0], g[1] - lift - 1 * k]);
    limb(ctx, [from, joint(from, foot, 7 * k, 7.4 * k, base < 0 ? dir : -dir), foot], 3 * k, colour);
  };
  const far = c.dogDark;
  leg(hip, -8 + sitting * 4, 0.5, far);
  leg(chest, 8, 0, far);
  // The tail says how things are going.
  const wag = Math.sin(time * (moving > 0.3 ? 16 : 7)) * (moving > 0.3 ? 3 : 4.5);
  ctx.strokeStyle = c.dog; ctx.lineWidth = 3 * k; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(hip[0] - 2 * dir * k, hip[1]);
  ctx.quadraticCurveTo(hip[0] - 9 * dir * k, hip[1] - 1 * k, hip[0] - (11 + wag * 0.5) * dir * k, hip[1] - (9 + wag) * k); ctx.stroke();
  limb(ctx, [hip, chest], 9.6 * k, c.dog);
  ctx.fillStyle = "#fff4e2";
  ctx.beginPath(); ctx.arc(chest[0] + 1.6 * dir * k, chest[1] + 1.8 * k, 3.3 * k, 0, 7); ctx.fill();
  leg(hip, -8 + sitting * 5, 0, c.dog);
  leg(chest, 8, 0.5, c.dog);
  const head = /** @type {P} */ ([chest[0] + 6.6 * dir * k, chest[1] - (8 + Math.sin(time * 2.2) * 0.5) * k]);
  limb(ctx, [chest, head], 6.4 * k, c.dog);
  // A red collar.
  limb(ctx, [mixP(chest, head, 0.45), [mixP(chest, head, 0.45)[0] + 0.1, mixP(chest, head, 0.45)[1]]], 7 * k, c.jacket);
  dogHead(ctx, head[0], head[1], k, dir, time, c, moving > 0.3 || sitting > 0.5);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{
 *   ground: (d: number) => P, k: number, dir: number, phase: number, moving: number, steep: number,
 *   time: number, c: Kit, dogAlong?: boolean, cheer?: number, cold?: number,
 * }} pose  `steep`: 0 walking, 1 on a wall with both hands. `cheer`: arms in the air
 */
export function drawClimber(ctx, { ground, k, dir, phase, moving, steep, time, c, dogAlong = false, cheer = 0, cold = 0 }) {
  const here = ground(0);
  const [behind, ahead] = [ground(-15 * dir), ground(15 * dir)];
  const T = unit(ahead[0] - behind[0], ahead[1] - behind[1]);
  /** Out of the ground, on the side the sky is. @type {P} */
  const N = dir > 0 ? [T[1], -T[0]] : [-T[1], T[0]];
  const hop = cheer * Math.abs(Math.sin(time * 5.2)) * 7 * k;
  const U = unit(lerp(0, N[0], steep), lerp(-1, N[1], steep));
  const climb = Math.max(0, -T[1]);
  const lean = 0.1 + climb * 0.5 * moving + moving * 0.1 - cheer * 0.12;
  const V = unit(lerp(lean * dir, T[0], steep * 0.86), lerp(-1, T[1], steep * 0.86));
  const S = /** @type {P} */ ([-V[1], V[0]]);
  const bob = Math.sin(phase * Math.PI * 4) * 1.3 * moving + Math.sin(time * 1.9) * 0.4 * (1 - moving);
  const tall = lerp(25.5, 15, steep) + bob;
  const at = (/** @type {P} */ p, /** @type {P} */ d, /** @type {number} */ n) => /** @type {P} */ ([p[0] + d[0] * n * k, p[1] + d[1] * n * k]);
  const hip = /** @type {P} */ ([here[0] + U[0] * tall * k, here[1] + U[1] * tall * k - hop]);
  const shoulder = at(hip, V, 17.5);
  const stride = lerp(14, 10, steep);

  const foot = (/** @type {number} */ side) => {
    const p = frac(phase + side * 0.5);
    const planted = p < 0.58;
    const u = planted ? p / 0.58 : (p - 0.58) / 0.42;
    const walk = planted ? lerp(stride, -stride, u) : lerp(-stride, stride, smooth(u));
    const lift = (planted ? 0 : Math.sin(u * Math.PI)) * lerp(7.5, 5, steep) * moving;
    const rest = side ? 5.5 : -4.5;
    const g = ground(lerp(rest, walk, moving) * dir - steep * 6 * dir);
    return /** @type {P} */ ([g[0] + N[0] * (lift + 2) * k, g[1] + N[1] * (lift + 2) * k - hop]);
  };
  const hand = (/** @type {number} */ side) => {
    // On foot: a pole in each hand, swinging against the legs.
    const p = frac(phase + 0.5 + side * 0.5);
    const swing = Math.sin(p * Math.PI * 2) * moving;
    const walking = /** @type {P} */ ([shoulder[0] + dir * (8.5 + swing * 5) * k, shoulder[1] + (10.5 - Math.abs(swing) * 1.6) * k]);
    const up = /** @type {P} */ ([shoulder[0] + (side ? 11 : -10) * k, shoulder[1] - (15 + Math.sin(time * 9 + side * 2) * 2.4) * k]);
    // On a wall: one hand after the other, up to the next hold.
    const u = p < 0.55 ? 1 - p / 0.55 : smooth((p - 0.55) / 0.45);
    const g = ground((lerp(16, 25, side) * (1 - moving) + lerp(12, 33, u) * moving) * dir);
    const away = (p > 0.55 ? Math.sin(((p - 0.55) / 0.45) * Math.PI) * 5 : 0) * moving + 1.5;
    const holding = /** @type {P} */ ([g[0] + N[0] * away * k, g[1] + N[1] * away * k]);
    return { hand: mixP(mixP(walking, holding, smooth(steep)), up, cheer), pole: (1 - steep) * (1 - cheer), tip: ground((9 + swing * 13) * dir) };
  };
  const arm = (/** @type {number} */ side, /** @type {string} */ colour) => {
    const { hand: h, pole, tip } = hand(side);
    if (pole > 0.5) limb(ctx, [[h[0] - (tip[0] - h[0]) * 0.16, h[1] - (tip[1] - h[1]) * 0.16], tip], 1.5 * k, c.metal);
    const from = at(shoulder, S, side ? 1.5 : -1.5);
    limb(ctx, [from, joint(from, h, 10 * k, 10 * k, cheer > 0.5 ? (side ? -1 : 1) : -dir), h], 5.4 * k, colour);
    ctx.fillStyle = c.boot; ctx.beginPath(); ctx.arc(h[0], h[1], 2.7 * k, 0, 7); ctx.fill();
  };
  const leg = (/** @type {number} */ side, /** @type {string} */ colour) => {
    const f = foot(side);
    limb(ctx, [hip, joint(hip, f, 13.6 * k, 13.6 * k, -dir), f], 6.6 * k, colour);
    const toe = at(f, T, 4.6 * dir * dir);
    limb(ctx, [at(f, T, -1), toe], 4.8 * k, c.boot);
  };

  arm(0, c.jacketShade);
  leg(0, c.legsFar);

  // The pack, on the side the back is.
  const back = /** @type {P} */ ([-dir * -V[1], -dir * V[0]]);
  const middle = at(at(hip, V, 11), back, 8.4);
  ctx.save();
  ctx.translate(middle[0], middle[1]);
  ctx.rotate(Math.atan2(V[0], -V[1]));
  if (dogAlong) dogHead(ctx, -dir * 1 * k, -14.5 * k + Math.sin(time * 6) * 0.7 * k * moving, 0.86 * k, dir, time, c, true);
  ctx.fillStyle = c.pack; ctx.beginPath(); ctx.roundRect(-6.4 * k, -11 * k, 12.8 * k, 21 * k, 4 * k); ctx.fill();
  ctx.fillStyle = c.packShade; ctx.beginPath(); ctx.roundRect(-6.4 * k, -4 * k, 12.8 * k, 3 * k, 1 * k); ctx.fill();
  ctx.fillStyle = c.jacket; ctx.beginPath(); ctx.roundRect(-7.4 * k, 9 * k, 14.8 * k, 5 * k, 2.5 * k); ctx.fill();
  ctx.restore();

  leg(1, c.legs);
  limb(ctx, [at(hip, V, 1), shoulder], 12.5 * k, c.jacket);
  limb(ctx, [at(shoulder, back, 3.4), at(at(hip, V, 6), back, 1)], 2 * k, c.packShade);

  // The head: a hat with a bobble, a face, a scarf behind in the wind.
  const nod = lerp(0.12, 0.42, steep) * dir;
  const headAt = at(at(shoulder, V, 9.6), [dir, 0], 1.4 + steep * 1.5);
  const blow = Math.sin(time * 7) * 1.6;
  ctx.fillStyle = c.pack;
  ctx.beginPath();
  const neck = at(shoulder, V, 3.6);
  ctx.moveTo(neck[0] + 4 * dir * k, neck[1] - 2 * k);
  ctx.lineTo(neck[0] + 4 * dir * k, neck[1] + 2.4 * k);
  ctx.quadraticCurveTo(neck[0] - 8 * dir * k, neck[1] + 3 * k, neck[0] - (17 + moving * 4) * dir * k, neck[1] + (1 + blow) * k);
  ctx.quadraticCurveTo(neck[0] - 9 * dir * k, neck[1] - 2 * k, neck[0] + 4 * dir * k, neck[1] - 2 * k);
  ctx.fill();
  ctx.save();
  ctx.translate(headAt[0], headAt[1]);
  ctx.rotate(Math.atan2(V[0], -V[1]) * 0.45 - nod * 0.6);
  ctx.scale(dir * k, k);
  ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(6.3, 0.9, 1.4, 0, 7); ctx.fill();
  ctx.fillStyle = c.hat; ctx.beginPath(); ctx.moveTo(-6.9, 0.2); ctx.arc(0, -0.4, 6.9, Math.PI, 0.08); ctx.lineTo(6.9, -1.6); ctx.lineTo(-6.9, 0.6); ctx.fill();
  ctx.fillStyle = c.jacket; ctx.beginPath(); ctx.roundRect(-7.2, -3.2, 14.4, 3.2, 1.6); ctx.fill();
  ctx.beginPath(); ctx.arc(-1, -8.2, 2.5, 0, 7); ctx.fill();
  ctx.restore();

  arm(1, c.jacket);

  // Breath in the cold.
  if (cold > 0) {
    const t = frac(time * 0.42);
    if (t < 0.55) {
      ctx.fillStyle = `rgba(255,255,255,${0.34 * cold * (1 - t / 0.55)})`;
      ctx.beginPath(); ctx.arc(headAt[0] + dir * (9 + t * 20) * k, headAt[1] + (2 - t * 9) * k, (1.6 + t * 7) * k, 0, 7); ctx.fill();
    }
  }
}

/** Somebody sitting on a log, a mug in their hands or a notebook on their knees. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} k @param {number} dir @param {number} time @param {Kit} c @param {"mug" | "book"} [holding] */
export function drawSitter(ctx, x, y, k, dir, time, c, holding = "mug") {
  const breath = Math.sin(time * 1.6) * 0.5;
  const hip = /** @type {P} */ ([x, y - 11 * k]);
  const shoulder = /** @type {P} */ ([x + dir * 4 * k, y - (28 + breath) * k]);
  const foot = /** @type {P} */ ([x + dir * 17 * k, y - 2 * k]);
  limb(ctx, [hip, [x + dir * 13 * k, y - 15 * k], foot], 6.6 * k, c.legsFar);
  ctx.save(); ctx.translate(x - dir * 5.5 * k, y - 20 * k); ctx.rotate(dir * 0.16);
  ctx.fillStyle = c.pack; ctx.beginPath(); ctx.roundRect(-5.5 * k, -10 * k, 11 * k, 19 * k, 4 * k); ctx.fill(); ctx.restore();
  limb(ctx, [hip, shoulder], 12.5 * k, c.jacket);
  limb(ctx, [[x + dir * 2 * k, y - 11 * k], [x + dir * 14 * k, y - 13.5 * k], [foot[0] + dir * 1.5 * k, foot[1]]], 6.6 * k, c.legs);
  limb(ctx, [foot, [foot[0] + dir * 5 * k, foot[1]]], 4.8 * k, c.boot);
  if (holding === "book") {
    // The pen goes along a line, and back to the start of the next.
    const along = frac(time * 0.4);
    ctx.save(); ctx.translate(x + dir * 14 * k, y - 18 * k); ctx.scale(dir * k, k); ctx.rotate(0.2);
    ctx.fillStyle = c.jacketShade; ctx.beginPath(); ctx.roundRect(-8, -1, 17, 3, 1); ctx.fill();
    ctx.fillStyle = "#fffdf4"; ctx.beginPath(); ctx.roundRect(-7, -3, 15, 3, 1); ctx.fill(); ctx.restore();
    const hand = /** @type {P} */ ([x + dir * (10 + along * 8) * k, y - (21.5 + Math.sin(time * 13) * 0.5) * k]);
    limb(ctx, [shoulder, [x + dir * 7 * k, y - 18 * k], hand], 5.2 * k, c.jacketShade);
    limb(ctx, [hand, [hand[0] + dir * 2 * k, hand[1] - 6 * k]], 1.4 * k, c.pack);
  } else {
    const hand = /** @type {P} */ ([x + dir * 21 * k, y - (22 + breath) * k]);
    limb(ctx, [shoulder, [x + dir * 11 * k, y - 18 * k], hand], 5.2 * k, c.jacketShade);
    ctx.fillStyle = c.metal; ctx.beginPath(); ctx.roundRect(hand[0] - 1 * k, hand[1] - 4 * k, 6 * k, 7 * k, 1.4 * k); ctx.fill();
  }
  const head = /** @type {P} */ ([shoulder[0] + dir * 3 * k, shoulder[1] - 10 * k]);
  ctx.save(); ctx.translate(head[0], head[1]); ctx.scale(dir * k, k); ctx.rotate((holding === "book" ? 0.34 : 0.12) + Math.sin(time * 0.5) * 0.05);
  ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 7); ctx.fill();
  ctx.fillStyle = c.hat; ctx.beginPath(); ctx.moveTo(-6.9, 0.4); ctx.arc(0, -0.4, 6.9, Math.PI, 0.08); ctx.lineTo(-6.9, 0.6); ctx.fill();
  ctx.fillStyle = c.jacket; ctx.beginPath(); ctx.roundRect(-7.2, -3.2, 14.4, 3.2, 1.6); ctx.fill();
  ctx.beginPath(); ctx.arc(-1, -8.2, 2.5, 0, 7); ctx.fill(); ctx.restore();
  limb(ctx, [shoulder, [shoulder[0], shoulder[1]]], 8 * k, c.pack);
}

/** The dog asleep, nose to tail. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} k @param {number} time @param {Kit} c */
export function drawSleepingDog(ctx, x, y, k, time, c) {
  const breath = 1 + Math.sin(time * 1.3) * 0.035;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = c.dog; ctx.beginPath(); ctx.ellipse(0, -7 * breath, 15, 7.6 * breath, 0, 0, 7); ctx.fill();
  ctx.fillStyle = c.dogDark; ctx.beginPath(); ctx.ellipse(-3, -9.4 * breath, 7, 4 * breath, -0.2, 0, 7); ctx.fill();
  ctx.strokeStyle = c.dog; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-13, -4); ctx.quadraticCurveTo(-8, 1.5, 6, -1.6); ctx.stroke();
  ctx.fillStyle = c.dog; ctx.beginPath(); ctx.ellipse(12, -5, 5.6, 4.8, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.roundRect(12, -5, 9, 4.4, 2.1); ctx.fill();
  ctx.fillStyle = "#24150c"; ctx.beginPath(); ctx.arc(20.6, -4.2, 1.2, 0, 7); ctx.fill();
  ctx.strokeStyle = "#24150c"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(14, -6, 1.4, 0.2, 2.9); ctx.stroke();
  ctx.fillStyle = c.dogDark; ctx.beginPath(); ctx.ellipse(9.4, -6.4, 2.6, 4.6, 0.5, 0, 7); ctx.fill();
  ctx.restore();
}

/** A fire's flames: three tongues, one inside the other. @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} k @param {number} time @param {number} strong */
export function flames(ctx, x, y, k, time, strong) {
  [["#e2521f", 1, 0], ["#ff9a2e", 0.72, 1.7], ["#ffe08a", 0.42, 3.1]].forEach(([colour, size, shift]) => {
    const s = /** @type {number} */ (size) * strong * k;
    const t = time * 7 + /** @type {number} */ (shift);
    const tall = (34 + Math.sin(t) * 5 + Math.sin(t * 1.9) * 3) * s;
    const sway = Math.sin(t * 0.7) * 5 * s;
    ctx.fillStyle = /** @type {string} */ (colour);
    ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 2 * k);
    ctx.bezierCurveTo(x - 17 * s, y - tall * 0.45, x - 3 * s + sway, y - tall * 0.55, x + sway, y - tall);
    ctx.bezierCurveTo(x + 5 * s + sway, y - tall * 0.6, x + 17 * s, y - tall * 0.42, x + 12 * s, y - 2 * k);
    ctx.fill();
  });
}
