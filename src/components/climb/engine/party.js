// @ts-check
/**
 * @file The climber and the dog on an expedition's mountain. The mountain
 * is as tall as the way is long, so they have a small canvas of their own
 * that goes where they go.
 */
import { gloomNow, skyNow } from "@/hooks/useSky";
import { coloursNow, see } from "./stage";
import { drawClimber, drawDog, kit } from "./figures";

/** How big their canvas is, and where in it their feet are. */
export const BOX = { w: 300, h: 210, x: 150, y: 158 };

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const toward = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ rate, /** @type {number} */ dt) => (dt ? from + (to - from) * (1 - Math.exp(-rate * dt)) : to);

export class PartyScene {
  constructor() {
    /** The way: a place for every part of it, 0 at its foot. @type {(t: number) => number[]} */
    this.at = () => [0, 0];
    this.length = 1;
    this.goal = 0;
    this.t = NaN;
    this.dogT = NaN;
    this.k = 1.05;
    this.dir = 1;
    this.dogDir = 1;
    this.phase = 0;
    this.dogPhase = 0;
    this.walking = 0;
    this.steep = 0;
    this.cheering = 0;
    this.cheer = 0;
    this.hop = 0;
    /** @type {{ x: number, y: number, vx: number, vy: number, life: number, colour: string, turn: number }[]} */
    this.bits = [];
    /** Told where they are, as they go. @type {(x: number, y: number, going: boolean) => void} */
    this.onMove = () => {};
    this.onArrive = () => {};
    this.moving = () => this.walking > 0.02 || this.cheering > 0 || this.bits.length > 0;
    this.frame = this.frame.bind(this);
  }

  /** Where they stand in the picture right now. */
  where() { return this.at(Number.isNaN(this.t) ? this.goal : this.t); }

  still() { this.t = this.goal; this.dogT = Math.max(0, this.goal - 40 / this.length); const [x, y] = this.where(); this.onMove(x, y, false); }

  /** Something good happened. @param {string[]} colours @param {number} many */
  celebrate(colours, many = 26) {
    this.cheering = many > 40 ? 5 : 2;
    this.hop = 1.2;
    for (let i = 0; i < many; i += 1) this.bits.push({ x: BOX.x, y: BOX.y - 50, vx: (Math.random() - 0.5) * 260, vy: -90 - Math.random() * 190, life: 1.6 + Math.random() * 0.9, colour: colours[i % colours.length], turn: Math.random() * 6 });
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    ctx.clearRect(0, 0, w, h);
    if (Number.isNaN(this.t)) { this.t = this.goal; this.dogT = Math.max(0, this.goal - 46 / this.length); }
    const gap = (this.goal - this.t) * this.length;
    const going = Math.abs(gap) > 0.8;
    // A long way to go is gone faster.
    const pace = clamp(Math.abs(gap) * 0.9, 74, 420);
    const [bx, by] = this.at(this.t);
    this.t = going ? this.t + (Math.sign(gap) * Math.min(Math.abs(gap), pace * dt)) / this.length : this.goal;
    const [x, y] = this.at(this.t);
    const [dx, dy] = [x - bx, y - by];
    const far = Math.hypot(dx, dy);
    const { k } = this;
    this.phase += far / (44 * k);
    if (going && Math.abs(dx) > 0.03) this.dir = Math.sign(dx);
    if (going) this.gone = true;
    else if (this.gone) { this.gone = false; this.cheering = Math.max(this.cheering, 1.5); this.hop = 1.1; this.onArrive(); }
    this.walking = toward(this.walking, going ? 1 : 0, 9, dt);
    // Hands on the rock where it goes straight up.
    this.steep = toward(this.steep, going && far > 0.01 ? clamp((Math.abs(dy) / far - 0.8) * 4.5, 0, 0.8) : 0, 7, dt);
    this.cheering = Math.max(0, this.cheering - dt);
    this.cheer = toward(this.cheer, this.cheering > 0 && !going ? 1 : 0, 9, dt);
    this.hop = Math.max(0, this.hop - dt);
    this.onMove(x, y, going);

    const dogBefore = this.at(this.dogT);
    const dogGoal = clamp(this.t - 46 / this.length, 0, 1);
    const lag = (dogGoal - this.dogT) * this.length;
    this.dogT += (Math.sign(lag) * Math.min(Math.abs(lag), Math.max(90, Math.abs(lag) * 2.4) * dt)) / this.length;
    const dog = this.at(this.dogT);
    const run = Math.hypot(dog[0] - dogBefore[0], dog[1] - dogBefore[1]);
    this.dogPhase += run / (50 * k);
    if (Math.abs(dog[0] - dogBefore[0]) > 0.03) this.dogDir = Math.sign(dog[0] - dogBefore[0]);

    const c = coloursNow();
    const suit = kit(c.dark);
    const flat = (/** @type {number} */ px, /** @type {number} */ py) => (/** @type {number} */ d) => /** @type {[number, number]} */ ([px + d * k, py]);
    // At the foot the dog waits beside them rather than on top of them.
    const [ox, oy] = this.dogT <= 0.0001 && this.t <= 0.0001 ? [44, 0] : [dog[0] - x, dog[1] - y];
    if (!c.up) {
      const light = ctx.createRadialGradient(BOX.x + this.dir * 14, BOX.y - 40, 2, BOX.x + this.dir * 14, BOX.y - 40, 74);
      light.addColorStop(0, "rgba(255,216,130,.5)"); light.addColorStop(1, "rgba(255,216,130,0)");
      ctx.fillStyle = light; ctx.beginPath(); ctx.arc(BOX.x + this.dir * 14, BOX.y - 40, 74, 0, 7); ctx.fill();
    }
    const leap = this.hop ? Math.abs(Math.sin(this.hop * 9)) * 9 : 0;
    drawDog(ctx, { ground: flat(BOX.x + ox, BOX.y + oy - leap), k: k * 0.92, dir: this.dogT <= 0.0001 && this.t <= 0.0001 ? -1 : this.dogDir, phase: this.dogPhase, moving: clamp(run * 2, 0, 1), time, c: suit, sitting: run > 0.05 ? 0 : 1 });
    drawClimber(ctx, { ground: flat(BOX.x, BOX.y), k, dir: this.dir, phase: this.phase, moving: this.walking, steep: this.steep, time, c: suit, cheer: this.cheer, cold: skyNow().season === "winter" || gloomNow() > 0.6 ? 0.9 : 0 });

    for (const bit of this.bits) {
      bit.life -= dt; bit.vy += 260 * dt; bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.turn += dt * 6;
      ctx.save(); ctx.translate(bit.x, bit.y); ctx.rotate(bit.turn); ctx.fillStyle = see(bit.colour, clamp(bit.life, 0, 1)); ctx.fillRect(-4, -2.6, 8, 5.2 * Math.abs(Math.cos(bit.turn))); ctx.restore();
    }
    this.bits = this.bits.filter((bit) => bit.life > 0 && bit.y < h + 20);
  }
}
