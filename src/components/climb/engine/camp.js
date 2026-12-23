// @ts-check
/**
 * @file The end of the day: a clearing among the trees, the tent with its
 * lamp lit, a fire, and somebody with a mug beside it. It is always night
 * here, whatever the clock and the theme say. Everything finished today is
 * a star, and together they are a constellation that was not there
 * yesterday.
 */
import { mix } from "@/lib/sun";
import { skyVars, treePath } from "@/lib/sky";
import { chance, wander } from "@/lib/climb/terrain";
import * as sound from "@/lib/climb/sound";
import { coloursNow, see } from "./stage";
import { drawSitter, drawSleepingDog, flames, kit, limb } from "./figures";

/** The middle of the night, for the picture and for the words on it. */
export const NIGHT = skyVars(0, { sunrise: 420, sunset: 1020, dawn: 390, dusk: 1050, noon: 720, always: null }, true);
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));

export class CampScene {
  constructor() {
    /** @type {string[]} */
    this.names = [];
    this.seed = 1;
    /** Whether the fire is burning, and how much of it is left. */
    this.lit = true;
    this.heat = 1;
    /** How high it leaps with something new to burn, and where it is. */
    this.leap = 0;
    this.fire = { x: 0, y: 0 };
    /** The part of the picture that has no words over it, in pixels. */
    this.clear = { left: 0, bottom: 0 };
    /** @type {{ x: number, y: number, vx: number, vy: number, life: number, d: number }[]} */
    this.sparks = [];
    this.shooting = -1;
    this.born = -1;
    this.moving = () => true;
    this.frame = this.frame.bind(this);
  }
  /** Something thrown in: it leaps up, in a cloud of sparks. */
  feed() {
    this.leap = 1;
    for (let i = 0; i < 46; i += 1) this.sparks.push({ x: this.fire.x + (Math.random() - 0.5) * 34, y: this.fire.y - 20 - Math.random() * 20, vx: (Math.random() - 0.5) * 110, vy: -(70 + Math.random() * 190), life: 1 + Math.random() * 1.7, d: Math.random() * 6 });
    sound.crackle();
  }

  /** Where each star of today goes, in a box from 0 to 1. */
  stars() {
    const n = this.names.length;
    return this.names.map((name, i) => ({
      name,
      x: n === 1 ? 0.5 : (i + 0.5) / n + (chance(i, this.seed + 3) - 0.5) * (0.5 / n),
      y: 0.12 + chance(i * 3 + 1, this.seed + 7) * 0.76,
    }));
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h: full }, dt, time) {
    const c = coloursNow(NIGHT);
    const suit = kit(true);
    if (this.born < 0) this.born = time;
    const since = dt === 0 ? 99 : time - this.born;
    this.heat += ((this.lit ? 1 : 0) - this.heat) * (dt ? 1 - Math.exp(-1.6 * dt) : 1);
    this.leap *= Math.exp(-1.7 * dt);
    const heat = this.heat;
    const { left, bottom } = this.clear;
    const h = full - bottom;
    const mid = left + (w - left) * 0.5;
    const k = clamp((w - left) / 330, 1.45, 2.5) * clamp(h / 620, 0.86, 1);
    const ground = h * (bottom ? 0.86 : 0.8);

    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, "#030b18"); sky.addColorStop(0.6, "#0a2136"); sky.addColorStop(1, mix("#1c4a5e", "#5a3b3a", heat * 0.3));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, full);

    // The Milky Way, and the ordinary stars. Brighter without the fire.
    const bright = 1.25 - heat * 0.35;
    ctx.save(); ctx.translate(w * 0.62, h * 0.2); ctx.rotate(-0.42);
    [[1, 0.05], [0.6, 0.06], [0.3, 0.07]].forEach(([wide, a]) => {
      const band = ctx.createLinearGradient(0, -150 * wide, 0, 150 * wide);
      band.addColorStop(0, "rgba(170,205,230,0)"); band.addColorStop(0.5, `rgba(170,205,230,${a * bright})`); band.addColorStop(1, "rgba(170,205,230,0)");
      ctx.fillStyle = band; ctx.fillRect(-w, -150 * wide, w * 2, 300 * wide);
    });
    ctx.restore();
    for (let i = 0; i < 260; i += 1) {
      const y = chance(i, 91) * ground;
      const close = Math.abs((y - h * 0.2) + (chance(i, 92) * w - w * 0.62) * 0.44) < 130 ? 1.25 : 0.8;
      ctx.globalAlpha = clamp((0.16 + chance(i, 93) * 0.6) * (0.75 + 0.25 * Math.sin(time * (0.8 + chance(i, 94) * 2) + i)) * bright * close, 0, 1);
      ctx.fillStyle = chance(i, 95) > 0.8 ? "#ffe3b8" : "#ffffff";
      const r = 0.7 + chance(i, 96) * 1.2;
      ctx.fillRect(chance(i, 92) * w, y, r * 1.5, r * 1.5);
    }
    ctx.globalAlpha = 1;
    // One falls, now and then.
    if (dt > 0) {
      const turn = Math.floor(time / 9);
      const t = (time % 9) / 0.9;
      if (t < 1 && chance(turn, 97) > 0.35) {
        const [x, y] = [w * (0.35 + chance(turn, 98) * 0.55) - t * 210, h * (0.06 + chance(turn, 99) * 0.2) + t * 90];
        const tail = ctx.createLinearGradient(x, y, x + 90, y - 39);
        tail.addColorStop(0, `rgba(255,255,255,${Math.sin(t * Math.PI)})`); tail.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = tail; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 90, y - 39); ctx.stroke();
      }
    }

    // ── What was finished today, joined up ──
    const box = { x: left + (w - left) * 0.08, y: full > 700 ? 104 : 74, w: (w - left) * 0.84, h: h * (bottom ? 0.34 : 0.33) };
    const stars = this.stars().map((s) => ({ ...s, px: box.x + s.x * box.w, py: box.y + s.y * box.h }));
    const drawn = clamp((since - 0.5) / Math.max(1.2, stars.length * 0.4), 0, 1) * (stars.length - 1);
    ctx.strokeStyle = "rgba(255,214,120,.55)"; ctx.lineWidth = 1.6; ctx.setLineDash([2, 6]); ctx.lineCap = "round"; ctx.beginPath();
    stars.forEach((s, i) => {
      if (!i) { ctx.moveTo(s.px, s.py); return; }
      const part = clamp(drawn - (i - 1), 0, 1);
      if (part <= 0) return;
      const p = stars[i - 1];
      ctx.lineTo(p.px + (s.px - p.px) * part, p.py + (s.py - p.py) * part);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const face = getComputedStyle(document.body).fontFamily;
    const small = w - left < 560;
    ctx.font = `500 ${small ? 11.5 : 14}px ${face}`;
    ctx.textAlign = "center";
    /** Where names are already, so no two are written over each other. @type {number[][]} */
    const taken = [];
    stars.forEach((s, i) => {
      const on = stars.length === 1 ? 1 : clamp(drawn - i + 1, 0, 1);
      if (on <= 0) return;
      const r = (3.4 + Math.sin(time * 2 + i * 1.7) * 0.6) * on;
      const halo = ctx.createRadialGradient(s.px, s.py, 0, s.px, s.py, 24);
      halo.addColorStop(0, `rgba(255,214,120,${0.55 * on})`); halo.addColorStop(1, "rgba(255,214,120,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(s.px, s.py, 24, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff6dc";
      ctx.beginPath();
      for (let q = 0; q < 8; q += 1) { const rr = q % 2 ? r * 0.5 : r * 1.9; ctx.lineTo(s.px + Math.cos((q * Math.PI) / 4) * rr, s.py + Math.sin((q * Math.PI) / 4) * rr); }
      ctx.fill();
      // With room for it, its name.
      const room = box.w / stars.length;
      if (room > 76) {
        const most = Math.floor(room * 1.25 / (small ? 6 : 7.4));
        ctx.globalAlpha = on * 0.85; ctx.fillStyle = "#e9eef0";
        const name = s.name.length > most ? `${s.name.slice(0, most - 1).trim()}…` : s.name;
        const half = ctx.measureText(name).width / 2;
        const at = clamp(s.px, left + half + 8, w - half - 8);
        const free = (/** @type {number} */ y) => taken.every(([x, was, far]) => Math.abs(was - y) > 17 || Math.abs(x - at) > far + half + 8);
        const y = (i % 2 ? [-17, 27] : [27, -17]).map((d) => s.py + d).find(free);
        if (y != null) { ctx.fillText(name, at, y); taken.push([at, y, half]); }
        ctx.globalAlpha = 1;
      }
    });

    // ── The land in the dark ──
    [0, 1, 2].forEach((i) => {
      const foot = ground - 70 + i * 34;
      ctx.beginPath(); ctx.moveTo(-10, full);
      for (let x = -10; x <= w + 16; x += 12) {
        const a = 1 - Math.abs(wander(x / (330 - i * 70) + i * 7, this.seed + i));
        ctx.lineTo(x, foot - (a * a * 0.8 + (1 - Math.abs(wander(x / 110, this.seed + i + 9))) * 0.2) * (h * (0.24 - i * 0.06)));
      }
      ctx.lineTo(w + 16, full); ctx.closePath();
      ctx.fillStyle = c.edge[i + 1]; ctx.fill();
      ctx.save(); ctx.translate(0, 5); ctx.fillStyle = c.hill[i + 1]; ctx.fill(); ctx.restore();
    });
    const wood = new Path2D();
    for (let x = -30; x < w + 40; x += 30) {
      const i = Math.round(x / 30);
      const open = Math.min(1, Math.abs(x - mid) / ((w - left) * 0.42));
      wood.addPath(new Path2D(treePath(x + chance(i, 61) * 18, ground + 6, (60 + chance(i, 62) * 95) * (0.35 + open * 0.95) * clamp(h / 560, 0.6, 1.2))));
    }
    ctx.fillStyle = c.hill[4]; ctx.fill(wood);
    ctx.fillStyle = c.edge[4]; ctx.fillRect(0, ground, w, full);
    ctx.fillStyle = c.hill[5]; ctx.fillRect(0, ground + 5, w, full);

    // ── The fire's light on all of it ──
    const flick = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 14.3) * 0.025 + this.leap * 0.4;
    const fx = mid + 10 * k;
    const fy = ground + 5;
    this.fire = { x: fx, y: fy };
    if (heat > 0.02) {
      const light = ctx.createRadialGradient(fx, fy - 14 * k, 4, fx, fy - 14 * k, 190 * k * flick);
      light.addColorStop(0, `rgba(255,176,82,${0.5 * heat})`); light.addColorStop(0.35, `rgba(255,140,60,${0.17 * heat})`); light.addColorStop(1, "rgba(255,130,50,0)");
      ctx.fillStyle = light; ctx.beginPath(); ctx.arc(fx, fy - 14 * k, 190 * k * flick, 0, 7); ctx.fill();
    }

    // The tent, lit from inside.
    const tx = mid - 112 * k;
    const lamp = 0.8 + Math.sin(time * 1.1) * 0.06;
    const shade = ctx.createRadialGradient(tx, ground - 18 * k, 4, tx, ground - 18 * k, 74 * k);
    shade.addColorStop(0, `rgba(255,214,130,${0.3 * lamp})`); shade.addColorStop(1, "rgba(255,214,130,0)");
    ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(tx, ground - 18 * k, 74 * k, 0, 7); ctx.fill();
    ctx.fillStyle = mix("#7a2a12", "#c9461b", 0.35 + heat * 0.3); ctx.beginPath(); ctx.moveTo(tx - 46 * k, ground + 6); ctx.lineTo(tx - 8 * k, ground - 46 * k); ctx.lineTo(tx + 22 * k, ground + 6); ctx.fill();
    ctx.fillStyle = mix("#a83a14", "#ee6a34", 0.3 + heat * 0.5); ctx.beginPath(); ctx.moveTo(tx - 8 * k, ground - 46 * k); ctx.lineTo(tx + 22 * k, ground + 6); ctx.lineTo(tx + 52 * k, ground + 6); ctx.fill();
    ctx.fillStyle = mix("#ffb84d", "#ffe3a0", lamp); ctx.beginPath(); ctx.moveTo(tx - 6 * k, ground - 32 * k); ctx.lineTo(tx - 20 * k, ground + 6); ctx.lineTo(tx + 9 * k, ground + 6); ctx.fill();

    // A log, the two of them, and the fire. (After it is out: into the tent.)
    if (heat > 0.25) {
      limb(ctx, [[mid - 48 * k, fy - 4 * k], [mid - 20 * k, fy - 4 * k]], 9 * k, "#4a2c16");
      ctx.fillStyle = "#8a5a30"; ctx.beginPath(); ctx.ellipse(mid - 16 * k, fy - 4 * k, 3 * k, 4.4 * k, 0, 0, 7); ctx.fill();
      drawSitter(ctx, mid - 33 * k, fy, k, 1, time, suit);
      drawSleepingDog(ctx, mid + 54 * k, fy + 1, k, time, suit);
    }
    for (let i = 0; i < 7; i += 1) { ctx.fillStyle = i % 2 ? "#41535a" : "#2f4047"; ctx.beginPath(); ctx.ellipse(fx + (i - 3) * 6.4 * k, fy + 1 * k - Math.abs(Math.sin(i * 1.05)) * 0, 4 * k, 3 * k, 0, 0, 7); ctx.fill(); }
    if (heat > 0.04) flames(ctx, fx, fy - 1 * k, k * (0.25 + heat * 0.75) * (1 + this.leap * 0.9), time, 1.1);
    else { ctx.fillStyle = "#d9572f"; ctx.globalAlpha = 0.5 + Math.sin(time * 2) * 0.2; ctx.beginPath(); ctx.ellipse(fx, fy - 2 * k, 7 * k, 2 * k, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    limb(ctx, [[fx - 13 * k, fy], [fx + 11 * k, fy - 4 * k]], 4.6 * k, "#5a3418");
    limb(ctx, [[fx + 13 * k, fy], [fx - 10 * k, fy - 4 * k]], 4.6 * k, "#3d220d");

    // Sparks from it, or smoke.
    if (dt > 0 && Math.random() < dt * (heat > 0.3 ? 9 : 14)) {
      this.sparks.push({ x: fx + (Math.random() - 0.5) * 14 * k, y: fy - 16 * k, vx: (Math.random() - 0.5) * 16, vy: -(34 + Math.random() * 60), life: 1.6 + Math.random() * 1.8, d: Math.random() * 6 });
      if (heat > 0.3 && Math.random() < 0.4) sound.crackle();
    }
    for (const s of this.sparks) {
      s.life -= dt; s.x += (s.vx + Math.sin(time * 3 + s.d) * 12) * dt; s.y += s.vy * dt;
      const a = clamp(s.life, 0, 1);
      if (heat > 0.3) { ctx.fillStyle = `rgba(255,${170 + Math.round(a * 60)},90,${a})`; ctx.beginPath(); ctx.arc(s.x, s.y, 1.1 + a * 0.9, 0, 7); ctx.fill(); } else { ctx.fillStyle = `rgba(190,205,212,${a * 0.1})`; ctx.beginPath(); ctx.arc(s.x, s.y, (4 - s.life) * 7 * (k / 2), 0, 7); ctx.fill(); }
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

    // The nearest trees, dark against the light.
    const near = new Path2D();
    [[0.02, 1.25], [0.13, 0.86], [0.9, 1], [1.0, 1.35]].forEach(([at, tall], i) => {
      near.addPath(new Path2D(treePath(left + (w - left) * at + (i < 2 && !left ? 0 : 0), full - bottom + 40, h * 0.42 * tall)));
    });
    ctx.fillStyle = "#04121a"; ctx.fill(near);
  }
}
