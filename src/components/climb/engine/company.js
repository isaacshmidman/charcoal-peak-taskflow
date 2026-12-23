// @ts-check
/**
 * @file The climber and the dog, on any page: a strip of a page's own
 * ridge with the two of them on it, doing what is done in that place.
 * They walk in with the page, from the side it came in from, and then get
 * on with it (`DOING` says what there is to get on with).
 *
 * The strip lies over the ridge exactly (`land` says how it was drawn), so
 * their feet are on the same line that the page draws.
 */
import { ridgeAt } from "@/lib/sky";
import { gloomNow, skyNow } from "@/hooks/useSky";
import { coloursNow, see, stillWanted } from "./stage";
import { drawClimber, drawDog, drawSitter, drawSleepingDog, flames, kit, limb } from "./figures";

/**
 * What they do in each place.
 *   trail    walk today's way, a stop for each task, as they are finished
 *   camp     potter about the tent by day, sit by the fire from dusk to dawn
 *   lookout  look out over what is coming, through a telescope
 *   write    sit with a notebook
 *   stroll   walk about the village
 *   mist     go carefully, with a lamp
 *   sign     stand at a signpost, deciding
 *   top      sit at the top of something, doing nothing
 *   arrive   come up to a door, and wave
 *   show     walk across, and in again from the other side, to be looked at
 * @typedef {"trail" | "camp" | "lookout" | "write" | "stroll" | "mist" | "sign" | "top" | "arrive" | "show"} Doing
 */
/**
 * The ridge's line, in the box it is drawn in.
 * `box`: how tall that box is on the page, when it is not the same; "rest":
 * all of the strip but the air over it. `under`: how far the strip goes on
 * below it.
 * @typedef {{ line: Array<[number, number]>, width: number, height: number, box?: number | "rest", under?: number }} Strip
 */
/** @typedef {{ id: string, done: boolean, late: boolean, colour?: string }} Stop */

/** How far under the ridge the strip goes, in pixels, and how much air there is over it. */
export const UNDER = 14;
export const AIR = 84;

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const smooth = (/** @type {number} */ t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const toward = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ rate, /** @type {number} */ dt) => (dt ? from + (to - from) * (1 - Math.exp(-rate * dt)) : to);
const between = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.random() * (b - a);

/** Where the two of them have the ends of today's way, across the strip. */
const WAY = [0.1, 0.93];

export class CompanyScene {
  constructor() {
    /** @type {Strip | null} */
    this.land = null;
    /** @type {Doing} */
    this.doing = "camp";
    /** Where they stay, 0 to 1 across, and how far they stray from it, in their own sizes. */
    this.spot = 0.6;
    this.k = 0.8;
    /** @type {Stop[]} */
    this.stops = [];
    this.at = 0;
    /** The side the page came in from. */
    this.way = 0;
    /** @type {(dog: { x: number, y: number, here: boolean }) => void} */
    this.onDog = () => {};

    this.x = NaN;
    this.goal = NaN;
    this.dir = 1;
    this.phase = 0;
    this.walking = 0;
    this.dogX = NaN;
    this.dogGoal = NaN;
    this.dogDir = 1;
    this.dogPhase = 0;
    this.dogWalking = 0;
        /** The dog has gone to fetch something. */
    this.away = false;
    this.next = 0;
    this.dogNext = 0;
    this.cheer = 0;
    this.cheering = 0;
    this.dogHop = 0;
    this.sit = 0;
    this.reached = -1;
    /** @type {{ x: number, y: number, vx: number, vy: number, life: number, long: number, what: "heart" | "puff" | "spark" }[]} */
    this.bits = [];
    this.w = 0;
    this.h = 0;
    this.was = 0;
    this.moving = this.moving.bind(this);
    this.frame = this.frame.bind(this);
  }

  /** Something good happened. */
  hooray(long = 1.5) { this.cheering = Math.max(this.cheering, long); this.dogHop = 1.2; }

  /** A pat for the dog. */
  love() {
    this.dogHop = 0.7;
    for (let i = 0; i < 4; i += 1) this.bits.push({ x: this.dogX + between(-9, 9), y: this.yAt(this.dogX) - 30 * this.k, vx: between(-12, 12), vy: between(-46, -30), life: 1.5 + i * 0.12, long: 1.5, what: "heart" });
  }

  /** Off it goes. (And `false`: back it comes.) @param {boolean} away */
  send(away) {
    if (this.away === away) return;
    this.away = away;
    const off = this.dogDir > 0 ? this.w + 60 : -60;
    if (away) this.dogGoal = off;
    else { this.dogX = off; this.dogNext = 0; }
    if (stillWanted() && away) this.dogX = off;
  }

  moving() { return this.walking > 0.02 || this.dogWalking > 0.02 || this.cheering > 0 || this.bits.length > 0; }

  /** Everything where it comes to rest, for a picture that doesn't move. */
  still() {
    this.x = this.goal = this.home();
    this.dogX = this.away ? -200 : this.heel();
    this.dir = 1; this.dogDir = this.doing === "write" ? -1 : 1; this.walking = 0; this.dogWalking = 0;
    this.sit = this.sitting() ? 1 : 0;
    this.reached = this.at;
  }

  /** How far down the strip the ground is at `x`. @param {number} x */
  yAt(x) {
    const land = this.land;
    if (!land) return this.h;
    const under = land.under ?? UNDER;
    const s = Math.max(this.w / land.width, (land.box === "rest" ? this.h - AIR - under : land.box ?? land.height) / land.height);
    return this.h - under - (land.height - ridgeAt(land.line, clamp((x - this.w / 2) / s + land.width / 2, 0, land.width))) * s;
  }

  /** The stop `i` steps along today's way; 0 is the tent it starts from. @param {number} i */
  stopX(i) {
    const n = Math.max(1, this.stops.length);
    return this.w * (WAY[0] + (i / n) * (WAY[1] - WAY[0]));
  }

  home() { return this.doing === "trail" ? this.stopX(this.at) : clamp(this.w * this.spot, 40 * this.k, this.w - 60 * this.k); }
  /** Where the dog waits. */
  heel() {
    const k = this.k;
    const side = { lookout: -40, write: 54, camp: this.sitting() ? 88 : -44, top: 34, sign: 40, trail: this.at ? -42 : 36 }[this.doing] ?? -44 * this.dir;
    return clamp(this.x + side * k, 16, this.w - 16);
  }
  sitting() {
    if (this.doing === "write" || this.doing === "top") return true;
    return this.doing === "camp" && skyNow().part !== "day";
  }

  /** @param {number} time @param {number} dt */
  live(time, dt) {
    const { k, w } = this;
    const home = this.home();
    if (Number.isNaN(this.x) || Math.abs(this.w - this.was) > 1) {
      // Arriving: a little way back along the way they came. (Or the page changed size: put where they belong.)
      // Not at the lookout, where the way there leads past things to read.
      const first = Number.isNaN(this.x) && this.doing !== "lookout";
      this.x = first ? home - (this.way || (this.doing === "arrive" ? 1 : 0)) * Math.min(w * 0.3, 190) : home;
      this.goal = home;
      this.dogX = clamp(this.x - (this.way || 1) * 46 * k, -40, w + 40);
      this.was = w;
      this.next = time + between(6, 11);
      this.dogNext = time + between(9, 16);
      this.reached = this.at;
    }

    // What next?
    if (this.doing === "show") {
      this.goal = w + 90 * k;
      if (this.x > w + 60 * k) { this.x = -40 * k; this.dogX = -90 * k; }
    } else if (this.doing === "trail") this.goal = home;
    else if (this.sitting()) this.goal = home;
    else if (time > this.next && Math.abs(this.goal - this.x) < 2) {
      const far = { stroll: [0.18, 0.84], mist: [0.2, 0.8] }[this.doing];
      if (far) this.goal = w * between(far[0], far[1]);
      else if (this.doing === "camp") this.goal = clamp(home + between(-10, 170) * k, 30, w - 40);
      this.next = time + (far ? between(7, 14) : between(9, 18));
    }

    const gap = this.goal - this.x;
    const pace = (this.doing === "show" ? 62 : this.doing === "mist" ? 34 : this.doing === "stroll" ? 46 : Math.abs(gap) > 260 ? 190 : 92) * k;
    const step = Math.sign(gap) * Math.min(Math.abs(gap), pace * dt);
    const going = Math.abs(gap) > 0.6;
    if (going) {
      this.dir = Math.sign(gap);
      const before = Math.floor(this.phase * 2);
      this.x += step;
      this.phase += Math.abs(step) / (46 * k);
      if (Math.floor(this.phase * 2) !== before && Math.random() < 0.7) this.bits.push({ x: this.x - this.dir * 5, y: this.yAt(this.x) - 1, vx: -this.dir * between(4, 16), vy: between(-20, -6), life: 0.5, long: 0.5, what: "puff" });
    } else if (this.reached !== this.at) {
      if (this.at > this.reached) this.hooray();
      this.reached = this.at;
      this.dir = 1;
    } else if (this.doing !== "stroll" && this.doing !== "mist") this.dir = 1;
    this.walking = toward(this.walking, going ? 1 : 0, 9, dt);
    this.sit = toward(this.sit, this.sitting() && !going ? 1 : 0, 5, dt);
    this.cheering = Math.max(0, this.cheering - dt);
    this.cheer = toward(this.cheer, this.cheering > 0 && !this.sitting() ? 1 : 0, 9, dt);
    if (this.doing === "arrive" && !going && time > this.next) { this.hooray(1.7); this.next = time + between(8, 15); }

    // The dog keeps up; left alone, it goes and smells something.
    if (this.away) { /* it is on its way */ }
    else if (going || time > this.dogNext) {
      const roam = !going && !this.sitting() && Math.random() < 0.6;
      this.dogGoal = roam ? clamp(this.x + between(-150, 150) * k, 24, w - 24) : this.heel();
      this.dogNext = time + (roam ? between(2.4, 4.5) : between(9, 20));
    }
    if (Number.isNaN(this.dogGoal)) this.dogGoal = this.heel();
    const lag = this.dogGoal - this.dogX;
    const trot = this.away ? 640 * k : Math.abs(lag) < 2 ? 0 : clamp(Math.abs(lag) * 2.6, 26, 330) * k;
    const run = Math.sign(lag) * Math.min(Math.abs(lag), trot * dt);
    this.dogX += run;
    const running = Math.abs(run) > 0.2 * k;
    if (Math.abs(run) > 0.05) this.dogDir = Math.sign(run);
    else if (!running && this.doing !== "stroll") this.dogDir = this.dogX > this.x && this.doing !== "camp" && this.doing !== "write" ? -1 : 1;
    this.dogPhase += Math.abs(run) / (52 * k);
    this.dogWalking = toward(this.dogWalking, running ? 1 : 0, 10, dt);
    this.dogHop = Math.max(0, this.dogHop - dt);
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    ctx.clearRect(0, 0, w, h);
    if (!this.land) return;
    this.w = w; this.h = h;
    if (dt) this.live(time, dt);
    const { k } = this;
    const c = coloursNow();
    const suit = kit(c.dark);
    const night = !c.up;
    const { season } = skyNow();
    const at = (/** @type {number} */ x) => (/** @type {number} */ d) => /** @type {[number, number]} */ ([x + d * k, this.yAt(x + d * k) + 1]);
    const y = (/** @type {number} */ x) => this.yAt(x) + 1;
    const home = this.home();
    const pale = c.dark ? "#cfdcda" : "#ffffff";

    if (this.doing === "trail") this.trail(ctx, k, time, c, pale);
    if (this.doing === "camp") {
      this.tent(ctx, home - 116 * k, y(home - 116 * k), k, night);
      this.hearth(ctx, home + 40 * k, y(home + 40 * k), k, time, dt, c);
      if (this.sit > 0.5) this.log(ctx, home - 14 * k, y(home - 8 * k), k);
    }
    if (this.doing === "sign") this.sign(ctx, home + 24 * k, y(home + 24 * k), k, pale);
    if (this.doing === "lookout") this.telescope(ctx, home + 27 * k, y(home + 27 * k), k, time, c);
    if (this.doing === "write") { this.log(ctx, home - 6 * k, y(home), k); if (night) this.lamp(ctx, home + 34 * k, y(home + 34 * k), k, time); }
    if (this.doing === "top") this.flag(ctx, home - 26 * k, y(home - 26 * k), k, 62, 30, "#e2521f", time, pale);
    if (this.doing === "arrive") this.tent(ctx, home + 92 * k, y(home + 92 * k), k, night);

    // What light they carry.
    if ((night || this.doing === "mist") && this.sit < 0.5) {
      const lx = this.x + this.dir * 16 * k;
      const ly = y(this.x) - (this.doing === "mist" ? 18 : 40) * k;
      const r = (this.doing === "mist" ? 74 : 52) * k * (1 + Math.sin(time * 7) * 0.02);
      const light = ctx.createRadialGradient(lx, ly, 1, lx, ly, r);
      light.addColorStop(0, "rgba(255,216,130,.5)"); light.addColorStop(1, "rgba(255,216,130,0)");
      ctx.fillStyle = light; ctx.beginPath(); ctx.arc(lx, ly, r, 0, 7); ctx.fill();
    }

    // The dog, asleep once they have sat down for the night.
    const asleep = this.sit > 0.9 && this.doing === "camp" && c.part === "night" && this.dogWalking < 0.05 && !this.away && !this.dogHop;
    if (this.dogX > -50 && this.dogX < w + 50) {
      const hop = this.dogHop ? Math.abs(Math.sin(this.dogHop * 9)) * 9 * k : 0;
      if (asleep) drawSleepingDog(ctx, this.dogX, y(this.dogX), k * 0.92, time, suit);
      else drawDog(ctx, { ground: (d) => { const p = at(this.dogX)(d); return [p[0], p[1] - hop]; }, k: k * 0.92, dir: this.dogDir, phase: this.dogPhase, moving: this.dogWalking, time, c: suit, sitting: smooth(1 - this.dogWalking * 2) });
    }

    // And the climber.
    if (this.sit > 0.5) drawSitter(ctx, this.x, y(this.x) - 1 * k, k * 0.96, 1, time, suit, this.doing === "write" ? "book" : "mug");
    else drawClimber(ctx, { ground: at(this.x), k, dir: this.dir, phase: this.phase, moving: this.walking, steep: 0, time, c: suit, cheer: this.cheer, cold: season === "winter" || gloomNow() > 0.6 ? 0.9 : 0 });
    if (this.doing === "mist") this.lamp(ctx, this.x + this.dir * 15 * k, y(this.x) - 15 * k, k * 0.8, time);

    for (const bit of this.bits) {
      bit.life -= dt; bit.x += (bit.vx + (bit.what === "heart" ? Math.sin(time * 5 + bit.long) * 10 : 0)) * dt; bit.y += bit.vy * dt;
      const a = clamp(bit.life / bit.long, 0, 1);
      if (bit.what === "heart") this.heart(ctx, bit.x, bit.y, k * 5.4, `rgba(226,82,31,${a})`);
      else if (bit.what === "spark") { ctx.fillStyle = `rgba(255,190,90,${a})`; ctx.beginPath(); ctx.arc(bit.x, bit.y, 1.1 + a * 0.6, 0, 7); ctx.fill(); } else {
        ctx.fillStyle = season === "winter" ? `rgba(255,255,255,${a * 0.7})` : see(c.edge[0], a * 0.5);
        ctx.beginPath(); ctx.arc(bit.x, bit.y, (1 + (1 - a) * 2.6) * k * 1.4, 0, 7); ctx.fill();
      }
    }
    this.bits = this.bits.filter((bit) => bit.life > 0);
    // Firelight and lamplight on the ground fade out before the strip ends.
    if (this.land.under) {
      ctx.globalCompositeOperation = "destination-out";
      const end = ctx.createLinearGradient(0, h - UNDER, 0, h);
      end.addColorStop(0, "rgba(0,0,0,0)"); end.addColorStop(1, "#000");
      ctx.fillStyle = end; ctx.fillRect(0, h - UNDER, w, UNDER);
      ctx.globalCompositeOperation = "source-over";
    }
    this.onDog({ x: this.dogX, y: y(this.dogX), here: !this.away && this.dogX > 0 && this.dogX < w });
  }

  // ── What there is in each place ──

  /** Today's way along the ridge: walked in sunlight, still to walk in dots, and a flag for everything done. */
  trail(ctx, k, time, c, pale) {
    const n = this.stops.length;
    if (!n) return;
    const [from, to] = [this.stopX(0), this.stopX(n)];
    const draw = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ colour, /** @type {number[]} */ dash, /** @type {number} */ width) => {
      if (b <= a) return;
      ctx.beginPath();
      for (let x = a; x < b; x += 5) ctx.lineTo(x, this.yAt(x) + 1);
      ctx.lineTo(b, this.yAt(b) + 1);
      ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); ctx.setLineDash([]);
    };
    draw(Math.max(from, this.x), to, see(c.dark ? "#ffffff" : c.hill[5], c.dark ? 0.7 : 0.6), [0.1, 8], 3);
    draw(from, Math.min(to, this.x), "#ffc02e", [], 3.4);
    this.tent(ctx, from - 34 * k, this.yAt(from - 34 * k) + 1, k * 0.8, !c.up);
    const close = (to - from) / n < 30;
    this.stops.forEach((stop, i) => {
      const x = this.stopX(i + 1);
      const y = this.yAt(x) + 1;
      const last = i === n - 1;
      const done = this.x >= x - 3 && i < this.at;
      if (last) this.flag(ctx, x + 12 * k, y, k, 66, done ? 34 : 0, "#e2521f", time, pale);
      else if (done) this.flag(ctx, x + 12 * k, y, k, close ? 26 : 34, close ? 14 : 19, stop.colour || "#ffc02e", time + i, pale);
      if (!done) {
        ctx.fillStyle = stop.late ? "#e2521f" : pale; ctx.strokeStyle = c.hill[5]; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y - 1, 4.6 * Math.max(0.8, k), 0, 7); ctx.fill(); ctx.stroke();
      }
      if (i === this.at && this.walking < 0.1) {
        const t = (time * 0.6) % 1;
        ctx.strokeStyle = see("#ffc02e", 0.95 * (1 - t)); ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(x, y - 1, (6 + t * 17) * k, (3 + t * 7) * k, 0, 0, 7); ctx.stroke();
      }
    });
  }

  flag(ctx, x, y, k, pole, long, colour, time, pale) {
    limb(ctx, [[x, y + 1], [x, y - pole * k]], 2.2 * k, pale);
    if (!long) return;
    const wave = (/** @type {number} */ u) => Math.sin(time * 5.4 - u * 4.2) * u * 3 * k;
    ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(x, y - pole * k);
    for (let u = 0; u <= 1.001; u += 0.25) ctx.lineTo(x + long * k * u, y - (pole - long * 0.29 * u) * k + wave(u));
    for (let u = 1; u >= -0.001; u -= 0.25) ctx.lineTo(x + long * k * u, y - (pole - long * 0.6 + long * 0.29 * u) * k + wave(u));
    ctx.fill();
  }

  tent(ctx, x, y, k, lit) {
    if (lit) {
      const glow = ctx.createRadialGradient(x, y - 18 * k, 3, x, y - 18 * k, 62 * k);
      glow.addColorStop(0, "rgba(255,214,130,.42)"); glow.addColorStop(1, "rgba(255,214,130,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 18 * k, 62 * k, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#c9461b"; ctx.beginPath(); ctx.moveTo(x - 40 * k, y + 4 * k); ctx.lineTo(x - 7 * k, y - 40 * k); ctx.lineTo(x + 19 * k, y + 4 * k); ctx.fill();
    ctx.fillStyle = "#e2521f"; ctx.beginPath(); ctx.moveTo(x - 7 * k, y - 40 * k); ctx.lineTo(x + 19 * k, y + 4 * k); ctx.lineTo(x + 42 * k, y + 4 * k); ctx.fill();
    ctx.fillStyle = lit ? "#ffd98a" : "#7e2a10"; ctx.beginPath(); ctx.moveTo(x - 5 * k, y - 27 * k); ctx.lineTo(x - 15 * k, y + 4 * k); ctx.lineTo(x + 6 * k, y + 4 * k); ctx.fill();
  }

  log(ctx, x, y, k) {
    limb(ctx, [[x - 13 * k, y - 4 * k], [x + 13 * k, y - 4 * k]], 8 * k, "#5a3418");
    ctx.fillStyle = "#96673a"; ctx.beginPath(); ctx.ellipse(x + 16 * k, y - 4 * k, 2.7 * k, 3.9 * k, 0, 0, 7); ctx.fill();
  }

  /** The fire: burning while there is little light, and out, still smoking, by day. */
  hearth(ctx, x, y, k, time, dt, c) {
    const burning = c.part !== "day";
    if (burning) {
      const r = 92 * k * (1 + Math.sin(time * 9) * 0.03);
      const glow = ctx.createRadialGradient(x, y - 12 * k, 2, x, y - 12 * k, r);
      glow.addColorStop(0, "rgba(255,180,86,.55)"); glow.addColorStop(1, "rgba(255,170,80,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 12 * k, r, 0, 7); ctx.fill();
      flames(ctx, x, y, k * 0.72, time, 1);
      if (dt && Math.random() < dt * 4) this.bits.push({ x: x + between(-6, 6) * k, y: y - 16 * k, vx: between(-10, 10), vy: between(-54, -26), life: 1.3, long: 1.3, what: "spark" });
    } else {
      for (let i = 0; i < 5; i += 1) {
        const t = (time * 0.14 + i / 5) % 1;
        ctx.fillStyle = see(c.cloud, 0.55 * (1 - t));
        ctx.beginPath(); ctx.arc(x + (Math.sin(t * 6 + i) * 6 + t * 24) * k, y - (5 + t * 66) * k, (2.4 + t * 8) * k, 0, 7); ctx.fill();
      }
    }
    for (let i = 0; i < 5; i += 1) { ctx.fillStyle = i % 2 ? "#6b7f84" : "#51646a"; ctx.beginPath(); ctx.ellipse(x + (i - 2) * 5.6 * k, y, 3.6 * k, 2.7 * k, 0, 0, 7); ctx.fill(); }
    limb(ctx, [[x - 10 * k, y - 1 * k], [x + 9 * k, y - 4 * k]], 3.8 * k, "#5a3418");
    limb(ctx, [[x + 10 * k, y - 1 * k], [x - 8 * k, y - 4 * k]], 3.8 * k, "#44260f");
  }

  sign(ctx, x, y, k, pale) {
    limb(ctx, [[x, y + 1], [x, y - 52 * k]], 3.2 * k, "#7a4d28");
    [[-46, 1, "#a9713d"], [-33, -1, "#8f5c30"]].forEach(([up, way, colour]) => {
      const [a, b] = [x - 6 * Number(way) * k, x + 24 * Number(way) * k];
      const top = y + Number(up) * k;
      ctx.fillStyle = /** @type {string} */ (colour);
      ctx.beginPath(); ctx.moveTo(a, top - 5 * k); ctx.lineTo(b, top - 5 * k); ctx.lineTo(b + 6 * Number(way) * k, top); ctx.lineTo(b, top + 5 * k); ctx.lineTo(a, top + 5 * k); ctx.fill();
      limb(ctx, [[a + 5 * Number(way) * k, top], [b - 3 * Number(way) * k, top]], 1.6 * k, pale);
    });
  }

  /** A telescope on three legs, looking slowly along the horizon. */
  telescope(ctx, x, y, k, time, c) {
    const tilt = -0.34 + Math.sin(time * 0.23) * 0.16;
    const head = /** @type {[number, number]} */ ([x, y - 30 * k]);
    [-9, 1, 10].forEach((d) => limb(ctx, [head, [x + d * k, this.yAt(x + d * k) + 1]], 1.8 * k, c.dark ? "#93a5a8" : "#6d4a2c"));
    ctx.save(); ctx.translate(head[0], head[1]); ctx.rotate(tilt);
    ctx.fillStyle = "#c98a2b"; ctx.beginPath(); ctx.roundRect(-13 * k, -3 * k, 17 * k, 6 * k, 1.5 * k); ctx.fill();
    ctx.fillStyle = "#e0a540"; ctx.beginPath(); ctx.roundRect(3 * k, -4 * k, 19 * k, 8 * k, 1.8 * k); ctx.fill();
    ctx.fillStyle = "#8a5a18"; ctx.beginPath(); ctx.roundRect(20 * k, -4.8 * k, 3.4 * k, 9.6 * k, 1.4 * k); ctx.fill();
    ctx.restore();
  }

  lamp(ctx, x, y, k, time) {
    const glow = ctx.createRadialGradient(x, y - 7 * k, 1, x, y - 7 * k, 40 * k);
    glow.addColorStop(0, `rgba(255,214,120,${0.6 + Math.sin(time * 6) * 0.04})`); glow.addColorStop(1, "rgba(255,214,120,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 7 * k, 40 * k, 0, 7); ctx.fill();
    ctx.fillStyle = "#4a3420"; ctx.beginPath(); ctx.roundRect(x - 4.4 * k, y - 13 * k, 8.8 * k, 13 * k, 2 * k); ctx.fill();
    ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.roundRect(x - 2.8 * k, y - 10.6 * k, 5.6 * k, 8 * k, 1.6 * k); ctx.fill();
  }

  heart(ctx, x, y, r, colour) {
    ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
    ctx.fill();
  }
}

/** The dog alone, running in along a hill with something in its mouth. */
export class FetchScene {
  constructor() {
    /** @type {Strip | null} */
    this.land = null;
    this.spot = 0.5;
    this.k = 1;
    this.x = -80;
    this.phase = 0;
    this.speed = 0;
    this.carrying = false;
    this.laid = 0;
    /** @type {"off" | "in" | "here" | "idle"} */
    this.stage = "idle";
    /** @type {(() => void) | null} */
    this.onHere = null;
    this.wait = 0;
    this.moving = () => this.stage !== "here" || this.speed > 1;
    this.frame = this.frame.bind(this);
  }

  /** Go and get one. @param {boolean} found @param {() => void} onHere */
  run(found, onHere) {
    this.found = found;
    this.onHere = onHere;
    // It is here already: off the other side first.
    this.stage = this.stage === "here" ? "off" : "in";
    if (this.stage === "in") { this.x = -80; this.carrying = found; this.laid = 0; }
  }

  still() {
    this.x = NaN;
    if (this.stage === "here" || this.stage === "idle") return;
    this.stage = "here";
    this.carrying = Boolean(this.found);
    this.onHere?.();
  }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    ctx.clearRect(0, 0, w, h);
    const { land, k } = this;
    if (!land) return;
    // On a wide screen, just before the words begin.
    const goal = this.spot === 0.5 ? Math.max(60, w / 2 - 350) : w * this.spot;
    if (Number.isNaN(this.x) || (!dt && this.stage === "here")) this.x = goal;
    const s = Math.max(w / land.width, 1);
    const ground = (/** @type {number} */ x) => h - UNDER - (land.height - ridgeAt(land.line, clamp((x - w / 2) / s + land.width / 2, 0, land.width))) * s + 1;
    const to = this.stage === "off" ? w + 90 : goal;
    const gap = to - this.x;
    const want = this.stage === "here" ? 0 : this.stage === "off" ? 900 : clamp(gap * 3.4, 60, Math.max(620, w * 0.75));
    this.speed = toward(this.speed, want, 8, dt);
    if (this.stage !== "here") this.x += Math.min(Math.max(0, gap), this.speed * dt);
    this.phase += (this.speed * dt) / (56 * k);
    if (dt && this.stage === "off" && gap < 4) {
      this.wait += dt;
      if (this.wait > 0.35) { this.wait = 0; this.stage = "in"; this.x = -80; this.carrying = Boolean(this.found); }
    } else if (dt && this.stage === "in" && gap < 2) {
      this.stage = "here";
      this.onHere?.();
    }
    const running = clamp(this.speed / 160, 0, 1);
    const c = coloursNow();
    const suit = kit(c.dark);
    const leap = Math.abs(Math.sin(this.phase * Math.PI)) * 7 * k * running;
    drawDog(ctx, { ground: (d) => [this.x + d * k, ground(this.x + d * k) - leap], k, dir: 1, phase: this.phase, moving: running, time, c: suit, sitting: smooth(1 - running * 2) });
    if (this.carrying) {
      // A rolled map, in its mouth.
      ctx.save();
      ctx.translate(this.x + 23 * k, ground(this.x + 8 * k) - leap - (19 + Math.sin(time * 2.2) * 0.5) * k);
      ctx.rotate(-0.12 + running * Math.sin(this.phase * 12) * 0.08);
      ctx.fillStyle = "#fff6dc"; ctx.beginPath(); ctx.roundRect(-9 * k, -3.2 * k, 20 * k, 6.4 * k, 2 * k); ctx.fill();
      ctx.fillStyle = "#e2521f"; ctx.fillRect(-0.6 * k, -3.2 * k, 3 * k, 6.4 * k);
      ctx.restore();
    }
  }
}

/** The two of them on a path that winds up a picture. */
export class PathScene {
  constructor() {
    /** @type {(t: number) => number[]} */
    this.at = () => [0, 0];
    this.width = 1; this.height = 1;
    this.goal = 0;
    this.t = NaN;
    this.dogT = NaN;
    this.dir = 1;
    this.dogDir = 1;
    this.phase = 0; this.dogPhase = 0;
    this.walking = 0;
    this.cheering = 0; this.cheer = 0;
    this.away = false;
    this.moving = () => this.walking > 0.02 || this.cheering > 0;
    this.frame = this.frame.bind(this);
  }

  /** Start again this much lower. @param {number} by */
  back(by) { if (!Number.isNaN(this.t)) { this.t = Math.max(0, this.goal - by); this.walked = true; } }

  still() { this.t = this.goal; this.dogT = Math.max(0, this.goal - 0.02); }

  /** @param {CanvasRenderingContext2D} ctx @param {{ w: number, h: number }} size @param {number} dt @param {number} time */
  frame(ctx, { w, h }, dt, time) {
    ctx.clearRect(0, 0, w, h);
    const s = Math.max(w / this.width, h / this.height);
    if (Number.isNaN(this.t)) { this.t = Math.max(0, this.goal - 0.045); this.dogT = Math.max(0, this.t - 0.03); }
    const spot = (/** @type {number} */ t) => { const [x, y] = this.at(t); return /** @type {[number, number]} */ ([(x - this.width / 2) * s + w / 2, h - (this.height - y) * s]); };
    const step = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ pace) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), pace * dt);
    // Smaller the farther up they are.
    const k = 0.92 * s * (1 - this.t * 0.3);
    const before = spot(this.t);
    const going = Math.abs(this.goal - this.t) > 0.0004;
    this.t = step(this.t, this.goal, 0.03);
    const here = spot(this.t);
    const far = Math.hypot(here[0] - before[0], here[1] - before[1]);
    this.phase += far / (44 * k);
    if (going && Math.abs(here[0] - before[0]) > 0.02) this.dir = Math.sign(here[0] - before[0]);
    if (!going && this.walked) { this.walked = false; this.cheering = 1.5; }
    this.walking = toward(this.walking, going ? 1 : 0, 9, dt);
    this.cheering = Math.max(0, this.cheering - dt);
    this.cheer = toward(this.cheer, this.cheering > 0 ? 1 : 0, 9, dt);

    const dogBefore = spot(this.dogT);
    this.dogT = step(this.dogT, Math.max(0, this.t - 0.021), 0.036);
    const dog = spot(this.dogT);
    const run = Math.hypot(dog[0] - dogBefore[0], dog[1] - dogBefore[1]);
    this.dogPhase += run / (50 * k);
    if (Math.abs(dog[0] - dogBefore[0]) > 0.02) this.dogDir = Math.sign(dog[0] - dogBefore[0]);
    const c = coloursNow();
    const suit = kit(c.dark);
    const flat = (/** @type {[number, number]} */ p) => (/** @type {number} */ d) => /** @type {[number, number]} */ ([p[0] + d * k, p[1]]);
    if (!this.away) drawDog(ctx, { ground: flat(dog), k: k * 0.92, dir: this.dogDir, phase: this.dogPhase, moving: this.walking, time, c: suit, sitting: smooth(1 - this.walking * 2) });
    drawClimber(ctx, { ground: flat(here), k, dir: this.dir, phase: this.phase, moving: this.walking, steep: 0, time, c: suit, cheer: this.cheer, cold: skyNow().season === "winter" ? 0.9 : 0 });
  }
}
