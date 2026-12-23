// @ts-check
/**
 * @file The mountain of the day, drawn: the real sky with the sun or moon
 * where it is, far ranges sinking as you climb, a sea of cloud to come out
 * above, the ground itself with its forest, rock and snow, the weather, and
 * the climber on the way up with a dog.
 *
 * What moves it is small: which ledge the climber is at (`setRoute`), and
 * what the person is looking at (`look`, `setWhole`). Everything else is
 * worked out here each frame.
 */
import { mix } from "@/lib/sun";
import { treePath } from "@/lib/sky";
import { buildTrail, chance, wander } from "@/lib/climb/terrain";
import * as sound from "@/lib/climb/sound";
import { coloursNow, see } from "./stage";
import { drawClimber, drawDog, drawSitter, drawSleepingDog, kit, limb } from "./figures";

/** The climber is drawn a little larger than life. */
const BIG = 1.42;
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const smooth = (/** @type {number} */ t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const toward = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ rate, /** @type {number} */ dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

/** Far ranges, farthest first. `p`: how much of the climber's movement they show. */
const RANGES = [
  { p: 0.035, base: 0.68, tall: 330, wide: 430, on: 0, lift: 0.16 },
  { p: 0.08, base: 0.76, tall: 270, wide: 330, on: 1, lift: 0.3 },
  { p: 0.17, base: 0.88, tall: 220, wide: 270, on: 2, lift: 0.5 },
  { p: 0.32, base: 1.06, tall: 210, wide: 240, on: 3, lift: 0.78 },
];

/** How high a far range stands at `x`: sharp tops, round valleys. @param {number} x @param {number} seed */
function peaks(x, seed) {
  const a = 1 - Math.abs(wander(x, seed));
  const b = 1 - Math.abs(wander(x * 2.3 + 7, seed + 1));
  const c = wander(x * 7.1, seed + 2);
  return a * a * 0.72 + b * 0.24 + c * 0.05;
}

export class TrailScene {
  constructor() {
    this.trail = buildTrail([], 1);
    /** @type {{ id: string, done: boolean, late: boolean, colour: string }[]} */
    this.stops = [];
    this.at = 0;
    this.s = this.trail.ledges[0].s;
    this.goal = this.s;
    this.speed = 0;
    this.phase = 0;
    this.walking = 0;
    this.steep = 0;
    this.dir = 1;
    this.dogS = this.s - 60;
    this.dogPhase = 0;
    this.dogWalking = 0;
    this.cam = { x: 0, h: 0, z: 1 };
    this.placed = false;
    /** What the person is looking at along the ground, or null: the climber. @type {number | null} */
    this.eye = null;
    this.whole = false;
    this.intro = 0;
    this.gloom = 0;
    this.gloomGoal = 0;
    this.cheer = 0;
    this.party = 0;
    this.winter = false;
    this.empty = true;
    /** @type {{ x: number, y: number, z: number, d: number }[]} */
    this.flakes = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random(), d: Math.random() * 6 }));
    /** @type {{ x: number, y: number, vx: number, vy: number, spin: number, turn: number, colour: string, life: number }[]} */
    this.bits = [];
    /** Hearts, from a dog that was patted. @type {{ x: number, y: number, t: number, d: number }[]} */
    this.love = [];
    this.hearts = 0;
    this.wave = 0;
    /** @type {[number, number] | null} */
    this.dogAt = null;
    /** @type {[number, number] | null} */
    this.climberAt = null;
    /** Trees and stones thrown up by boots. @type {{ x: number, h: number, vx: number, vh: number, life: number }[]} */
    this.dust = [];
    /** @type {import("./stage").Colours | null} */
    this.colours = null;
    this.read = 0;
    this.flash = 0;
    /** Where each ledge is on the screen, for the signs. @type {(places: { x: number, y: number }[], view: { z: number, whole: boolean, climber: { x: number, y: number }, moving: boolean, reached: number }) => void} */
    this.onFrame = () => {};
    /** @type {(at: number) => void} */
    this.onArrive = () => {};
    this.arrived = -1;
    this.frame = this.frame.bind(this);
    this.moving = this.moving.bind(this);
    this.still = this.still.bind(this);
  }

  /**
   * @param {{ stops: { id: string, metres: number, done: boolean, late: boolean, colour: string }[], at: number, seed: number, late: number, winter: boolean, partway?: number }} route
   */
  setRoute({ stops, at, seed, late, winter, partway = 0 }) {
    const first = this.arrived < 0;
    const was = this.at;
    // How far between which two ledges the climber stands, to stand there again on the new ground.
    const { ledges } = this.trail;
    let k = 0;
    while (k < ledges.length - 2 && this.s > ledges[k + 1].s) k += 1;
    const span = ledges[k + 1] ? ledges[k + 1].s - ledges[k].s : 1;
    const part = ledges[k + 1] ? clamp((this.s - ledges[k].s) / span, 0, 1) : 0;

    this.trail = buildTrail(stops, seed);
    this.stops = stops;
    this.at = at;
    this.empty = stops.length === 0;
    this.winter = winter;
    this.gloomGoal = Math.min(1, late / 7);
    const next = this.trail.ledges;
    const spot = (/** @type {number} */ i, /** @type {number} */ t) => {
      const a = next[Math.min(i, next.length - 1)].s;
      const b = next[Math.min(i + 1, next.length - 1)].s;
      return a + (b - a) * t;
    };
    this.goal = spot(at, Math.min(0.9, partway));
    if (first) {
      this.s = this.goal;
      this.dogS = this.s - 58;
      this.gloom = this.gloomGoal;
      this.arrived = at;
    } else {
      this.s = spot(k, part);
      this.dogS = Math.min(this.dogS, this.s - 40);
      if (at > was) this.eye = null;
    }
  }

  /** Let the person look along the mountain. @param {number} by  screen pixels */
  look(by) {
    const { ledges } = this.trail;
    const from = this.eye ?? this.s;
    this.eye = clamp(from + by / this.cam.z, ledges[0].s - 300, ledges[ledges.length - 1].s + 320);
    this.whole = false;
    this.intro = 0;
  }
  /** Look at one ledge, or (null) back at the climber. @param {number | null} index */
  lookAt(index) {
    this.whole = false;
    this.intro = 0;
    this.eye = index == null ? null : this.trail.ledges[clamp(index, 0, this.trail.ledges.length - 1)].s;
  }
  /** @param {boolean} on */
  setWhole(on) { this.whole = on; this.eye = null; this.intro = 0; }
  /** Begin with the whole mountain, then come down to the climber. */
  open() { this.intro = 3.4; }
  /** The top: flags in the air, and a step back to see it all. */
  celebrate() {
    this.party = 7;
    this.cheer = 1;
    this.burst = true;
    sound.top();
  }
  /** A pat for the dog, or a wave from the climber, when that is where the press was. @param {number} x @param {number} y */
  pet(x, y) {
    if (this.dogAt && Math.hypot(x - this.dogAt[0], y - this.dogAt[1]) < 34) { this.hearts = 5; sound.yip(); return true; }
    if (this.climberAt && Math.hypot(x - this.climberAt[0], y - this.climberAt[1]) < 46) { this.wave = 1.6; return true; }
    return false;
  }
  /** Something small happened here. @param {string[]} colours */
  pop(colours) { this.pending = colours; }

  moving() { return this.speed > 1 || this.wave > 0 || this.love.length > 0 || this.party > 0 || this.intro > 0 || this.bits.length > 0 || Math.abs((this.wantX ?? 0) - this.cam.x) > 1.5 || this.gloom > 0.3; }

  /** Everything where it comes to rest, for someone who wants less motion. */
  still() {
    this.s = this.goal;
    this.dogS = this.s - 58;
    this.intro = 0; this.party = 0; this.speed = 0; this.walking = 0;
    this.gloom = this.gloomGoal;
    this.placed = false;
    if (this.arrived !== this.at) { this.arrived = this.at; this.onArrive(this.at); }
  }

  /** @param {number} dt @param {{ w: number, h: number }} size @param {number} time */
  move(dt, { w, h }, time) {
    const { trail } = this;
    // The walk: up to speed, and slowing into the ledge.
    const left = this.goal - this.s;
    const far = Math.abs(left);
    const cruise = clamp(far / 1.5, 150, 520) * (this.steep > 0.5 ? 0.62 : 1);
    const want = far < 0.6 ? 0 : Math.min(cruise, 26 + far * 2.6);
    this.speed = toward(this.speed, want, want > this.speed ? 3.2 : 9, dt);
    if (far > 0.6) {
      this.dir = left > 0 ? 1 : -1;
      const step = Math.min(far, this.speed * dt);
      this.s += step * this.dir;
      const before = Math.floor(this.phase * 2);
      this.phase += step / (62 * BIG * 0.74) * (1 + this.steep * 0.5);
      if (Math.floor(this.phase * 2) !== before) {
        const [x, hh] = trail.along(this.s);
        const snowy = hh > this.snowline();
        sound.step(snowy);
        for (let i = 0; i < 3; i += 1) this.dust.push({ x: x - this.dir * 6, h: hh + 1, vx: (Math.random() - 0.7) * 40 * this.dir, vh: 20 + Math.random() * 45, life: 0.5 });
      }
    } else if (this.arrived !== this.at) {
      this.speed = 0;
      this.arrived = this.at;
      this.dir = 1;
      this.onArrive(this.at);
    }
    this.walking = toward(this.walking, far > 0.6 ? 1 : 0, 9, dt);
    const [ax, ah] = trail.along(this.s - 16);
    const [bx, bh] = trail.along(this.s + 20);
    this.steep = toward(this.steep, smooth(((bh - ah) / Math.max(1, bx - ax) - 1.15) / 0.8), 8, dt);

    // The dog keeps up, a little behind.
    const heel = this.s - this.dir * 60;
    const gap = heel - this.dogS;
    const trot = Math.abs(gap) < 3 ? 0 : clamp(Math.abs(gap) * 3.4, 0, 620);
    this.dogS += Math.sign(gap) * Math.min(Math.abs(gap), trot * dt);
    this.dogPhase += (trot * dt) / 78;
    this.dogWalking = toward(this.dogWalking, trot > 20 ? 1 : 0, 9, dt);

    // The weather comes and goes with what is late.
    this.gloom = toward(this.gloom, this.gloomGoal, 0.7, dt);
    this.party = Math.max(0, this.party - dt);
    this.wave = Math.max(0, (this.wave || 0) - dt);
    this.cheer = toward(this.cheer, this.party > 0.6 || this.wave > 0 ? 1 : 0, 6, dt);
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt);

    // Where to look from.
    const narrow = w < 700;
    const near = narrow ? 0.7 : clamp(w / 1500, 0.74, 1.06);
    const [cx, ch] = trail.along(this.eye ?? this.s);
    const span = trail.summit.x + 700;
    const fit = clamp(Math.min((w * 0.94) / span, (h * 0.6) / (trail.height + 160)), 0.07, near * 0.8);
    const wide = { x: trail.summit.x / 2 + 40, h: trail.height * 0.42 + 40 / fit * 0.2, z: fit };
    const close = { x: cx + (w * (narrow ? 0.16 : 0.13)) / near, h: ch + (h * (narrow ? 0.1 : 0.12)) / near, z: near };
    // A tall way up next: look up it.
    const next = trail.ledges[this.at + 1];
    if (next && this.eye == null) close.h += clamp((next.h - ch) * near - h * 0.34, 0, h * 0.15) / near;
    if (this.party > 0) { close.z = near * 0.78; close.h += 60; close.x -= 60; }
    const back = this.whole ? 1 : smooth(this.intro / 2.3);
    const goal = {
      z: Math.exp(Math.log(close.z) * (1 - back) + Math.log(wide.z) * back),
      x: close.x * (1 - back) + wide.x * back,
      h: close.h * (1 - back) + wide.h * back,
    };
    this.wantX = goal.x;
    if (!this.placed || this.intro > 2.4) { Object.assign(this.cam, goal); this.placed = true; } else {
      const rate = this.intro > 0 ? 9 : this.eye != null ? 9 : this.speed > 5 ? 4.6 : 3.2;
      this.cam.x = toward(this.cam.x, goal.x, rate, dt);
      this.cam.h = toward(this.cam.h, goal.h, rate, dt);
      this.cam.z *= Math.exp(Math.log(goal.z / this.cam.z) * (1 - Math.exp(-3.4 * dt)));
    }

    for (const d of this.dust) { d.x += d.vx * dt; d.h += d.vh * dt; d.vh -= 190 * dt; d.life -= dt; }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 210 * dt; b.vx *= 1 - 1.4 * dt; b.vy *= 1 - 1.1 * dt; b.turn += b.spin * dt; b.life -= dt; }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < h + 40);
    if (this.gloom > 0.85 && this.flash <= 0 && chance(Math.floor(time / 14), 5) > 0.5 && time % 14 < 0.05) this.flash = 0.5;
    this.flash = Math.max(0, this.flash - dt);
  }

  snowline() { return Math.max(this.winter ? 190 : 620, this.trail.height * (this.winter ? 0.22 : 0.62)); }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, size, dt, time) {
    if (!this.colours || time - this.read > 1.5 || dt === 0) { this.colours = coloursNow(); this.read = time; }
    this.move(dt, size, time);
    const { w, h } = size;
    const { trail, cam } = this;
    const c = /** @type {import("./stage").Colours} */ (this.colours);
    const { z } = cam;
    const eyeX = w * 0.5;
    const eyeY = h * 0.56;
    const X = (/** @type {number} */ x) => eyeX + (x - cam.x) * z;
    const Y = (/** @type {number} */ up) => eyeY - (up - cam.h) * z;
    const wide = clamp((0.62 - z) / 0.4, 0, 1);
    const high = clamp((cam.h - 80) / Math.max(1100, trail.height), 0, 1) * (1 - wide * 0.6);
    const gloom = this.gloom;

    // ── The sky ──
    const deep = c.dark ? mix(c.hill[5], "#02060c", 0.5) : mix(c.sky[0], "#3f86b4", 0.75);
    const grey = c.dark ? "#1a2831" : "#aebfc4";
    const shade = (/** @type {string} */ hex, /** @type {number} */ much = 0.75) => (gloom > 0.02 ? mix(hex, grey, gloom * much) : hex);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, shade(mix(c.sky[0], deep, high * 0.75)));
    sky.addColorStop(0.55, shade(mix(c.sky[1], c.sky[0], high * 0.4)));
    sky.addColorStop(0.95, shade(c.sky[2], 0.6));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const stars = clamp(c.stars + (c.dark ? high * 0.5 : 0), 0, 1) * (1 - gloom * 0.8);
    if (stars > 0.03) {
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 120; i += 1) {
        const y = chance(i, 41) ** 1.3 * h * 0.8;
        ctx.globalAlpha = stars * (0.25 + chance(i, 43) * 0.6) * (0.75 + 0.25 * Math.sin(time * 1.4 + i));
        ctx.fillRect(chance(i, 42) * w, y, 1 + chance(i, 44) * 1.3, 1 + chance(i, 44) * 1.3);
      }
      ctx.globalAlpha = 1;
    }

    // ── The sun or the moon, where it really is ──
    const sunX = w * (0.12 + c.progress * 0.76);
    const sunY = h * (0.5 - Math.sin(Math.PI * c.progress) * 0.3) + high * h * 0.05;
    const r = Math.min(46, 24 + w * 0.018);
    const dim = 1 - gloom * 0.75;
    if (this.party > 0 || c.up) {
      const many = 14;
      const power = (this.party > 0 ? smooth(this.party / 1.5) * 0.2 : 0.045) * dim;
      ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(time * 0.05);
      ctx.fillStyle = see(c.glow, power);
      for (let i = 0; i < many; i += 1) {
        ctx.rotate((Math.PI * 2) / many);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 1.3, -w * 0.085); ctx.lineTo(w * 1.3, w * 0.085); ctx.fill();
      }
      ctx.restore();
    }
    const glow = ctx.createRadialGradient(sunX, sunY, r * 0.5, sunX, sunY, r * 4.2);
    glow.addColorStop(0, see(c.glow, (c.up ? 0.75 : 0.3) * dim)); glow.addColorStop(1, see(c.glow, 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sunX, sunY, r * 4.2, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.35 + dim * 0.65;
    ctx.fillStyle = c.body; ctx.beginPath(); ctx.arc(sunX, sunY, r, 0, 7); ctx.fill();
    if (!c.up) {
      ctx.fillStyle = "rgba(150,146,116,.3)";
      [[-0.25, -0.25, 0.21], [0.3, 0.25, 0.15], [-0.35, 0.35, 0.1]].forEach(([a, b, q]) => { ctx.beginPath(); ctx.arc(sunX + a * r, sunY + b * r, q * r, 0, 7); ctx.fill(); });
    }
    ctx.globalAlpha = 1;

    // ── Clouds high up ──
    const cloudAt = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s) => {
      ctx.beginPath(); ctx.roundRect(x, y, 130 * s, 28 * s, 14 * s); ctx.arc(x + 46 * s, y + 3 * s, 23 * s, 0, 7); ctx.arc(x + 84 * s, y + 5 * s, 16 * s, 0, 7); ctx.fill();
    };
    const many = 5 + Math.round(gloom * 9);
    ctx.fillStyle = shade(c.cloud, 0.55);
    for (let i = 0; i < many; i += 1) {
      const s = (0.55 + chance(i, 8) * 0.8) * (w < 700 ? 0.7 : 1) * (1 + gloom * 0.9);
      const run = w + 420;
      const x = ((chance(i, 9) * run + time * (4 + chance(i, 10) * 7 + gloom * 16) - cam.x * 0.05 * z) % run + run) % run - 260;
      ctx.globalAlpha = (c.dark ? 0.5 : 0.8) - chance(i, 12) * 0.25;
      cloudAt(x, h * (0.12 + chance(i, 11) * 0.3) + high * h * 0.12, s);
    }
    ctx.globalAlpha = 1;

    // ── The far ranges, sinking as you climb ──
    const seaAt = trail.height * 0.5 + 120;
    const seaShows = trail.height > 640 ? clamp((cam.h - seaAt + 160) / 260, 0, 1) * (1 - wide) : 0;
    RANGES.forEach((range, i) => {
      const zz = 1 - (1 - z) * range.p * 1.6;
      const down = h * range.base + cam.h * range.p * range.lift * 1.7;
      if (down - range.tall * zz > h + 20) return;
      const line = new Path2D();
      line.moveTo(-10, h + 10);
      for (let sx = -10; sx <= w + 14; sx += 9) {
        const wx = (sx - eyeX) / zz + cam.x * range.p;
        line.lineTo(sx, down - peaks(wx / range.wide + i * 31, trail.seed % 9973 + i * 17) * range.tall * zz);
      }
      line.lineTo(w + 14, h + 10);
      line.closePath();
      ctx.fillStyle = shade(c.edge[range.on], 0.5); ctx.fill(line);
      ctx.save(); ctx.translate(0, 8); ctx.fillStyle = shade(c.hill[range.on], 0.5); ctx.fill(line); ctx.restore();
      // The sea of cloud lies between the far ones and the near.
      if (i === 1 && seaShows > 0) this.sea(ctx, w, h, time, seaShows, c, cam, shade);
    });

    // ── The mountain itself ──
    const from = Math.max(trail.from, cam.x - eyeX / z - 80);
    const to = Math.min(trail.to, cam.x + (w - eyeX) / z + 80);
    const step = Math.max(8, 5 / z);
    const treeline = Math.max(520, trail.height * 0.55);
    const snow = this.snowline();

    // Trees on the ridge, behind the ground.
    const behind = new Path2D();
    const gap = 42;
    for (let k = Math.floor(from / gap); k * gap < to; k += 1) {
      const x = (k + chance(k, 3) * 0.8) * gap;
      const up = trail.heightAt(x);
      const thin = 1 - clamp(up / treeline, 0, 1);
      if (chance(k, 4) > thin * 0.72 + (up < treeline * 0.4 ? 0.14 : 0)) continue;
      if (trail.ledges.some((l) => Math.abs(l.x - x) < 56)) continue;
      const slope = Math.abs(trail.heightAt(x + 14) - trail.heightAt(x - 14)) / 28;
      if (slope > 1.1) continue;
      behind.addPath(new Path2D(treePath(X(x), Y(up) + 5 * z, (46 + chance(k, 6) * 62) * (0.55 + thin * 0.45) * z)));
    }
    ctx.fillStyle = shade(c.hill[3], 0.35); ctx.fill(behind);

    const ground = new Path2D();
    ground.moveTo(X(from), h + 60);
    for (let x = from; x <= to; x += step) ground.lineTo(X(x), Y(trail.heightAt(x)));
    ground.lineTo(X(to), h + 60);
    ground.closePath();
    const rock = ctx.createLinearGradient(0, Math.min(-1, Y(Math.max(trail.height, 900))), 0, Math.max(h, Y(-260)));
    rock.addColorStop(0, shade(mix(c.hill[2], c.hill[3], 0.55), 0.3));
    rock.addColorStop(0.45, shade(mix(c.hill[3], c.hill[4], 0.6), 0.25));
    rock.addColorStop(1, c.hill[5]);
    ctx.fillStyle = shade(c.edge[3], 0.3); ctx.fill(ground);
    ctx.save();
    ctx.clip(ground);
    ctx.save(); ctx.translate(0, 7 * z); ctx.fillStyle = rock; ctx.fill(ground); ctx.restore();

    // Faces of rock catching the light, and others in the shade, from where
    // the forest thins out.
    const cell = 150;
    for (let k = Math.floor(from / cell) - 2; k * cell < to + cell; k += 1) {
      for (let row = 0; row < 5; row += 1) {
        const n = k * 7 + row;
        const x = (k + chance(n, 21)) * cell;
        const top = trail.heightAt(x);
        const up = top - 12 - row * 120 - chance(n, 22) * 70;
        const [sx, sy] = [X(x), Y(up)];
        if (sy > h + 60) break;
        const bare = smooth((up - treeline * 0.35) / (treeline * 0.6));
        if (bare <= 0) continue;
        const big = (46 + chance(n, 23) * 84) * z;
        const lit = chance(n, 24) > 0.45;
        const tilt = (chance(n, 25) - 0.5) * big * 0.7;
        ctx.fillStyle = lit ? see(c.edge[1], 0.2 * bare) : see(c.hill[5], 0.26 * bare);
        ctx.beginPath(); ctx.moveTo(sx + tilt, sy - big * 0.5); ctx.lineTo(sx + big * 0.62, sy + big * 0.8); ctx.lineTo(sx + big * 0.05, sy + big * 1.05); ctx.lineTo(sx - big * 0.16, sy + big * 0.24); ctx.fill();
        if (lit) { ctx.fillStyle = see(c.hill[5], 0.2 * bare); ctx.beginPath(); ctx.moveTo(sx + tilt, sy - big * 0.5); ctx.lineTo(sx - big * 0.16, sy + big * 0.24); ctx.lineTo(sx + big * 0.05, sy + big * 1.05); ctx.lineTo(sx - big * 0.5, sy + big * 0.7); ctx.fill(); }
      }
    }

    // The forest on its flank.
    const wood = new Path2D();
    const wide2 = 58;
    for (let row = 0; row < 4; row += 1) {
      for (let k = Math.floor(from / wide2) - 1; k * wide2 < to + wide2; k += 1) {
        const n = k * 5 + row;
        const x = (k + chance(n, 31)) * wide2;
        const up = trail.heightAt(x) - 74 - row * 84 - chance(n, 32) * 60;
        const thin = 1 - clamp((up + 60) / treeline, 0, 1);
        if (chance(n, 33) > thin * 0.95) continue;
        const sy = Y(up);
        if (sy > h + 90 || sy < -20) continue;
        wood.addPath(new Path2D(treePath(X(x), sy, (50 + chance(n, 34) * 48) * z)));
      }
    }
    ctx.fillStyle = see(c.hill[5], c.dark ? 0.75 : 0.62); ctx.fill(wood);

    // Snow along the top of it, deeper as it goes up.
    if (Y(snow) > -40 && trail.height > snow * 0.8) {
      ctx.fillStyle = shade(c.snow, 0.35);
      ctx.beginPath();
      let open = false;
      /** @type {[number, number][]} */
      const under = [];
      for (let x = from; x <= to + step; x += step) {
        const up = trail.heightAt(x);
        const deepness = clamp((up - snow + wander(x / 150, 9) * 60) / 420, 0, 1);
        const y = Y(up) - 1;
        if (deepness <= 0) {
          if (open) { for (let i = under.length - 1; i >= 0; i -= 1) ctx.lineTo(under[i][0], under[i][1]); ctx.closePath(); under.length = 0; open = false; }
          continue;
        }
        // It runs down the gullies, long in some and short in others.
        const jag = Math.abs(wander(x / 27, 13)) ** 0.8 * (0.5 + chance(x / 160, 14)) + Math.abs(wander(x / 9, 15)) * 0.12;
        const thick = (8 + deepness * 104 * (0.3 + jag)) * z;
        if (open) ctx.lineTo(X(x), y); else { ctx.moveTo(X(x), y); open = true; }
        under.push([X(x), y + thick]);
      }
      if (open) { for (let i = under.length - 1; i >= 0; i -= 1) ctx.lineTo(under[i][0], under[i][1]); ctx.closePath(); }
      ctx.fill();
    }
    ctx.restore();

    this.path(ctx, X, Y, from, to, step, c, time, z);
    this.camp(ctx, X, Y, z, time, c);

    // ── The two of them ──
    const k = BIG * Math.max(z, 0.3);
    const groundAt = (/** @type {number} */ s, /** @type {number} */ scale) => (/** @type {number} */ d) => {
      const [x, up] = trail.along(s + d * scale);
      return /** @type {[number, number]} */ ([X(x), Y(up)]);
    };
    const [cx, cy] = groundAt(this.s, 1)(0);
    const suit = kit(c.dark);
    const riding = this.steep > 0.3 || this.ridingUntil > time;
    if (this.steep > 0.3) this.ridingUntil = time + 0.25;
    if (this.steep > 0.3) this.dogS = this.s - this.dir * 24;
    if (this.empty) {
      const fire = groundAt(this.s, 1)(0);
      drawSitter(ctx, fire[0] - 34 * k, groundAt(this.s - 34 * BIG, 1)(0)[1], k, 1, time, suit);
      drawSleepingDog(ctx, fire[0] + 40 * k, groundAt(this.s + 40 * BIG, 1)(0)[1], k, time, suit);
      this.fire(ctx, fire[0], fire[1], k, time, c);
    } else {
      if (!riding) {
        const behindGround = groundAt(this.dogS, BIG);
        drawDog(ctx, { ground: behindGround, k: k * 0.94, dir: this.dogWalking > 0.4 ? Math.sign(this.s - this.dogS) || 1 : this.dir, phase: this.dogPhase, moving: this.dogWalking, time, c: suit, sitting: smooth(1 - this.dogWalking * 2) });
      }
      const cold = this.winter || cam.h > snow ? 0.9 : 0;
      drawClimber(ctx, { ground: groundAt(this.s, BIG), k, dir: this.dir, phase: this.phase, moving: this.walking, steep: this.steep, time, c: suit, dogAlong: riding, cheer: this.cheer, cold });
    }
    const besides = groundAt(this.dogS, 1)(0);
    this.dogAt = this.empty ? [cx + 40 * k, cy - 8 * k] : riding ? [cx - 16 * k * this.dir, cy - 44 * k] : [besides[0], besides[1] - 16 * k];
    this.climberAt = this.empty ? [cx - 34 * k, cy - 24 * k] : [cx, cy - 30 * k];
    for (; this.hearts > 0; this.hearts -= 1) this.love.push({ x: this.dogAt[0] + (Math.random() - 0.5) * 26, y: this.dogAt[1] - 12, t: -Math.random() * 0.5, d: Math.random() * 6 });
    for (const heart of this.love) {
      heart.t += dt;
      if (heart.t < 0) continue;
      const [x, y, big] = [heart.x + Math.sin(heart.t * 5 + heart.d) * 5, heart.y - heart.t * 46, 5.5];
      ctx.globalAlpha = clamp((1.3 - heart.t) * 2, 0, 1); ctx.fillStyle = "#f0566b";
      ctx.beginPath(); ctx.moveTo(x, y + big); ctx.bezierCurveTo(x - big * 1.9, y - big * 0.3, x - big * 0.8, y - big * 1.6, x, y - big * 0.45); ctx.bezierCurveTo(x + big * 0.8, y - big * 1.6, x + big * 1.9, y - big * 0.3, x, y + big); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.love = this.love.filter((heart) => heart.t < 1.3);
    ctx.fillStyle = see(cam.h > snow ? c.snow : c.edge[2], 0.7);
    for (const d of this.dust) { ctx.globalAlpha = clamp(d.life * 2, 0, 1); ctx.beginPath(); ctx.arc(X(d.x), Y(d.h), 1.8 * z, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;

    // ── Between you and all of it ──
    if (seaShows === 0 && trail.height > 640 && wide < 0.2) this.mist(ctx, w, h, time, clamp(1 - Math.abs(cam.h - seaAt + 60) / 200, 0, 1), c);
    else if (seaShows > 0 && seaShows < 1) this.mist(ctx, w, h, time, 1 - seaShows, c);
    this.nearby(ctx, w, h, c, cam, z, treeline, wide);
    this.weather(ctx, w, h, dt, time, clamp(high * 0.5 + (this.winter ? 0.3 : 0) + gloom, 0, 1.4) * (1 - wide * 0.5), gloom, c);

    if (this.burst || this.pending) {
      const colours = this.pending || ["#ffc02e", "#e2521f", "#ffffff", "#4f9bd9", "#6cc28a", "#ffd9a8"];
      const n = this.burst ? 110 : 18;
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * (this.burst ? 1.7 : 1.3);
        const v = (this.burst ? 260 : 130) + Math.random() * (this.burst ? 520 : 190);
        this.bits.push({ x: cx, y: cy - 70 * k * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: (Math.random() - 0.5) * 14, turn: Math.random() * 6, colour: colours[i % colours.length], life: this.burst ? 3 + Math.random() * 2 : 1.1 });
      }
      this.burst = false;
      this.pending = null;
    }
    for (const b of this.bits) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.turn); ctx.scale(1, Math.cos(b.turn * 1.7));
      ctx.globalAlpha = clamp(b.life * 1.5, 0, 1); ctx.fillStyle = b.colour;
      ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(7, 0); ctx.lineTo(-5, 6); ctx.fill(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (this.flash > 0) { ctx.fillStyle = `rgba(240,248,255,${this.flash * 0.28})`; ctx.fillRect(0, 0, w, h); }

    const total = trail.ledges.length - 1;
    let reached = 0;
    for (let i = 1; i <= total; i += 1) {
      const [a, b] = [trail.ledges[i - 1], trail.ledges[i]];
      if (this.s >= b.s - 1) reached = i; else { reached += clamp((trail.along(this.s)[1] - a.h) / Math.max(1, b.h - a.h), 0, 1); break; }
    }
    this.onFrame(trail.ledges.map((l) => ({ x: X(l.x), y: Y(l.h) })), { z, whole: wide > 0.45, climber: { x: cx, y: cy }, moving: this.speed > 4, reached });
  }

  /** The way up: walked, and still to walk. A flag on every ledge already reached. */
  path(ctx, X, Y, from, to, step, c, time, z) {
    const { trail } = this;
    const [me] = trail.along(this.s);
    const draw = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ colour, /** @type {number[]} */ dash, /** @type {number} */ width) => {
      if (b <= a) return;
      ctx.beginPath();
      for (let x = a; x < b; x += step) ctx.lineTo(X(x), Y(trail.heightAt(x)) - 1.5 * z);
      ctx.lineTo(X(b), Y(trail.heightAt(b)) - 1.5 * z);
      ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); ctx.setLineDash([]);
    };
    const thin = Math.max(z, 0.42);
    draw(Math.max(from, 0), Math.min(to, me), "#ffc02e", [], 4 * thin);
    draw(Math.max(from, me), Math.min(to, trail.summit.x), see(c.dark ? "#ffffff" : "#ffffff", 0.75), [0.1, 11 * thin], 4 * thin);

    trail.ledges.forEach((ledge, i) => {
      if (i === 0 || ledge.x < from - 60 || ledge.x > to + 60) return;
      const stop = this.stops[i - 1];
      const [x, y] = [X(ledge.x), Y(ledge.h)];
      const last = i === trail.ledges.length - 1;
      const reached = this.s >= ledge.s - 2;
      const k = Math.max(z, last ? 0.42 : 0.34);
      // A cairn, on every one.
      ctx.fillStyle = c.edge[1];
      [[0, 0, 11, 6], [1, -6, 8, 5], [-1, -11, 5.5, 4.4]].forEach(([dx, dy, a, b]) => { ctx.beginPath(); ctx.ellipse(x + (24 + dx) * k, y + (dy - 2) * k, a * k, b * k, 0, 0, 7); ctx.fill(); });
      if (reached || last) {
        const pole = (last ? 104 : 56) * k;
        limb(ctx, [[x + 24 * k, y - 8 * k], [x + 24 * k, y - pole]], (last ? 3.4 : 2.4) * k, c.dark ? "#cfdcda" : "#ffffff");
        if (reached) {
          const long = (last ? 58 : 30) * k;
          const tall = (last ? 34 : 18) * k;
          const colour = last ? "#e2521f" : stop?.colour || "#e2521f";
          const wave = (/** @type {number} */ u) => Math.sin(time * 5.4 - u * 4.2 + i) * u * 4.4 * k;
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.moveTo(x + 24 * k, y - pole);
          for (let u = 0; u <= 1.001; u += 0.2) ctx.lineTo(x + 24 * k + long * u, y - pole + tall * 0.5 * u * (last ? 0.3 : 1) + wave(u));
          for (let u = 1; u >= -0.001; u -= 0.2) ctx.lineTo(x + 24 * k + long * u * (last ? 0.86 : 1), y - pole + tall - tall * 0.5 * u * (last ? 0.3 : 1) + wave(u));
          ctx.fill();
        }
      }
      // The next one calls.
      if (i === this.at + 1 && this.speed < 4 && z > 0.4) {
        const t = (time * 0.6) % 1;
        ctx.strokeStyle = see("#ffc02e", 0.9 * (1 - t)); ctx.lineWidth = 3 * z;
        ctx.beginPath(); ctx.ellipse(x, y, (12 + t * 34) * z, (4 + t * 9) * z, 0, 0, 7); ctx.stroke();
      }
    });
  }

  /** The tent the day began at. */
  camp(ctx, X, Y, z, time, c) {
    const x0 = -190;
    const [x, y] = [X(x0), Y(this.trail.heightAt(x0))];
    if (x < -160 || x > ctx.canvas.width + 200) return;
    const k = Math.max(z, 0.3) * 1.2;
    const lit = !c.up || c.dark;
    ctx.fillStyle = "#c9461b"; ctx.beginPath(); ctx.moveTo(x - 56 * k, y + 3 * k); ctx.lineTo(x - 10 * k, y - 50 * k); ctx.lineTo(x + 26 * k, y + 3 * k); ctx.fill();
    ctx.fillStyle = "#e2521f"; ctx.beginPath(); ctx.moveTo(x - 10 * k, y - 50 * k); ctx.lineTo(x + 26 * k, y + 3 * k); ctx.lineTo(x + 58 * k, y + 3 * k); ctx.fill();
    ctx.fillStyle = lit ? "#ffd98a" : "#7e2a10"; ctx.beginPath(); ctx.moveTo(x - 6 * k, y - 34 * k); ctx.lineTo(x - 20 * k, y + 3 * k); ctx.lineTo(x + 8 * k, y + 3 * k); ctx.fill();
    // Smoke from a fire just put out.
    if (!this.empty) for (let i = 0; i < 5; i += 1) {
      const t = (time * 0.16 + i / 5) % 1;
      ctx.fillStyle = see(c.cloud, 0.4 * (1 - t));
      ctx.beginPath(); ctx.arc(x + (92 + Math.sin(t * 6 + i) * 9 + t * 26) * k, y - (6 + t * 96) * k, (3 + t * 11) * k, 0, 7); ctx.fill();
    }
  }

  fire(ctx, x, y, k, time, c) {
    const glow = ctx.createRadialGradient(x, y - 10 * k, 2, x, y - 10 * k, 90 * k);
    glow.addColorStop(0, "rgba(255,190,90,.5)"); glow.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 10 * k, 90 * k, 0, 7); ctx.fill();
    flames(ctx, x, y, k, time, 1);
    limb(ctx, [[x - 12 * k, y], [x + 11 * k, y - 4 * k]], 5 * k, "#5a3418");
    limb(ctx, [[x + 12 * k, y], [x - 10 * k, y - 4 * k]], 5 * k, "#44260f");
  }

  /** Above the clouds. */
  sea(ctx, w, h, time, shows, c, cam, shade) {
    const top = h * 0.8 + (1 - shows) * h * 0.3 + Math.max(0, cam.h - this.trail.height * 0.55) * 0.06;
    [[0, 0.75, 7], [34, 0.95, 15]].forEach(([drop, alpha, pace], layer) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = shade(layer ? c.cloud : mix(c.cloud, c.hill[0], 0.35), 0.4);
      ctx.beginPath();
      const wide = 120 + layer * 50;
      const slip = (time * pace + cam.x * (0.12 + layer * 0.07)) % wide;
      const start = Math.floor((time * pace + cam.x * (0.12 + layer * 0.07)) / wide);
      for (let i = -1; i * wide < w + wide * 2; i += 1) {
        const x = i * wide - slip;
        const rr = wide * (0.42 + chance(start + i, 61 + layer) * 0.34);
        ctx.moveTo(x + rr, top + drop + 26); ctx.arc(x, top + drop + 26, rr, 0, 7);
      }
      ctx.rect(-10, top + drop + 26, w + 20, h);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  /** Inside the cloud, for a moment on the way through it. */
  mist(ctx, w, h, time, much, c) {
    if (much <= 0.02) return;
    ctx.fillStyle = see(c.cloud, much * 0.16);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i += 1) {
      const s = 1.6 + chance(i, 81) * 2.6;
      const run = w + 700;
      const x = ((chance(i, 82) * run + time * (22 + chance(i, 83) * 40)) % run) - 520;
      const y = h * (0.1 + chance(i, 84) * 0.85);
      ctx.fillStyle = see(c.cloud, much * (0.16 + chance(i, 85) * 0.22));
      ctx.beginPath(); ctx.roundRect(x, y, 150 * s, 30 * s, 15 * s); ctx.arc(x + 52 * s, y + 4 * s, 27 * s, 0, 7); ctx.arc(x + 98 * s, y + 6 * s, 18 * s, 0, 7); ctx.fill();
    }
  }

  /** What is nearer than the mountain: treetops low down, passing quickly. */
  nearby(ctx, w, h, c, cam, z, treeline, wide) {
    const low = 1 - clamp(cam.h / (treeline * 0.75), 0, 1);
    if (low <= 0.02 || wide > 0.3) return;
    const p = 1.45;
    const gap = 150;
    const near = new Path2D();
    const from = cam.x * p * z - w * 0.5;
    for (let k = Math.floor(from / gap) - 1; k * gap < from + w + gap; k += 1) {
      if (chance(k, 71) > 0.62) continue;
      const tall = 120 + chance(k, 72) * 130;
      near.addPath(new Path2D(treePath((k + chance(k, 73)) * gap - from, h + 46 + (1 - low) * 240 + (cam.h * 0.12) * z, tall)));
    }
    ctx.fillStyle = mix(c.hill[5], "#020c10", 0.35); ctx.fill(near);
  }

  /** Snow, and the wind that carries it. */
  weather(ctx, w, h, dt, time, much, gloom, c) {
    const n = Math.round(this.flakes.length * clamp(much, 0, 1));
    if (!n) return;
    const gust = 26 + gloom * 260 + Math.sin(time * 0.5) * (18 + gloom * 90);
    ctx.fillStyle = c.dark ? "rgba(226,240,243,.7)" : "rgba(255,255,255,.92)";
    ctx.beginPath();
    for (let i = 0; i < n; i += 1) {
      const f = this.flakes[i];
      f.x += ((gust * f.z + Math.sin(time * 1.3 + f.d) * 14) * dt) / w;
      f.y += ((34 + gloom * 130) * f.z * dt) / h;
      if (f.x > 1.02) f.x -= 1.04; if (f.x < -0.02) f.x += 1.04; if (f.y > 1.02) { f.y -= 1.04; f.x = Math.random(); }
      const [x, y, r] = [f.x * w, f.y * h, 0.8 + f.z * 1.35];
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7);
    }
    ctx.fill();
  }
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
