// @ts-nocheck
/**
 * @file Draws the country of the map (lib/climb/map.js) on a canvas, the
 * way a good walking map is drawn: the height of the ground worked out for
 * every point from the mountains standing on it, coloured by how high it
 * is, lit from the north-west, with contour lines, woods, water and paths.
 */
import { COLOURS, workOut } from "./ground";

/** The ground, worked out beside the page where there is a worker to do it. */
function ground(job) {
  return new Promise((done) => {
    const here = () => done(workOut(job));
    if (typeof Worker === "undefined") { here(); return; }
    let worker;
    try {
      worker = new Worker(new URL("./ground.worker.js", import.meta.url), { type: "module" });
    } catch { here(); return; }
    worker.onmessage = (e) => { worker.terminate(); done(e.data); };
    // It couldn't be fetched (offline, the first time): slower, here.
    worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); here(); };
    worker.postMessage(job);
  });
}

function smooth(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i += 1) ctx.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
  ctx.lineTo(...points[points.length - 1]);
}

/**
 * The whole sheet, drawn once. `scale`: canvas pixels to a page pixel.
 * @param {import("@/lib/climb/map").Sheet} sheet
 * @param {{ dark: boolean, scale: number, folds: number, edge: number, clear: { x: number, y: number } }} how
 *   `edge`: how wide the paper's margin is. `clear`: the corner kept free of woods, for the title
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawLand(sheet, { dark, scale, folds, edge, clear }) {
  const { W, H, places, trails, river } = sheet;
  const c = COLOURS[dark ? "dark" : "light"];
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const { out, w, h, x0, y0, trees } = await ground({
    sheet: { W, H, wide: sheet.wide, places: places.map(({ x, y, r, high }) => ({ x, y, r, high })), river, lakes: sheet.lakes }, dark, scale, edge, clear,
  });
  ctx.putImageData(new ImageData(out, w, h), x0, y0);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(edge, edge, W - edge * 2, H - edge * 2);
  ctx.save();
  ctx.clip();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // The river, wider as it goes.
  for (const [colour, more] of [[c.shore, 1.6], [c.water, 0]]) {
    ctx.strokeStyle = colour;
    for (let i = 1; i < river.length - 1; i += 1) {
      const [a, b, d] = [river[i - 1], river[i], river[i + 1]];
      ctx.lineWidth = 1.6 + (i / river.length) * 5 + more;
      ctx.beginPath();
      ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      ctx.quadraticCurveTo(b[0], b[1], (b[0] + d[0]) / 2, (b[1] + d[1]) / 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = c.wood;
  for (const { x: tx, y: ty, s } of trees) {
    ctx.beginPath();
    ctx.moveTo(tx, ty - s * 1.7);
    ctx.lineTo(tx + s * 0.72, ty);
    ctx.lineTo(tx - s * 0.72, ty);
    ctx.fill();
  }

  // Grid, and the paths.
  ctx.strokeStyle = c.grid;
  ctx.lineWidth = 1;
  const square = W < 560 ? W / 4 : W / 10;
  for (let x = square; x < W; x += square) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = square; y < H; y += square) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (const trail of trails) {
    const to = places.find((p) => p.id === trail.to);
    if (to.kind === "unclimbed") continue;
    const route = to.kind === "way";
    smooth(ctx, trail.points);
    ctx.setLineDash([]);
    ctx.strokeStyle = dark ? "rgba(10,20,22,.55)" : "rgba(255,252,240,.75)";
    ctx.lineWidth = route ? 5 : 4;
    ctx.stroke();
    ctx.setLineDash(route ? [7, 5] : [4, 4.5]);
    ctx.strokeStyle = route ? c.route : c.path;
    ctx.lineWidth = route ? 2.4 : 1.6;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // The neat line round it, and the numbers of its squares.
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(edge, edge, W - edge * 2, H - edge * 2);
  if (edge > 15) {
    ctx.fillStyle = c.ink;
    ctx.globalAlpha = 0.7;
    ctx.font = "500 11px Jost, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i * square < W; i += 1) for (const y of [edge / 2, H - edge / 2]) ctx.fillText(String(i + 1).padStart(2, "0"), (i + 0.5) * square, y);
    for (let i = 0; (i + 0.5) * square < H; i += 1) for (const x of [edge / 2, W - edge / 2]) ctx.fillText(String.fromCharCode(65 + (i % 26)), x, (i + 0.5) * square);
    ctx.globalAlpha = 1;
  }

  // Where it has been folded: a soft valley or a worn ridge.
  for (let i = 1; i < folds; i += 1) {
    const x = (W * i) / folds;
    const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    const [a, b] = i % 2 ? ["rgba(60,38,12,.13)", "rgba(255,255,255,.2)"] : ["rgba(255,255,255,.2)", "rgba(60,38,12,.13)"];
    g.addColorStop(0, "transparent");
    g.addColorStop(0.49, dark ? a.replace("255,255,255,.2", "255,255,255,.05") : a);
    g.addColorStop(0.51, dark ? b.replace("255,255,255,.2", "255,255,255,.05") : b);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(x - 16, 0, 32, H);
  }
  ctx.restore();
  return canvas;
}
