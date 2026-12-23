// @ts-nocheck
/**
 * @file The ground of the map, worked out: how high it is at every point,
 * the colour of every pixel from that, and where the trees stand. Only
 * numbers, no canvas, so it can be done off to the side (ground.worker.js)
 * while the map's cover comes out.
 */
import { rng } from "@/lib/sky";

export const COLOURS = {
  light: {
    paper: "#f6eed9", low: ["#cfdcb4", "#dde4bf", "#ece7c6", "#f0dfb9", "#ebcfa6", "#e2bc98", "#f1e5d6", "#ffffff"],
    contour: [142, 88, 44], line: 0.42, strong: 0.78, water: "#a6cfdb", shore: "#5796ac", wood: "#7fa06a", grid: "rgba(62,108,128,.2)", ink: "#4a3a26", path: "#6d4a2b", route: "#d2431a", light: 1,
  },
  dark: {
    paper: "#18242a", low: ["#17322f", "#1b3734", "#223d3a", "#2b4542", "#365250", "#47615f", "#7c9493", "#c4d3d1"],
    contour: [178, 214, 200], line: 0.17, strong: 0.36, water: "#123a50", shore: "#3f7f95", wood: "#2d5a4a", grid: "rgba(150,200,205,.1)", ink: "#cfdcd8", path: "#b9a27d", route: "#ff8a55", light: 0.75,
  },
};
/** Where each of `low` belongs, by height. */
const AT = [0, 0.16, 0.34, 0.52, 0.7, 0.88, 1.02, 1.18];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Smooth noise, the same every time. */
function noise(seed) {
  const r = rng(seed);
  const grid = Float32Array.from({ length: 4096 }, () => r());
  const at = (x, y) => grid[((x & 63) << 6) | (y & 63)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let u = x - xi;
    let v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = at(xi, yi);
    const c = at(xi, yi + 1);
    return a + (at(xi + 1, yi) - a) * u + (c + (at(xi + 1, yi + 1) - c) * u - (a + (at(xi + 1, yi) - a) * u)) * v;
  };
}

/** How far a point is from a line of points. */
function farFrom(line, x, y) {
  let best = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
  }
  return Math.sqrt(best);
}

/** The height of the ground at a point, and how much of a lake it is (over 1 is water). */
export function groundOf(sheet) {
  const { W, H, places, river, lakes, wide } = sheet;
  const n = noise(7);
  const rough = noise(23);
  const peaks = places.filter((p) => p.r);
  return {
    high(x, y) {
      const lumps = n(x / 210, y / 210) * 0.6 + n(x / 96 + 9, y / 96) * 0.28 + n(x / 44, y / 44 + 5) * 0.12;
      // Higher to the north, where the big ones are.
      let h = lumps * 0.3 + (1 - y / H) * (wide ? 0.16 : 0.08);
      const crag = rough(x / 34, y / 34) - 0.5;
      for (const p of peaks) {
        const dx = x - p.x;
        const dy = (y - p.y) * 1.12;
        const reach = p.r * 1.75;
        if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= reach) continue;
        // Ridges run down from the top, more of them the bigger it is.
        const turn = Math.atan2(dy, dx);
        const ridge = Math.cos(turn * (3 + (p.x & 1)) + p.x * 0.05) * 0.1 + Math.cos(turn * 7 + p.y) * 0.05;
        const t = Math.max(0, 1 - (d / reach) * (1 - ridge * Math.min(1, d / 26)) + crag * 0.1 * Math.min(1, d / 30) * (d / reach < 0.8 ? 1 : 0));
        h += p.high * t ** 1.75;
      }
      const wet = farFrom(river, x, y);
      if (wet < 52) h -= 0.09 * (1 - wet / 52) ** 2;
      return Math.max(0.01, h);
    },
    lake(x, y) {
      let most = 0;
      for (const l of lakes) {
        const d = Math.hypot((x - l.x) / l.rx, (y - l.y) / l.ry) + (n(x / 40, y / 40) - 0.5) * 0.5;
        most = Math.max(most, 2 - d);
      }
      return most;
    },
  };
}

/**
 * Everything about the ground that takes working out.
 * @param {{ sheet: { W: number, H: number, wide: boolean, places: { x: number, y: number, r?: number, high?: number }[], river: [number, number][], lakes: any[] },
 *   dark: boolean, scale: number, edge: number, clear: { x: number, y: number } }} job
 * @returns {{ out: Uint8ClampedArray, w: number, h: number, x0: number, y0: number, trees: { x: number, y: number, s: number }[] }}
 *   the pixels inside the margin, and where they go
 */
export function workOut({ sheet, dark, scale, edge, clear }) {
  const { W, H, places, river } = sheet;
  const c = COLOURS[dark ? "dark" : "light"];
  // ── The ground, on a grid of points, then every pixel between them ──
  const STEP = 5;
  const gw = Math.ceil(W / STEP) + 2;
  const gh = Math.ceil(H / STEP) + 2;
  const ground = groundOf(sheet);
  const high = new Float32Array(gw * gh);
  const wet = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j += 1) {
    for (let i = 0; i < gw; i += 1) {
      high[j * gw + i] = ground.high(i * STEP, j * STEP);
      wet[j * gw + i] = ground.lake(i * STEP, j * STEP);
    }
  }
  const near = (from, x, y) => from[Math.round(y / STEP) * gw + Math.round(x / STEP)];
  const lit = new Float32Array(gw * gh);
  const steep = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j += 1) for (let i = 0; i < gw; i += 1) {
    const gx = (high[j * gw + Math.min(gw - 1, i + 1)] - high[j * gw + Math.max(0, i - 1)]) / (2 * STEP);
    const gy = (high[Math.min(gh - 1, j + 1) * gw + i] - high[Math.max(0, j - 1) * gw + i]) / (2 * STEP);
    lit[j * gw + i] = Math.max(-1, Math.min(1, (gx * 0.75 + gy * 0.66) * 62));
    steep[j * gw + i] = Math.hypot(gx, gy);
  }
  // Colour by height, looked up.
  const stops = c.low.map(rgb);
  const tint = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i += 1) {
    const h = i / 300;
    let k = AT.findIndex((v) => v > h);
    if (k < 0) k = AT.length;
    const a = Math.max(0, k - 1);
    const b = Math.min(AT.length - 1, k);
    const t = a === b ? 0 : (h - AT[a]) / (AT[b] - AT[a]);
    for (let q = 0; q < 3; q += 1) tint[i * 3 + q] = stops[a][q] + (stops[b][q] - stops[a][q]) * t;
  }
  const x0 = Math.round(edge * scale);
  const y0 = Math.round(edge * scale);
  const w = Math.round(W * scale) - 2 * x0;
  const h = Math.round(H * scale) - 2 * y0;
  const out = new Uint8ClampedArray(w * h * 4);
  const LINE = 0.052;
  const [cr, cg, cb] = c.contour;
  const [wr, wg, wb] = rgb(c.water);
  const [sr, sg, sb] = rgb(c.shore);
  const per = 1 / (scale * STEP);
  let grain = 1;
  for (let py = 0; py < h; py += 1) {
    const fy = (py + y0) * per;
    const j = fy | 0;
    const v = fy - j;
    for (let px = 0; px < w; px += 1) {
      const fx = (px + x0) * per;
      const i = fx | 0;
      const u = fx - i;
      const at = j * gw + i;
      const [a, b, d, e] = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      const g = high[at] * a + high[at + 1] * b + high[at + gw] * d + high[at + gw + 1] * e;
      const s = lit[at] * a + lit[at + 1] * b + lit[at + gw] * d + lit[at + gw + 1] * e;
      const m = steep[at] * a + steep[at + 1] * b + steep[at + gw] * d + steep[at + gw + 1] * e;
      const l = wet[at] * a + wet[at + 1] * b + wet[at + gw] * d + wet[at + gw + 1] * e;
      const k = Math.min(399, (g * 300) | 0) * 3;
      let [r, gg, bb] = [tint[k], tint[k + 1], tint[k + 2]];
      const shade = 1 + s * (s < 0 ? 0.3 : 0.16) * c.light;
      r *= shade; gg *= shade; bb *= shade;
      // A contour goes wherever the height is a whole number of them.
      const f = g / LINE;
      const whole = Math.round(f);
      const off = (Math.abs(f - whole) * LINE) / Math.max(m, 0.0004) * scale;
      const thick = whole % 5 === 0;
      const ink = Math.max(0, Math.min(1, (thick ? 1.25 : 0.85) * scale * 0.62 + 0.5 - off)) * (thick ? c.strong : c.line);
      if (ink > 0) { r += (cr - r) * ink; gg += (cg - gg) * ink; bb += (cb - bb) * ink; }
      if (l > 0.94) {
        const t = Math.min(1, (l - 0.94) / 0.06);
        const rim = l < 1.05 ? 1 - Math.abs(l - 1) / 0.055 : 0;
        r += (wr - r) * t; gg += (wg - gg) * t; bb += (wb - bb) * t;
        if (rim > 0) { r += (sr - r) * rim; gg += (sg - gg) * rim; bb += (sb - bb) * rim; }
      }
      grain = (grain * 16807) % 2147483647;
      const rough = ((grain & 7) - 3.5) * 0.7;
      const o = (py * w + px) * 4;
      out[o] = r + rough; out[o + 1] = gg + rough; out[o + 2] = bb + rough; out[o + 3] = 255;
    }
  }

  // Woods, on low gentle ground, clear of the places and what is written by them.
  const wood = noise(61);
  const r = rng(77);
  /** @type {{ x: number, y: number, s: number }[]} */
  const trees = [];
  for (let i = (W * H) / 92; i > 0; i -= 1) {
    const [x, y] = [edge + r() * (W - edge * 2), edge + 8 + r() * (H - edge * 2 - 10)];
    // Thick in the middle of a wood, thinning out to its edge.
    const thick = (wood(x / 118, y / 118) * 0.8 + wood(x / 40 + 7, y / 40) * 0.2 - 0.53) * 7;
    if (r() > thick || near(high, x, y) > 0.46 || near(wet, x, y) > 0.85 || farFrom(river, x, y) < 13) continue;
    if (x < clear.x && y < clear.y) continue;
    if (places.some((p) => Math.abs(p.x - x) < 66 && y > p.y - (p.r ? 44 : 34) && y < p.y + 48)) continue;
    trees.push({ x, y, s: 3 + r() * 1.6 + Math.min(1, thick) * 1.4 });
  }
  trees.sort((a, b) => a.y - b.y);
  return { out, w, h, x0, y0, trees };
}
