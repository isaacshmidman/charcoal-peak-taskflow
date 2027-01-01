// @ts-nocheck
/**
 * @file The things that stand on the land, built out of a few simple
 * shapes: base camp's tents, the signpost, the standing stones, the hut by
 * the lake, the climber and the dog. Each is one piece, with its colours in
 * its corners, so a whole place is drawn at once.
 */
import * as THREE from "three";
import { rng } from "@/lib/sky";
import { chosen, COATS, HATS, JACKETS, look, PACKS, SKINS } from "@/lib/climb/look";

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

/** Shapes gathered into one. */
export class Kit {
  parts = [];

  /** @param {THREE.BufferGeometry} shape @param {string} colour @param {{ at?: number[], turn?: number[], size?: number | number[], glow?: number }} [how] */
  add(shape, colour, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, glow = 0 } = {}) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    const s = Array.isArray(size) ? size : [size, size, size];
    g.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...turn)), new THREE.Vector3(...s)));
    g.computeVertexNormals();
    this.parts.push({ g, c: new THREE.Color(colour), glow });
    return this;
  }

  box(colour, w, h, d, how) { return this.add(new THREE.BoxGeometry(w, h, d), colour, how); }
  rod(colour, r, h, how, sides = 6) { return this.add(new THREE.CylinderGeometry(r, r, h, sides), colour, how); }
  cone(colour, r, h, how, sides = 6) { return this.add(new THREE.ConeGeometry(r, h, sides), colour, how); }
  stone(colour, r, how, detail = 0) { return this.add(new THREE.IcosahedronGeometry(r, detail), colour, how); }

  build() {
    const total = this.parts.reduce((sum, p) => sum + p.g.attributes.position.count, 0);
    const [position, normal, tint] = [new Float32Array(total * 3), new Float32Array(total * 3), new Float32Array(total * 3)];
    const glow = new Float32Array(total);
    let i = 0;
    for (const { g, c, glow: shine } of this.parts) {
      const n = g.attributes.position.count;
      position.set(g.attributes.position.array, i * 3);
      normal.set(g.attributes.normal.array, i * 3);
      for (let k = i; k < i + n; k += 1) { tint[k * 3] = c.r; tint[k * 3 + 1] = c.g; tint[k * 3 + 2] = c.b; glow[k] = shine; }
      i += n;
      g.dispose();
    }
    const whole = new THREE.BufferGeometry();
    whole.setAttribute("position", new THREE.BufferAttribute(position, 3));
    whole.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    whole.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    whole.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
    return whole;
  }
}

const WOOD = "#8a6440";
const DARKWOOD = "#5f4127";
const ROCK = "#a3a9a6";

/** A tent: two sheets leaning together, with a dark way in. */
function tent(kit, colour, x, z, turn, s = 1) {
  const g = new THREE.BufferGeometry();
  const [w, h, d] = [1.7 * s, 2.3 * s, 2.3 * s];
  const [a, b, c, a2, b2, c2] = [[-w, 0, d], [w, 0, d], [0, h, d * 0.86], [-w, 0, -d], [w, 0, -d], [0, h, -d * 0.86]];
  const faces = [[a, c, a2], [a2, c, c2], [b, b2, c], [c, b2, c2], [a, b, c], [a2, c2, b2]];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(faces.flat(2)), 3));
  kit.add(g, colour, { at: [x, 0, z], turn: [0, turn, 0] });
  const door = new THREE.BufferGeometry();
  door.setAttribute("position", new THREE.BufferAttribute(new Float32Array([[-w * 0.42, 0, d + 0.04], [w * 0.42, 0, d + 0.04], [0, h * 0.78, d * 0.9 + 0.04]].flat()), 3));
  kit.add(door, "#ffd27a", { at: [x, 0, z], turn: [0, turn, 0], glow: 1 });
}

function fire(kit, x, z, s = 1) {
  for (let i = 0; i < 3; i += 1) kit.rod(DARKWOOD, 0.16 * s, 1.7 * s, { at: [x, 0.25 * s, z], turn: [Math.PI / 2, 0, (i * Math.PI) / 3] });
  for (let i = 0; i < 7; i += 1) kit.stone("#7f8583", 0.34 * s, { at: [x + Math.sin(i * 0.9) * 1.25 * s, 0.12, z + Math.cos(i * 0.9) * 1.25 * s] });
  kit.cone("#ff7a2e", 0.62 * s, 1.7 * s, { at: [x, 1.05 * s, z], glow: 1.4 });
  kit.cone("#ffd35a", 0.36 * s, 1.1 * s, { at: [x + 0.1, 0.8 * s, z + 0.2], glow: 1.4 });
}

function flag(kit, colour, { x = 0, z = 0, h = 5, s = 1, y = 0 } = {}) {
  kit.rod("#e9dfc8", 0.09 * s, h, { at: [x, y + h / 2, z] });
  const g = new THREE.BufferGeometry();
  const [t, l] = [y + h - 0.1, 2 * s];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([[x, t, z], [x, t - 1.35 * s, z], [x + l, t - 0.62 * s, z], [x, t, z], [x + l, t - 0.62 * s, z], [x, t - 1.35 * s, z]].flat()), 3));
  kit.add(g, colour, { glow: 0.35 });
}

function cairn(kit, x, z, high, seed) {
  const r = rng(seed);
  let y = 0;
  for (let i = 0; i < high; i += 1) {
    const w = 1.25 * (1 - (i / high) * 0.72);
    kit.stone(["#a9aeab", "#8d9491", "#c0bfb4"][i % 3], w, { at: [x + (r() - 0.5) * 0.2, y + w * 0.4, z + (r() - 0.5) * 0.2], size: [1, 0.5, 1], turn: [0, r() * 6, 0] }, 1);
    y += w * 0.72;
  }
}

/** What stands at each kind of place, about its own middle. */
const BUILD = {
  home(kit) {
    tent(kit, "#e2521f", -2.6, 0.4, 0.5, 1.15);
    tent(kit, "#ffc02e", 2.7, -1.3, -0.45);
    tent(kit, "#2f8f83", 0.2, -4.4, 0.1, 0.85);
    fire(kit, 0.6, 2.6, 0.7);
    flag(kit, "#ffffff", { x: -5.2, z: -1.4, h: 6 });
    kit.box(WOOD, 1, 0.8, 0.8, { at: [4.9, 0.4, 1.4], turn: [0, 0.4, 0] }).box("#a37a50", 0.8, 0.6, 0.7, { at: [5.1, 1.1, 1.3], turn: [0, 0.1, 0] });
  },
  today(kit) {
    kit.rod(DARKWOOD, 0.3, 5.4, { at: [-2.4, 2.7, 0], turn: [0, 0, -0.05] }).rod(DARKWOOD, 0.3, 5.4, { at: [2.4, 2.7, 0], turn: [0, 0, 0.05] });
    kit.rod(WOOD, 0.28, 6.4, { at: [0, 5.2, 0], turn: [0, 0, Math.PI / 2] }).box("#ffc02e", 3.4, 1.15, 0.2, { at: [0, 4.2, 0.1], glow: 0.5 });
    kit.stone("#ffe9a8", 0.36, { at: [-2.4, 4.2, 0.5], glow: 1.3 }, 1).stone("#ffe9a8", 0.36, { at: [2.4, 4.2, 0.5], glow: 1.3 }, 1);
  },
  tasks(kit) {
    kit.rod(DARKWOOD, 0.24, 6.4, { at: [0, 3.2, 0] });
    [["#ffc02e", 5.6, 0.3, 1], ["#e2521f", 4.6, 2.7, 1], ["#ffffff", 3.7, -0.5, 1], ["#3a9a90", 2.8, 2.2, 1]].forEach(([c, y, turn]) => {
      kit.box(c, 2.7, 0.62, 0.16, { at: [Math.cos(turn) * 1.3, y, -Math.sin(turn) * 1.3], turn: [0, turn, 0], glow: 0.18 });
    });
    kit.stone(ROCK, 0.8, { at: [0.6, 0.2, 0.5], size: [1, 0.6, 1] }).stone("#8d9491", 0.6, { at: [-0.7, 0.2, 0.2], size: [1, 0.6, 1] });
  },
  calendar(kit) {
    // One stone to a day.
    for (let i = 0; i < 7; i += 1) {
      const a = -1.35 + i * 0.45;
      const [x, z] = [Math.sin(a) * 5.2, -Math.cos(a) * 5.2 + 2.2];
      kit.box(i ? ROCK : "#ffd98a", 1.25, 3.5 + (i % 3) * 0.55, 0.75, { at: [x, 1.7, z], turn: [0, -a, (i % 2 ? 1 : -1) * 0.04], glow: i ? 0 : 0.5 });
    }
    kit.rod("#8d9491", 1.5, 0.4, { at: [0, 0.2, 1.6] }, 12).box("#ffc02e", 0.14, 1.3, 1, { at: [0, 0.9, 1.6], turn: [0.5, 0, 0], glow: 0.4 });
  },
  notes(kit) {
    kit.box("#a9744a", 5, 2.7, 3.8, { at: [0, 1.35, 0] });
    for (const s of [1, -1]) kit.box("#6b3d2a", 5.7, 0.26, 3, { at: [0, 3.45, s * 1.12], turn: [s * 0.72, 0, 0] });
    kit.add(new THREE.CylinderGeometry(0, 2.1, 1.7, 4, 1), "#a9744a", { at: [0, 3.4, 0], turn: [0, Math.PI / 4, 0], size: [1.62, 1, 0.9] });
    kit.box("#ffd98a", 1, 1, 0.1, { at: [-1.3, 1.6, 1.93], glow: 1.3 }).box("#5f3a22", 1, 1.9, 0.1, { at: [0.9, 0.95, 1.93] }).box("#ffd98a", 0.1, 1, 1, { at: [2.53, 1.6, 0], glow: 1.3 });
    kit.box("#8d9491", 0.7, 1.9, 0.7, { at: [1.6, 4.4, -0.7] });
    kit.box(WOOD, 1.2, 0.14, 3.4, { at: [-4.6, 0.3, 1.5], turn: [0, 0.9, 0] });
  },
  completed(kit) { cairn(kit, 0, 0, 7, 3); cairn(kit, 3, 1.1, 5, 8); cairn(kit, -2.7, 1.5, 4, 5); cairn(kit, 1, 3, 3, 9); },
  expeditions(kit) {
    kit.rod(DARKWOOD, 0.2, 5, { at: [-2, 2.5, 0] }).rod(DARKWOOD, 0.2, 5, { at: [2, 2.5, 0] }).box("#f3e7c9", 4.6, 2.6, 0.18, { at: [0, 3.3, 0], glow: 0.15 }).box("#e2521f", 4.9, 0.34, 0.5, { at: [0, 4.8, 0] });
    kit.cone("#4f9a94", 0.8, 1.2, { at: [-0.8, 3, 0.12], size: [1, 1, 0.1] }, 4).cone("#e2521f", 1, 1.7, { at: [0.7, 3.2, 0.13], size: [1, 1, 0.1] }, 4);
    ["#e2521f", "#ffc02e", "#ffffff", "#3a9a90", "#2f7fc4"].forEach((c, i) => kit.box(c, 0.7, 0.6, 0.05, { at: [2.9 + i * 0.95, 4.2 - Math.sin((i / 4) * Math.PI) * 0.9, 0.3 + i * 0.2], glow: 0.2 }));
    kit.rod(DARKWOOD, 0.14, 4.6, { at: [7.4, 2.3, 1.3] });
  },
  range(kit) {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.rod(DARKWOOD, 0.16, 5, { at: [x * 1.25, 2.5, z * 1.25], turn: [z * 0.08, 0, -x * 0.08] });
    kit.box(WOOD, 3.4, 0.26, 3.4, { at: [0, 5, 0] }).box("#a37a50", 3.4, 0.7, 0.1, { at: [0, 5.6, 1.65] }).box("#a37a50", 0.1, 0.7, 3.4, { at: [1.65, 5.6, 0] });
    kit.cone("#e2521f", 2.7, 1.5, { at: [0, 8, 0], turn: [0, Math.PI / 4, 0] }, 4);
    for (const x of [-1.3, 1.3]) kit.rod(DARKWOOD, 0.1, 2.4, { at: [x, 6.2, -1.3] }).rod(DARKWOOD, 0.1, 2.4, { at: [x, 6.2, 1.3] });
    kit.rod("#ffc02e", 0.22, 1.9, { at: [0, 6, 1], turn: [1.2, 0, 0], glow: 0.3 }, 8);
  },
  settings(kit) {
    kit.box("#2f8f83", 2.6, 3.6, 1.9, { at: [0, 1.9, 0], turn: [-0.08, 0, 0] }).box("#ffc02e", 2.7, 0.9, 2.1, { at: [0, 4, -0.1], turn: [-0.08, 0, 0], glow: 0.15 }).box("#1f6b62", 1.8, 1.4, 0.8, { at: [0, 1.3, 1.1] });
    kit.rod("#e2521f", 0.55, 3.4, { at: [0, 4.9, -0.2], turn: [0, 0, Math.PI / 2] }, 8).rod("#cfd6d4", 0.09, 4.4, { at: [1.8, 2.2, 0.5], turn: [0.1, 0, -0.14] }).box("#6d4a2b", 1, 0.2, 0.3, { at: [2.05, 4.3, 0.7] });
    kit.rod("#c0432f", 0.5, 1, { at: [-2.2, 0.5, 0.9] }, 8);
  },
  deleted(kit) {
    [[-4.5, 2.4, 0.1], [-1, 3.2, -0.12], [3.2, 2.8, 0.08]].forEach(([x, z, lean]) => kit.rod("#e2521f", 0.14, 3, { at: [x, 1.4, z], turn: [0, 0, lean] }).rod("#ffffff", 0.16, 0.6, { at: [x, 2, z], turn: [0, 0, lean] }));
    const r = rng(12);
    for (let i = 0; i < 9; i += 1) kit.cone(["#bfe0ea", "#9ccbdc", "#e3f4f8"][i % 3], 0.5 + r() * 0.5, 1.6 + r() * 2.2, { at: [(r() - 0.5) * 11, 0.7, -2.4 - r() * 2.4], turn: [(r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6], glow: 0.25 }, 5);
  },
  camp(kit) {
    // Its fire is a thing of its own (buildFire): it can be put out.
    tent(kit, "#e2521f", 5.4, 3.4, -0.75, 1.1);
    for (let i = 0; i < 8; i += 1) kit.stone("#7f8583", 0.42, { at: [Math.sin(i * 0.79) * 1.6, 0.12, Math.cos(i * 0.79) * 1.6] });
    kit.rod(WOOD, 0.42, 3, { at: [-2.9, 0.42, 0.6], turn: [Math.PI / 2, 0, 0.35] }, 7).rod(WOOD, 0.42, 3, { at: [2.8, 0.42, 0.4], turn: [Math.PI / 2, 0, -0.3] }, 7);
  },
  training(kit) {
    // A flat stone to sit on, and a bell between two posts.
    kit.rod("#b9b8ab", 1.9, 0.5, { at: [0, 0.2, 0] }, 9);
    for (const x of [1.9, 4.5]) kit.rod(DARKWOOD, 0.17, 4, { at: [x, 2, 1.6] });
    kit.box("#e2521f", 3.9, 0.3, 0.6, { at: [3.2, 4.1, 1.6] }).rod(DARKWOOD, 0.06, 0.6, { at: [3.2, 3.7, 1.6] });
    kit.add(new THREE.CylinderGeometry(0.42, 0.72, 1.2, 9), "#ffc02e", { at: [3.2, 2.9, 1.6], glow: 0.35 }).stone(DARKWOOD, 0.15, { at: [3.2, 2.2, 1.6] });
    [[-3.4, 2.4, 0.5], [-4.3, 0.6, 0.72], [-3, -2.2, 0.42]].forEach(([x, z, r]) => kit.stone(ROCK, r, { at: [x, r * 0.3, z], size: [1, 0.6, 1] }, 1));
  },
  climb(kit) { flag(kit, "#e2521f", { h: 7, s: 1.7 }); kit.stone(ROCK, 1, { size: [1.2, 0.6, 1.2] }); },
  tag(kit) { kit.rod("#e9dfc8", 0.1, 2.2, { at: [0, 1.1, 0] }).stone("#ffffff", 0.34, { at: [0, 2.3, 0], glow: 0.7 }, 1); },
  // A white one marks the goal; the red one is planted by hand, at the top.
  way(kit) { flag(kit, "#ffffff", { h: 4.4, s: 1.15 }); },
  reached(kit) { flag(kit, "#e2521f", { h: 5, s: 1.5 }); kit.stone("#ffc02e", 0.3, { at: [0, 5.1, 0], glow: 0.8 }, 1); },
  tentlit(kit) { tent(kit, "#e2521f", 0, 0, 0, 0.62); },
  tentdark(kit) { tent(kit, "#8d9491", 0, 0, 0, 0.62); },
  // Where someone climbing has stopped for a rest.
  rest(kit) { tent(kit, "#ffc02e", 0, 0, 0, 0.75); fire(kit, -1.9, 1.7, 0.42); },
  bolt(kit) { flag(kit, "#ffffff", { h: 1.5, s: 0.42 }); },
  clipped(kit) { flag(kit, "#ffc02e", { h: 1.5, s: 0.42 }); },
};

/** @param {string} kind */
export function buildPlace(kind) {
  const kit = new Kit();
  (BUILD[kind] || BUILD.tag)(kit);
  return kit.build();
}

/** Where light falls from each place after dark: x, y, z, how big, what colour. */
export const LIGHTS = {
  home: [[0.6, 1, 2.6, 7, "#ff8a3c"], [-2.2, 1, 2.6, 3.4, "#ffc56a"]], today: [[-2.4, 4.2, 0.5, 4, "#ffd98a"], [2.4, 4.2, 0.5, 4, "#ffd98a"]],
  notes: [[-1.3, 1.6, 2.2, 5, "#ffc56a"]], camp: [[0, 1.3, 0, 12, "#ff7a2e"]], tasks: [[0, 5.2, 0.4, 2.6, "#ffd98a"]], training: [[3.2, 2.9, 1.6, 4.5, "#ffd98a"]], range: [[0, 6.6, 0, 4, "#ffc56a"]], calendar: [[-5, 2.4, 1.2, 3.6, "#ffd98a"]],
};

/** A fir, for a wood of them. */
export function buildTree() {
  return new Kit().rod("#6b4a30", 0.13, 0.7, { at: [0, 0.35, 0] }, 4).cone("#ffffff", 0.86, 1.5, { at: [0, 1.15, 0] }, 6).cone("#ffffff", 0.62, 1.3, { at: [0, 1.95, 0], turn: [0, 0.5, 0] }, 6).build();
}
/** A scrap of paper, or a spark. */
export const buildBit = () => new Kit().box("#ffffff", 0.42, 0.05, 0.3, { glow: 1 }).build();
export const buildStep = () => new Kit().box("#ffffff", 0.34, 0.07, 0.95).build();
export const buildLantern = () => new Kit().rod("#6b4a30", 0.09, 1.7, { at: [0, 0.85, 0] }, 5).build();
export const buildBulb = () => new Kit().stone("#ffffff", 0.52, { glow: 1.5 }, 2).build();
export function buildPuff() {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const n = g.attributes.position.count;
  // Lit as if from all round, as cloud is: the underside is never black.
  const lit = g.attributes.normal;
  for (let i = 0; i < n; i += 1) { const v = new THREE.Vector3().fromBufferAttribute(lit, i); v.y = v.y * 0.6 + 0.75; v.normalize(); lit.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute("tint", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

/** The word on the board over the trail, to be read by someone standing under it. */
export function buildWord(word, colour = "#3a2a14") {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 128;
  const pen = canvas.getContext("2d");
  pen.font = "600 92px Jost, system-ui, sans-serif";
  pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillStyle = colour;
  pen.fillText(word, 256, 70, 480);
  const map = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  return mesh;
}

/**
 * The climber, in the person's own colours, in pieces that move: the body,
 * a leg and an arm (each hanging from where it turns), and the glass.
 */
export function buildHiker(dark) {
  const mine = look();
  const c = (all, id) => chosen(all, id)[dark ? "dark" : "light"] || chosen(all, id).light;
  const [jacket, hat, pack, skin] = [c(JACKETS, mine.jacket), c(HATS, mine.hat), c(PACKS, mine.pack), c(SKINS, mine.skin)];
  const body = new Kit().rod(jacket, 0.46, 1.15, { at: [0, 1.5, 0], turn: [0.1, 0, 0] }, 8).box(pack, 0.76, 1, 0.46, { at: [0, 1.62, -0.55], turn: [0.1, 0, 0] });
  body.rod("#e2521f", 0.17, 0.8, { at: [0, 2.2, -0.56], turn: [0, 0, Math.PI / 2] }, 7);
  body.stone(skin, 0.36, { at: [0, 2.4, 0.08] }, 1).stone(hat, 0.39, { at: [0, 2.58, 0.02], size: [1, 0.75, 1] }, 1);
  const leg = new Kit().rod("#3a4654", 0.17, 1, { at: [0, -0.5, 0] }).box("#4b2f1a", 0.32, 0.2, 0.52, { at: [0, -0.94, 0.09] });
  const arm = new Kit().rod(jacket, 0.14, 0.95, { at: [0, -0.45, 0] }).stone(skin, 0.15, { at: [0, -0.95, 0] });
  const glass = new Kit().add(new THREE.TorusGeometry(0.34, 0.06, 5, 14), "#ffc02e", { at: [0.44, 2.2, 0.98], glow: 0.7 }).rod(DARKWOOD, 0.06, 0.6, { at: [0.46, 1.68, 0.92] });
  return { body: body.build(), leg: leg.build(), arm: arm.build(), glass: glass.build() };
}

/** The camp's fire, to be lit and put out. */
export function buildFire() { const kit = new Kit(); fire(kit, 0, 0, 1.25); return kit.build(); }

/**
 * One of the real mountains (lib/climb/metres.js), standing out of the
 * clouds a long way off: the same shape every time, snow on the tall ones.
 * It is climbed on the side that faces you, `share` of the way so far.
 */
export function buildAlp({ high, seed, snow, share }) {
  const r = rng(seed * 31 + 5);
  const [rings, sides] = [8, 16];
  const half = 13 + high * 0.72;
  const rough = Array.from({ length: (rings + 1) * sides }, () => r() - 0.5);
  const on = (ring, side) => {
    const t = ring / rings;
    const a = (side / sides) * Math.PI * 2;
    const k = rough[ring * sides + (((side % sides) + sides) % sides)];
    const out = half * (1 - t) ** 1.15 * (1 + k * 0.42) + (t < 1 ? 0.6 : 0);
    return new THREE.Vector3(Math.sin(a) * out, high * t + (t && t < 1 ? k * high * 0.07 : 0), Math.cos(a) * out);
  };
  const [rock, dark, white, low] = ["#8f9a9c", "#77858a", "#ffffff", "#7d9a8c"];
  const kit = new Kit();
  const byColour = new Map();
  for (let ring = 0; ring < rings; ring += 1) for (let side = 0; side < sides; side += 1) {
    const [a, b, c, d] = [on(ring, side), on(ring, side + 1), on(ring + 1, side), on(ring + 1, side + 1)];
    for (const three of [[a, b, c], [b, d, c]]) {
      const mid = (three[0].y + three[1].y + three[2].y) / 3 / high;
      const colour = mid > snow + rough[ring * sides + side] * 0.12 ? white : mid < 0.24 ? low : (ring + side) % 2 ? rock : dark;
      if (!byColour.has(colour)) byColour.set(colour, []);
      byColour.get(colour).push(...three.flatMap((v) => v.toArray()));
    }
  }
  for (const [colour, points] of byColour) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3)); kit.add(g, colour); }
  const steps = Math.round(26 * share);
  for (let i = 1; i <= steps; i += 1) {
    const t = (i / 26) * 0.98;
    const side = Math.sin(t * 8) * 1.3 * (1 - t * 0.5);
    const [ring, near] = [Math.min(rings - 1, Math.floor(t * rings)), Math.floor(side)];
    const [f, k] = [t * rings - ring, side - near];
    const p = on(ring, near).lerp(on(ring, near + 1), k).lerp(on(ring + 1, near).lerp(on(ring + 1, near + 1), k), f);
    kit.stone("#ffc02e", 0.75, { at: [p.x, p.y + 0.3, p.z + 0.7], glow: 0.9 }, 1);
    if (i === steps && share < 1) flag(kit, "#ffc02e", { x: p.x, y: p.y, z: p.z + 0.9, h: 7, s: 2 });
  }
  if (share >= 1) flag(kit, "#e2521f", { y: high - 0.6, h: 9, s: 3 });
  return kit.build();
}

export function buildDog(dark) {
  const coat = chosen(COATS, look().dog);
  const body = dark ? coat.dark : coat.light;
  const kit = new Kit();
  kit.rod(body, 0.26, 1, { at: [0, 0.62, 0], turn: [Math.PI / 2, 0, 0] }, 7).stone(body, 0.29, { at: [0, 0.95, 0.62] }, 1).box(body, 0.2, 0.18, 0.3, { at: [0, 0.88, 0.9] });
  for (const x of [-0.17, 0.17]) kit.rod(body, 0.07, 0.6, { at: [x, 0.3, 0.36] }).rod(body, 0.07, 0.6, { at: [x, 0.3, -0.36] }).box(coat.ears, 0.1, 0.28, 0.16, { at: [x * 1.5, 1.02, 0.56] });
  return kit.rod(body, 0.07, 0.55, { at: [0, 0.95, -0.6], turn: [-0.6, 0, 0] }).build();
}
