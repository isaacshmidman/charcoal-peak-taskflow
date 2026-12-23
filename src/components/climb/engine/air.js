// @ts-check
/**
 * @file What is in the air over a page: the season (snow, blossom, turning
 * leaves, fireflies on a summer night) and the weather, which is what is
 * late (`gloomNow`). Few and small, so the words under them are never hard
 * to read.
 */
import { gloomNow, skyNow } from "@/hooks/useSky";

const between = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/** @typedef {{ x: number, y: number, z: number, d: number, turn: number, spin: number, colour: string }} Bit  `x`, `y`: 0 to 1 across the window. `z`: how near, 0.4 to 1 */

const LEAVES = ["#cf6a2a", "#e0a030", "#b5482a", "#d98a3a"];
const PETALS = ["#f6c3d0", "#ffe3ea", "#f3aebf"];

/** @returns {Bit} */
const bit = (/** @type {string[]} */ colours) => ({ x: Math.random(), y: Math.random(), z: between(0.4, 1), d: between(0, 9), turn: between(0, TAU), spin: between(-1.4, 1.4), colour: colours[Math.floor(Math.random() * colours.length)] });

export class AirScene {
  constructor() {
    this.snow = Array.from({ length: 150 }, () => bit(["#ffffff"]));
    this.rain = Array.from({ length: 130 }, () => bit(["#ffffff"]));
    this.leaves = Array.from({ length: 11 }, () => bit(LEAVES));
    this.petals = Array.from({ length: 14 }, () => bit(PETALS));
    this.flies = Array.from({ length: 16 }, () => bit(["#ffe07a"]));
    this.butterfly = { x: -0.1, y: 0.4, d: 0 };
    /** Drawn no finer than the page: nothing here has an edge to lose. */
    this.sharp = 1;
    this.moving = () => gloomNow() > 0.12;
    this.frame = this.frame.bind(this);
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    ctx.clearRect(0, 0, w, h);
    const { season, up } = skyNow();
    const gloom = gloomNow();
    const room = Math.min(1.25, (w * h) / 1_300_000);
    const gust = (14 + Math.sin(time * 0.31) * 12 + Math.sin(time * 0.9) * 6) * (1 + gloom * 5);

    if (season === "winter") {
      const many = Math.min(this.snow.length, Math.round((30 + gloom * 130) * room));
      ctx.fillStyle = "rgba(255,255,255,.82)";
      ctx.beginPath();
      for (let i = 0; i < many; i += 1) {
        const f = this.snow[i];
        f.x += ((gust * f.z + Math.sin(time * 0.9 + f.d) * 11) * dt) / w;
        f.y += ((22 + gloom * 90) * f.z * dt) / h;
        this.round(f);
        const r = 0.7 + f.z * 1.5;
        ctx.moveTo(f.x * w + r, f.y * h); ctx.arc(f.x * w, f.y * h, r, 0, 7);
      }
      ctx.fill();
      return;
    }

    if (gloom > 0.05) {
      const many = Math.round(this.rain.length * gloom * room);
      ctx.strokeStyle = "rgba(168,198,212,.42)"; ctx.lineWidth = 1.1; ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < many; i += 1) {
        const f = this.rain[i];
        const fall = (520 + f.z * 420) * dt;
        f.x += (gust * 1.6 * f.z * dt) / w; f.y += fall / h;
        this.round(f);
        const long = 7 + f.z * 11;
        ctx.moveTo(f.x * w, f.y * h); ctx.lineTo(f.x * w - (gust * 1.6 * long) / 700, f.y * h - long);
      }
      ctx.stroke();
    }

    if (season === "autumn" || season === "spring") {
      const leaf = season === "autumn";
      const all = leaf ? this.leaves : this.petals;
      for (let i = 0; i < Math.ceil(all.length * Math.min(1, room * 1.2)); i += 1) {
        const f = all[i];
        f.x += ((gust * 1.5 * f.z + Math.sin(time * 1.1 + f.d) * 24) * dt) / w;
        f.y += (((leaf ? 24 : 16) + Math.cos(time * 1.7 + f.d) * 11) * f.z * dt) / h;
        f.turn += f.spin * dt;
        this.round(f);
        const r = (leaf ? 3.4 : 2.3) + f.z * (leaf ? 3.4 : 1.8);
        ctx.save(); ctx.translate(f.x * w, f.y * h); ctx.rotate(f.turn); ctx.scale(1, 0.35 + Math.abs(Math.sin(time * 1.6 + f.d)) * 0.65);
        ctx.globalAlpha = 0.85; ctx.fillStyle = f.colour;
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(0, -r * 0.95, r, 0); ctx.quadraticCurveTo(0, r * 0.95, -r, 0); ctx.fill();
        ctx.restore();
      }
    }

    if (season === "summer" && !up) {
      for (let i = 0; i < Math.ceil(this.flies.length * Math.min(1, room * 1.2)); i += 1) {
        const f = this.flies[i];
        const x = (f.x + Math.sin(time * 0.17 + f.d) * 0.03) * w;
        const y = (0.42 + f.y * 0.55 + Math.sin(time * 0.29 + f.d * 2) * 0.02) * h;
        const on = Math.max(0, Math.sin(time * (0.7 + f.z * 0.5) + f.d * 3)) ** 3;
        if (on < 0.02) continue;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 11);
        glow.addColorStop(0, `rgba(255,232,140,${0.85 * on})`); glow.addColorStop(0.25, `rgba(255,220,110,${0.3 * on})`); glow.addColorStop(1, "rgba(255,220,110,0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
      }
    }
    if ((season === "summer" || season === "spring") && up && gloom < 0.3) {
      const b = this.butterfly;
      b.x += ((26 + Math.sin(time * 0.8) * 20) * dt) / w;
      if (b.x > 1.3) { b.x = -0.25; b.y = between(0.25, 0.6); }
      const x = b.x * w;
      const y = (b.y + Math.sin(time * 0.9) * 0.05 + Math.sin(time * 2.3) * 0.02) * h;
      const beat = Math.abs(Math.sin(time * 9));
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.2 + Math.sin(time * 1.3) * 0.2);
      ctx.fillStyle = "#e2521f";
      [-1, 1].forEach((side) => { ctx.beginPath(); ctx.ellipse(-1, side * 4 * beat, 4.4, 4.2 * beat + 0.4, side * 0.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(-5, side * 3 * beat, 2.8, 2.8 * beat + 0.3, 0, 0, 7); ctx.fill(); });
      ctx.fillStyle = "#3a2417"; ctx.beginPath(); ctx.roundRect(-6.5, -0.8, 9, 1.6, 0.8); ctx.fill();
      ctx.restore();
    }
  }

  /** Off one side and in at the other. @param {Bit} f */
  round(f) {
    if (f.x > 1.03) f.x -= 1.06; else if (f.x < -0.03) f.x += 1.06;
    if (f.y > 1.03) { f.y -= 1.06; f.x = Math.random(); }
  }
}
