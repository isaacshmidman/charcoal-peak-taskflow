// @ts-check
/**
 * @file One task, close up: a wall of rock with the climber on it, seen
 * from behind, going up hold by hold for as long as the clock runs. Where
 * they are is worked out from the time on the wall, never counted, so a
 * reload or an hour on another page finds them where they should be.
 *
 * Behind the edge of the wall is the drop, and it gets deeper.
 */
import { mix } from "@/lib/sun";
import { treePath } from "@/lib/sky";
import { chance, wander } from "@/lib/climb/terrain";
import * as sound from "@/lib/climb/sound";
import { coloursNow, see } from "./stage";
import { dogHead, joint, kit, limb } from "./figures";

/** Seconds for both hands and both feet to find their next hold. */
const PACE = 5.2;
/** How much higher that is, in the figure's units. */
const RISE = 15;
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const smooth = (/** @type {number} */ t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** Right hand, left foot, left hand, right foot: when each moves, and where its holds are. */
const LIMBS = [
  { from: 0.02, to: 0.24, x: 12, up: 35 },
  { from: 0.24, to: 0.46, x: -8.5, up: -18 },
  { from: 0.48, to: 0.7, x: -12, up: 35 },
  { from: 0.7, to: 0.92, x: 8.5, up: -18 },
];

export class WallScene {
  constructor() {
    this.seed = 1;
    /** Seconds on the wall. */
    this.seconds = () => 0;
    /** How long the pitch is, in seconds. 0: it has no top. */
    this.length = 0;
    this.resting = false;
    /** How far the parts of the task are clipped: heights, in moves. @type {number[]} */
    this.bolts = [];
    /** How much of the foot of the picture has words over it, in pixels. */
    this.covered = 0;
    this.hang = 0;
    this.glint = 0;
    this.last = -1;
    /** @type {{ x: number, y: number, vx: number, vy: number, r: number }[]} */
    this.stones = [];
    /** @type {import("./stage").Colours | null} */
    this.colours = null;
    this.read = 0;
    this.frame = this.frame.bind(this);
    this.moving = () => true;
  }

  /** @param {{ seed: number, seconds: () => number, length: number, resting: boolean, parts: number }} pitch */
  set({ seed, seconds, length, resting, parts }) {
    const fresh = seed !== this.seed;
    Object.assign(this, { seed, seconds, length, resting });
    const now = Math.max(0, seconds() / PACE);
    if (fresh || parts < this.bolts.length) {
      // Clipped before this was opened: spread out below.
      this.bolts = Array.from({ length: parts }, (_, i) => Math.max(0.4, (now * (i + 0.6)) / (parts + 0.4)));
    } else while (this.bolts.length < parts) {
      this.bolts.push(now + 1.6);
      this.glint = 1;
      sound.clip();
    }
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    if (!this.colours || time - this.read > 1.5 || dt === 0) { this.colours = coloursNow(); this.read = time; }
    const c = this.colours;
    const suit = kit(c.dark);
    const narrow = w < 1024;
    const k = narrow ? 1.9 : clamp(w / 640, 1.9, 2.9);
    const seconds = Math.max(0, this.seconds());
    const top = this.length ? this.length / PACE : Infinity;
    const cycles = Math.min(seconds / PACE, top);
    const n = Math.floor(cycles);
    const sub = cycles - n;
    const body = (n + smooth(sub * 0.5 + 0.5 * smooth(sub))) * RISE;
    this.hang += ((this.resting ? 1 : 0) - this.hang) * (dt ? 1 - Math.exp(-3 * dt) : 1);
    this.glint = Math.max(0, this.glint - dt * 0.8);

    const cx = narrow ? w * 0.4 : w * 0.31;
    const cy = narrow ? Math.max(150, (h - this.covered) * 0.62) : h * 0.57;
    /** Screen height of something `up` units up the wall. @param {number} up */
    const Y = (up) => cy - (up - body) * k;
    const bottom = body - (h - cy) / k;
    const ceiling = body + cy / k;

    // ── The drop behind it ──
    const far = 1 - Math.exp(-body / 1400);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, c.sky[0]); sky.addColorStop(0.6, c.sky[1]); sky.addColorStop(1, c.sky[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    if (c.stars > 0) {
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 90; i += 1) { ctx.globalAlpha = c.stars * (0.3 + chance(i, 3) * 0.6); ctx.fillRect(chance(i, 1) * w, chance(i, 2) * h * 0.7, 1.6, 1.6); }
      ctx.globalAlpha = 1;
    }
    const [sx, sy] = narrow ? [w * 0.86, h * (0.36 - Math.sin(Math.PI * c.progress) * 0.22)] : [w * 0.955, h * (0.32 - Math.sin(Math.PI * c.progress) * 0.2)];
    const glow = ctx.createRadialGradient(sx, sy, 16, sx, sy, 190);
    glow.addColorStop(0, see(c.glow, c.up ? 0.75 : 0.3)); glow.addColorStop(1, see(c.glow, 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 190, 0, 7); ctx.fill();
    ctx.fillStyle = c.body; ctx.beginPath(); ctx.arc(sx, sy, 38, 0, 7); ctx.fill();
    [0, 1, 2, 3].forEach((i) => {
      const foot = h * (0.72 + i * 0.1) + far * h * (0.1 + i * 0.13);
      ctx.beginPath(); ctx.moveTo(-10, h + 10);
      for (let x = -10; x <= w + 20; x += 14) {
        const a = 1 - Math.abs(wander(x / (300 - i * 44) + i * 9, this.seed + i));
        const b = 1 - Math.abs(wander(x / (120 - i * 16) + i * 5, this.seed + i + 40));
        ctx.lineTo(x, foot - (a * a * 0.75 + b * 0.25) * (190 - i * 26));
      }
      ctx.lineTo(w + 20, h + 10); ctx.closePath();
      ctx.fillStyle = c.edge[i]; ctx.fill();
      ctx.save(); ctx.translate(0, 7); ctx.fillStyle = c.hill[i]; ctx.fill(); ctx.restore();
    });
    ctx.fillStyle = c.cloud;
    for (let i = 0; i < 6; i += 1) {
      const s = 0.7 + chance(i, 5);
      const run = w + 400;
      const x = ((chance(i, 6) * run + time * (5 + i * 2)) % run) - 220;
      const y = h * (0.18 + chance(i, 7) * 0.62) + far * 140 * (0.4 + chance(i, 7));
      ctx.globalAlpha = c.dark ? 0.4 : 0.78;
      ctx.beginPath(); ctx.roundRect(x, y, 130 * s, 28 * s, 14 * s); ctx.arc(x + 46 * s, y + 3 * s, 23 * s, 0, 7); ctx.arc(x + 84 * s, y + 5 * s, 16 * s, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── The rock ──
    const right = narrow ? w * 0.8 : w * 0.6;
    const cell = narrow ? 62 : 84;
    /** The wall's corners, pushed about. @param {number} i @param {number} j @returns {[number, number]} */
    const corner = (i, j) => [
      right - i * cell + (chance(i * 57 + j, this.seed + 2) - 0.5) * cell * (i ? 0.8 : 1.5),
      Y((j * cell) / k) + (chance(i * 31 + j * 7, this.seed + 3) - 0.5) * cell * 0.7,
    ];
    const low = Math.floor((bottom * k) / cell) - 1;
    const high = Math.ceil((ceiling * k) / cell) + 1;
    const across = Math.ceil(right / cell) + 2;
    const lid = Number.isFinite(top) ? Y(top * RISE + 47) : -1e6;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, Math.max(-10, lid), w, h + 20); ctx.clip();
    const tones = [c.hill[3], mix(c.hill[3], c.hill[4], 0.5), c.hill[4], mix(c.hill[2], c.hill[3], 0.5), mix(c.edge[2], c.hill[3], 0.55), mix(c.hill[4], c.hill[5], 0.4)];
    const pane = (/** @type {number} */ t, /** @type {[number, number][]} */ points) => {
      ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.fillStyle = tones[t]; ctx.strokeStyle = tones[t]; ctx.lineWidth = 0.9; ctx.fill(); ctx.stroke();
    };
    for (let j = low; j <= high; j += 1) {
      for (let i = 0; i < across; i += 1) {
        const [a, b, d, e] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
        const t = (/** @type {number} */ s) => (i === 0 ? 4 : Math.floor(chance(i * 91 + j * 13 + s, this.seed) * 5.99));
        if (chance(i * 3 + j, this.seed + 9) > 0.5) { pane(t(0), [a, b, d]); pane(t(400), [a, d, e]); } else { pane(t(0), [a, b, e]); pane(t(400), [b, d, e]); }
      }
    }
    // A sunlit rim where the wall ends.
    ctx.beginPath();
    for (let j = low; j <= high + 1; j += 1) { const [x, y] = corner(0, j); ctx.lineTo(x, y); }
    ctx.strokeStyle = c.up ? see(c.glow, 0.75) : c.edge[1]; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke();
    // Cracks, and small ferns that have found one.
    ctx.lineCap = "round";
    for (let j = Math.floor(bottom / 60) - 1; j * 60 < ceiling + 60; j += 1) {
      const x = chance(j, this.seed + 21) * right * 0.94;
      const y = Y(j * 60);
      ctx.strokeStyle = see(c.hill[5], 0.55); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (chance(j, 22) - 0.3) * 40, y - 46 - chance(j, 23) * 50); ctx.lineTo(x + (chance(j, 24) - 0.5) * 70, y - 120); ctx.stroke();
      if (chance(j, 25) > 0.45 && Math.abs(x - cx) > 70) for (let q = -2; q <= 2; q += 1) {
        ctx.strokeStyle = c.dark ? "#3e7a5c" : "#4d9a70"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + q * 8, y - 10, x + q * 13 + Math.sin(time * 1.4 + j) * 1.5, y + 2 - (2 - Math.abs(q)) * 7); ctx.stroke();
      }
    }
    // Every five minutes, chalked on the rock.
    ctx.fillStyle = see("#ffffff", 0.6);
    const face = getComputedStyle(document.body).fontFamily;
    ctx.font = `600 ${narrow ? 17 : 21}px ${face}`;
    ctx.textAlign = "right";
    for (let m = 5; m * 60 <= (this.length || 36000); m += 5) {
      const y = Y((m * 60 * RISE) / PACE + 22);
      if (y < -30) break;
      if (y > h + 30) continue;
      ctx.save(); ctx.translate(cx - (narrow ? 62 : 118), y); ctx.rotate(-0.05);
      ctx.fillText(`${m} min`, 0, 0);
      ctx.fillRect(8, -8, 26, 2.6);
      ctx.restore();
    }
    ctx.restore();

    // The ledge it began on, and the one it ends at.
    const floor = Y(-20);
    if (floor < h + 60) {
      ctx.fillStyle = c.edge[3]; ctx.beginPath(); ctx.moveTo(-10, floor); ctx.lineTo(right + 46, floor + 3); ctx.lineTo(right + 20, floor + 40); ctx.lineTo(right - 30, h + 400); ctx.lineTo(-10, h + 400); ctx.fill();
      ctx.fillStyle = c.hill[5]; ctx.beginPath(); ctx.moveTo(-10, floor + 7); ctx.lineTo(right + 38, floor + 10); ctx.lineTo(right + 14, floor + 44); ctx.lineTo(right - 36, h + 400); ctx.lineTo(-10, h + 400); ctx.fill();
      ctx.fillStyle = c.hill[4];
      [0.05, 0.13, 0.86].forEach((at, i) => ctx.fill(new Path2D(treePath(right * at, floor + 6, 118 - i * 24))));
    }
    if (Number.isFinite(top) && lid > -80) {
      ctx.fillStyle = c.snow; ctx.beginPath(); ctx.moveTo(-10, lid - 12); ctx.lineTo(right - 20, lid - 14); ctx.quadraticCurveTo(right + 30, lid - 8, right + 22, lid + 8);
      for (let x = right; x > -20; x -= 26) ctx.lineTo(x, lid + 6 + chance(Math.round(x / 26), 8) * 17);
      ctx.fill();
      limb(ctx, [[right * 0.76, lid - 10], [right * 0.76, lid - 100]], 4, "#ffffff");
      const wave = Math.sin(time * 5) * 4;
      ctx.fillStyle = "#e2521f"; ctx.beginPath(); ctx.moveTo(right * 0.76, lid - 100); ctx.quadraticCurveTo(right * 0.76 + 26, lid - 98 + wave, right * 0.76 + 54, lid - 88 - wave); ctx.lineTo(right * 0.76, lid - 72); ctx.fill();
    }

    // ── The rope, through everything clipped on the way ──
    const sway = Math.sin(cycles * Math.PI * 2) * 1.6 * (1 - this.hang) + Math.sin(time * 0.9) * 2.4 * this.hang;
    const hip = /** @type {[number, number]} */ ([cx + sway * k, cy + this.hang * 9 * k]);
    const at = (/** @type {number} */ i, /** @type {number} */ cycle) => /** @type {[number, number]} */ ([cx + (i % 2 ? 34 : -30) * k * 0.8 + (chance(i, 31) - 0.5) * 20, Y(cycle * RISE)]);
    const pins = this.bolts.map((cycle, i) => ({ at: at(i, cycle), over: cycle * RISE > body + 6 }));
    const line = [...pins.map((p) => p.at)].sort((a, b) => a[1] - b[1]);
    const above = line.filter(([, y]) => y < hip[1]);
    const below = line.filter(([, y]) => y >= hip[1]);
    ctx.strokeStyle = "#4f9bd9"; ctx.lineWidth = 1.5 * k; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1]);
    if (this.hang > 0.05 || above.length) ctx.lineTo(...(above.length ? above[above.length - 1] : /** @type {[number, number]} */ ([cx + 4, -20])));
    ctx.moveTo(hip[0], hip[1]);
    let from = hip;
    below.forEach((p) => { ctx.quadraticCurveTo((from[0] + p[0]) / 2 + 14, (from[1] + p[1]) / 2 + 26, p[0], p[1]); from = p; });
    ctx.quadraticCurveTo(from[0] + 16, (from[1] + floor) / 2, from[0] - 12, Math.min(h + 60, floor)); ctx.stroke();
    pins.forEach(({ at: [x, y] }, i) => {
      if (y < -30 || y > h + 30) return;
      const shine = i === pins.length - 1 ? this.glint : 0;
      if (shine > 0) { ctx.fillStyle = see("#ffc02e", shine * 0.5); ctx.beginPath(); ctx.arc(x, y, (30 + (1 - shine) * 60), 0, 7); ctx.fill(); }
      ctx.fillStyle = suit.metal; ctx.beginPath(); ctx.arc(x, y - 5 * k, 3.2 * k, 0, 7); ctx.fill();
      limb(ctx, [[x, y - 4 * k], [x, y]], 2.6 * k, "#e2521f");
      ctx.strokeStyle = suit.metal; ctx.lineWidth = 1.3 * k; ctx.beginPath(); ctx.ellipse(x, y + 2 * k, 2.4 * k, 3.6 * k, 0, 0, 7); ctx.stroke();
    });

    // ── A lamp, once it is dark ──
    if (!c.up || c.dark) {
      const lamp = ctx.createRadialGradient(cx, cy - 46 * k, 8, cx, cy - 46 * k, 120 * k);
      lamp.addColorStop(0, "rgba(255,236,176,.42)"); lamp.addColorStop(0.45, "rgba(255,226,150,.14)"); lamp.addColorStop(1, "rgba(255,226,150,0)");
      ctx.fillStyle = lamp; ctx.beginPath(); ctx.arc(cx, cy - 46 * k, 120 * k, 0, 7); ctx.fill();
    }

    this.climber(ctx, { hip, cx, k, n, sub, body, Y, time, suit });

    // Something comes loose now and then.
    if (n !== this.last) {
      if (this.last >= 0 && dt > 0 && !this.resting && this.seconds() > 1) {
        sound.step(false);
        for (let i = 0; i < 4; i += 1) this.stones.push({ x: cx + (Math.random() - 0.5) * 30 * k, y: cy + 20 * k, vx: (Math.random() - 0.5) * 50, vy: 0, r: 1 + Math.random() * 2.4 });
      }
      this.last = n;
    }
    ctx.fillStyle = c.edge[2];
    for (const s of this.stones) { s.vy += 700 * dt; s.x += s.vx * dt; s.y += s.vy * dt; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
    this.stones = this.stones.filter((s) => s.y < h + 20);

    // Birds, out over the drop.
    if (c.up) {
      ctx.strokeStyle = c.dark ? c.edge[0] : c.hill[4]; ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i += 1) {
        const run = ((time * (26 + i * 5) + i * 240) % (w * 1.3)) - 60;
        const [x, y] = [w - run, h * ((narrow ? 0.2 : 0.72) + i * 0.06) + Math.sin(time * 0.6 + i) * 20];
        if (x < right + 20) continue;
        const flap = Math.sin(time * 7 + i * 2) * 5;
        ctx.beginPath(); ctx.moveTo(x - 11, y - 4 - flap); ctx.quadraticCurveTo(x - 4, y - 5, x, y); ctx.quadraticCurveTo(x + 4, y - 5, x + 11, y - 4 - flap); ctx.stroke();
      }
    }
  }

  /** From behind: hands and feet on their holds, the pack, and who is in it. */
  climber(ctx, { hip, cx, k, n, sub, body, Y, time, suit: c }) {
    const hang = this.hang;
    /** @type {[number, number][]} */
    const ends = LIMBS.map((l, i) => {
      const u = smooth((sub - l.from) / (l.to - l.from));
      const x = (/** @type {number} */ m) => l.x + (chance(m * 4 + i, this.seed + 60) - 0.5) * 7;
      const lift = Math.sin(clamp((sub - l.from) / (l.to - l.from), 0, 1) * Math.PI);
      const holdX = x(n) + (x(n + 1) - x(n)) * u + Math.sign(l.x) * lift * 3;
      return [cx + holdX * k, Y(n * RISE + RISE * u + l.up)];
    });
    // The holds themselves: chalk where a hand has been.
    LIMBS.forEach((l, i) => {
      for (let m = n - 3; m <= n + 2; m += 1) {
        const x = l.x + (chance(m * 4 + i, this.seed + 60) - 0.5) * 7;
        const [px, py] = [cx + x * k, Y(m * RISE + l.up)];
        if (m * RISE + l.up < -14) continue;
        ctx.fillStyle = "rgba(4,20,26,.28)"; ctx.beginPath(); ctx.ellipse(px, py + 2.4 * k, 5 * k, 2.6 * k, 0, 0, 7); ctx.fill();
        ctx.fillStyle = l.up > 0 && m <= n ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.17)"; ctx.beginPath(); ctx.ellipse(px, py + 0.8 * k, 4.4 * k, 2 * k, 0, 0, 7); ctx.fill();
      }
    });
    const tilt = hang * 0.12;
    const shoulder = /** @type {[number, number]} */ ([hip[0] + Math.sin(tilt) * 18 * k, hip[1] - 18.5 * k]);
    // Resting: sat back in the harness, feet on the wall, hands off it.
    const idle = [
      [shoulder[0] + 13 * k, hip[1] - 1 * k], [cx - 9 * k, hip[1] + 17 * k],
      [cx + 2 * k, hip[1] - 25 * k], [cx + 9 * k, hip[1] + 16 * k],
    ];
    const end = (/** @type {number} */ i) => /** @type {[number, number]} */ ([ends[i][0] + (idle[i][0] - ends[i][0]) * hang, ends[i][1] + (idle[i][1] - ends[i][1]) * hang]);
    const leg = (/** @type {number} */ i, /** @type {number} */ side) => {
      const root = /** @type {[number, number]} */ ([hip[0] + side * 3.6 * k, hip[1]]);
      const f = end(i);
      limb(ctx, [root, joint(root, f, 13 * k, 12.6 * k, side > 0 ? -1 : 1), f], 6.4 * k, side > 0 ? c.legs : c.legsFar);
      limb(ctx, [[f[0] - 1.4 * side * k, f[1]], [f[0] + 2.4 * side * k, f[1] - 2.4 * k]], 5 * k, c.boot);
    };
    const arm = (/** @type {number} */ i, /** @type {number} */ side) => {
      const root = /** @type {[number, number]} */ ([shoulder[0] + side * 6 * k, shoulder[1]]);
      const g = end(i);
      limb(ctx, [root, joint(root, g, 12.4 * k, 12.4 * k, side > 0 ? 1 : -1), g], 5.4 * k, side > 0 ? c.jacket : c.jacketShade);
      ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(g[0], g[1], 2.7 * k, 0, 7); ctx.fill();
    };
    leg(1, -1); leg(3, 1);
    arm(0, 1); arm(2, -1);
    limb(ctx, [[hip[0], hip[1] - 1 * k], shoulder], 15 * k, c.jacket);
    limb(ctx, [[hip[0] - 6.4 * k, hip[1] - 0.6 * k], [hip[0] + 6.4 * k, hip[1] - 0.6 * k]], 2.6 * k, "#4f9bd9");
    // The head, looking up.
    const look = Math.sin(time * 0.5) * 1.6;
    const head = [shoulder[0] + look * k * 0.5, shoulder[1] - 10.6 * k];
    ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(head[0], head[1], 6.6 * k, 0, 7); ctx.fill();
    ctx.fillStyle = c.hat; ctx.beginPath(); ctx.arc(head[0], head[1] - 0.6 * k, 7 * k, Math.PI * 0.94, Math.PI * 2.06); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.jacket; ctx.beginPath(); ctx.roundRect(head[0] - 7.4 * k, head[1] - 2 * k, 14.8 * k, 4 * k, 2 * k); ctx.fill();
    ctx.beginPath(); ctx.arc(head[0], head[1] - 8.4 * k, 2.7 * k, 0, 7); ctx.fill();
    // The pack, and the dog, who is no help at all.
    const pack = /** @type {[number, number]} */ ([shoulder[0], shoulder[1] + 9 * k]);
    const side = Math.sin(time * 0.23) > 0 ? 1 : -1;
    dogHead(ctx, pack[0] + side * 4.4 * k, pack[1] - 12.4 * k + Math.sin(time * 2.1) * 0.5 * k, 0.94 * k, side, time, c, true);
    ctx.fillStyle = c.pack; ctx.beginPath(); ctx.roundRect(pack[0] - 8.6 * k, pack[1] - 9.4 * k, 17.2 * k, 19 * k, 5 * k); ctx.fill();
    ctx.fillStyle = c.packShade; ctx.beginPath(); ctx.roundRect(pack[0] - 8.6 * k, pack[1] - 3 * k, 17.2 * k, 2.8 * k, 1 * k); ctx.fill();
    ctx.beginPath(); ctx.roundRect(pack[0] - 4.6 * k, pack[1] + 1.6 * k, 9.2 * k, 5.4 * k, 1.6 * k); ctx.fill();
    ctx.fillStyle = c.jacket; ctx.beginPath(); ctx.roundRect(pack[0] - 9 * k, pack[1] + 9 * k, 18 * k, 5 * k, 2.5 * k); ctx.fill();
  }
}
