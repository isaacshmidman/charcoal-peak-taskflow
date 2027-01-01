// @ts-nocheck
/**
 * @file The mountain in three dimensions: the land (lib/world/land.js) as a
 * surface, everything standing on it, the camera that goes round it or
 * stands on it, and the magnifying glass, which is the same land drawn a
 * second time through a narrower eye.
 *
 * It draws only when something moves. After a few seconds with nobody
 * touching it, it is a still picture and costs nothing.
 *
 * It knows nothing of the page over it: it is told where things are
 * (`setWorld`), and says after each frame where they are on the screen
 * (`onFrame`), for the words and buttons to be put there.
 */
import * as THREE from "three";
import { rng } from "@/lib/sky";
import { along, around, CLOUDS, DAY_TURN, EDGE, isHidden, landWith, SUMMIT, turnBetween } from "@/lib/world/land";
import { beamMaterial, cloudMaterial, glassMaterial, glowMaterial, groundMaterial, light, skyMaterial, thingMaterial, waterMaterial } from "./shaders";
import { buildAlp, buildBit, buildBulb, buildDog, buildFire, buildHiker, buildLantern, buildPlace, buildPuff, buildStep, buildTree, buildWord, LIGHTS } from "./props";

THREE.ColorManagement.enabled = false;

const REACH = 122;
/** How far off you are to see the whole of it. */
const FAR = 182;
/** Where the board over the trail is: how high its middle, and how far forward its face. */
const BOARD = [4.68, 0.3];
/** How high a person's eyes are. */
const EYE = 2.7;
/** How much the glass enlarges. */
export const POWER = 2.3;
/** The coarsest a slow machine's picture gets. */
const LEAST = 0.35;
/** How long it goes on moving by itself after it was last touched. */
const AWAKE = 7000;
/** How tall Everest is on the skyline, seen from the lookout, and how far apart the mountains out there stand. */
const EVEREST = 76;
const APART = (17 * Math.PI) / 180;
/** How far up a line someone is who is `share` of the way up it: from clear of the gate at its foot to just under the top. */
const upLine = (share) => 0.085 + clamp(share, 0, 1) * 0.9;
/** How many scraps of paper, or sparks, can be in the air at once. */
const MOST_BITS = 260;
const PAPER = ["#ffc02e", "#e2521f", "#ffffff", "#4f9bd9", "#6cc28a"];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const DAYLIGHT = {
  light: { low: "#b9cd92", wood: "#86b08d", rock: "#94a09e", high: "#bcc4c3", tree: "#3f7d6b", path: "#7b5633", paper: "#f6eed9", line: "#5c4b32", lines: 0.2 },
  dark: { low: "#6f9180", wood: "#4c7b72", rock: "#66787c", high: "#8fa0a3", tree: "#2c5d56", path: "#d8bd8c", paper: "#22343a", line: "#cfe2da", lines: 0.13 },
};

export class MountainScene {
  /** @param {HTMLCanvasElement} canvas @param {{ still: boolean, small: boolean, slow?: boolean, onFrame: () => void, onLost?: () => void }} how */
  constructor(canvas, { still, small, slow = false, onFrame, onLost }) {
    this.canvas = canvas;
    this.still = still;
    this.small = small || slow;
    this.onFrame = onFrame;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !slow, powerPreference: "low-power", alpha: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.sharp = Math.min(window.devicePixelRatio || 1, 2);
    this.lost = (e) => { e.preventDefault(); this.gone = true; onLost?.(); };
    canvas.addEventListener("webglcontextlost", this.lost);

    this.world = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.3, 1400);
    this.eye = new THREE.PerspectiveCamera(38, 1, 0.3, 1400);
    this.eye.layers.enable(1);
    /** What is seen only through the glass. */
    this.beams = new THREE.Group();
    this.world.add(this.beams);

    this.over = new THREE.Scene();
    this.flat = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
    this.glassPic = new THREE.WebGLRenderTarget(16, 16, { samples: slow ? 0 : 4, generateMipmaps: false });
    this.glass = new THREE.Mesh(new THREE.CircleGeometry(1, 72), glassMaterial());
    this.glass.material.uniforms.uPic.value = this.glassPic.texture;
    this.glass.frustumCulled = false;
    this.over.add(this.glass);

    this.ground = groundMaterial();
    this.thing = thingMaterial();
    this.glow = glowMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), skyMaterial());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -5;
    this.world.add(this.sky);
    this.makeFar();

    /** Going round it: which way, how high up, how far off, looking at what. */
    this.orbit = { turn: 0, tilt: 0.36, far: FAR, at: new THREE.Vector3(0, 10, 0) };
    this.want = { turn: 0, tilt: 0.36, far: FAR, at: new THREE.Vector3(0, 10, 0) };
    /** Standing on it: where, facing which way, up or down, how far the eyes are narrowed. */
    this.stand = null;
    this.travel = null;
    /** The glass: its middle, how big it is, and how far from its middle the spot it enlarges is. */
    this.lens = { x: 0, y: 0, r: 0, dx: 0, dy: 0, wantX: 0, wantY: 0, wantR: 0, wantDx: 0, wantDy: 0 };
    this.lamp = 1;
    this.rise = still ? 1 : 0;
    this.until = 0;
    /** What is being done here, if not just looking: a climb, camp, the lookout, or an expedition (`climb`, `camp`, `range`, `training`, `way`). */
    this.play = null;
    /** How much of the picture a panel lies over, so that what matters is in the middle of the rest. */
    this.room = { x: 0, y: 0, wantX: 0, wantY: 0 };
    this.heat = 1;
    this.leap = 0;
    this.bits = [];
    /** Whatever else has words to put over the picture, after each frame. */
    this.watchers = new Set();
    this.marks = [];
    this.slow = 0;
    this.quality = slow ? 0.5 : 1;
    this.frame = this.frame.bind(this);
    this.onVisible = () => { if (document.visibilityState === "visible") this.wake(); };
    document.addEventListener("visibilitychange", this.onVisible);
  }

  /** The clouds below, and mountains nobody has been to on the skyline. */
  makeFar() {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1000, 64).rotateX(-Math.PI / 2), cloudMaterial());
    sea.position.y = CLOUDS;
    this.world.add(sea);
    this.skyline = new THREE.Group();
    [[300, 34, 5], [420, 62, 9], [560, 92, 14]].forEach(([r, high, seed], ring) => {
      const next = rng(seed);
      const waves = Array.from({ length: 9 }, (_, i) => [3 + i * 3 + Math.floor(next() * 3), next() * 6.28, 1 / (1.4 + i)]);
      const n = 260;
      const pos = [];
      const idx = [];
      for (let i = 0; i <= n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const h = Math.max(0.05, 0.36 + waves.reduce((sum, [k, p, s]) => sum + Math.abs(Math.sin(a * k * 0.5 + p)) * s, 0) * 0.27 - 0.42);
        pos.push(Math.sin(a) * r, CLOUDS + h * high, Math.cos(a) * r, Math.sin(a) * r, CLOUDS - 30, Math.cos(a) * r);
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const line = new THREE.Mesh(g, new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...light, uCol: { value: new THREE.Color() }, uAir: { value: 0.35 + ring * 0.2 } },
        vertexShader: "varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform vec3 uCol, uHazeCol, uCloudCol; uniform float uAir; varying float vY; void main() { vec3 c = mix(uCol, uHazeCol, uAir); gl_FragColor = vec4(mix(mix(uCloudCol, uHazeCol, 0.6), c, smoothstep(-8.0, 12.0, vY)), 1.0); }`,
      }));
      this.skyline.add(line);
    });
    this.world.add(this.skyline);
  }

  // ── Light ──

  /**
   * @param {{ sky: string[], hill: string[], body: string, glow: string, cloud: string, dark: boolean, stars: number, up: boolean, progress: number, season: string | null, gloom: number }} c
   */
  setLight(c) {
    this.colours = c;
    this.ambient = null;
    const of = (hex) => new THREE.Color(hex);
    const white = of("#ffffff");
    const set = (u, colour) => u.value.copy(colour);
    const grey = c.gloom * 0.35;
    // It comes up on the right, is highest at noon, and goes down on the left; the moon does the same.
    const a = Math.PI * clamp(c.progress, 0.04, 0.96);
    light.uSun.value.set(Math.cos(a), 0.18 + Math.sin(a) * 0.72, 0.42).normalize();
    const amb = of(c.sky[1]).lerp(white, c.dark ? 0.12 : 0.45);
    const sun = of(c.body).lerp(white, 0.3);
    const [low, much] = c.dark ? (c.up ? [0.92, 0.46] : [0.98, 0.2]) : c.up ? [0.72, 0.5] : [0.82, 0.26];
    set(light.uAmb, c.dark ? amb.lerp(of("#7fa3b4"), c.up ? 0.38 : 0.34).multiplyScalar(low) : amb.multiplyScalar(low));
    set(light.uSunCol, sun.multiplyScalar(much * (1 - grey)));
    set(light.uHazeCol, of(c.sky[1]).lerp(of(c.sky[2]), 0.55));
    set(light.uCloudCol, of(c.cloud).lerp(of(c.sky[2]), c.dark ? 0.1 : 0.12).lerp(of(c.dark ? "#1a262e" : "#93a4aa"), grey));
    light.uDark.value = c.dark ? 1 : 0;
    const s = this.sky.material.uniforms;
    set(s.uTop, of(c.sky[0])); set(s.uMid, of(c.sky[1])); set(s.uLow, of(c.sky[2])); set(s.uBody, of(c.body)); set(s.uGlowCol, of(c.glow));
    s.uStars.value = c.stars;
    s.uUp.value = c.up ? 1 : 0;
    this.skyline.children.forEach((line, i) => set(line.material.uniforms.uCol, of(c.hill[2 - i])));

    const day = DAYLIGHT[c.dark ? "dark" : "light"];
    const g = this.ground.uniforms;
    const turned = { autumn: ["#c9a35a", 0.4], spring: ["#a8d07a", 0.3] }[c.season];
    const meadow = of(day.low);
    const wood = of(day.wood);
    if (turned) { meadow.lerp(of(turned[0]), turned[1] * 0.6); wood.lerp(of(turned[0]), turned[1] * 0.7); }
    set(g.uLow, meadow); set(g.uWood, wood); set(g.uRock, of(day.rock)); set(g.uHigh, of(day.high)); set(g.uPaper, of(day.paper)); set(g.uLine, of(day.line));
    g.uSnowCol.value.set(c.dark ? "#dbe9ee" : "#ffffff");
    g.uLines.value = day.lines;
    g.uSnow.value = { winter: 21, spring: 30, summer: 38, autumn: 34 }[c.season] ?? 34;
    g.uFrost.value = c.season === "winter" ? 0.72 : 0;
    const night = c.dark ? (c.up ? 0.55 : 1) : c.up ? 0 : 0.6;
    this.thing.uniforms.uGlow.value = 0.35 + night * 0.65;
    this.glow.uniforms.uGlow.value = 0.1 + night * 0.62;
    if (this.water) { set(this.water.material.uniforms.uTop, of(c.sky[1])); set(this.water.material.uniforms.uDeep, of(c.hill[c.dark ? 3 : 2])); }
    if (this.trees) this.paintTrees();
    this.repaint();
    if (this.hiker && this.wasDark !== c.dark) this.dress();
    this.wasDark = c.dark;
    this.shadeGround();
    this.wake(400);
  }

  // ── The land ──

  /**
   * What stands where.
   * @param {{ places: any[], trails: any[], faces: any[], lateBy: number }} world
   */
  setWorld(world) {
    const first = !this.land;
    const before = this.shape;
    this.world_ = world;
    const lake = world.places.find((p) => p.id === "notes");
    this.lake = lake ? { x: lake.x - 8.5, z: lake.z + 4.5, r: 7.5 } : null;
    const shape = JSON.stringify([world.places.map((p) => [p.id, Math.round(p.x * 10), Math.round(p.z * 10), p.r && Math.round(p.r * 4), p.high && Math.round(p.high * 4)])]);
    if (shape !== before) {
      this.shape = shape;
      this.land = landWith({
        peaks: world.places.filter((p) => p.r).map((p) => ({ x: p.x, z: p.z, r: p.r, high: p.high, seed: [...p.id].reduce((s, l) => (s * 31 + l.charCodeAt(0)) % 997, 7) })),
        flat: world.places.filter((p) => !p.r && p.id !== "climb").map((p) => ({ x: p.x, z: p.z, r: p.id === "deleted" ? 3 : 7 })),
        lake: this.lake,
        crack: world.places.find((p) => p.id === "deleted") ? { x: world.places.find((p) => p.id === "deleted").x + 2, z: world.places.find((p) => p.id === "deleted").z - 5 } : null,
      });
      this.makeGround(!first);
      this.makeTrees();
    }
    this.makePlaces();
    this.makeWays();
    if (first) this.putHiker();
    this.wake();
  }

  ground_(x, z) { return this.land ? this.land.height(x, z) : 0; }

  makeGround(change) {
    const n = this.small ? 170 : 250;
    const step = (REACH * 2) / (n - 1);
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const x = -REACH + i * step;
      const z = -REACH + j * step;
      heights[j * n + i] = x * x + z * z < (REACH + step) ** 2 ? this.land.height(x, z) : -30;
    }
    if (change && this.surface && this.surface.n === n) {
      const from = this.surface.heights.slice();
      this.surface.goal = heights;
      if (this.still) { this.setHeights(heights); return; }
      // The country moves: old mountains sink and new ones rise.
      this.morph = { from, to: heights, began: performance.now() };
      return;
    }
    const position = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { position[(j * n + i) * 3] = -REACH + i * step; position[(j * n + i) * 3 + 2] = -REACH + j * step; }
    const attributes = { position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(new Float32Array(n * n * 3), 3), shade: new THREE.BufferAttribute(new Float32Array(n * n).fill(1), 1) };
    this.surface = { n, step, heights, attributes };
    this.setHeights(heights);
    // In squares, so that what isn't looked at isn't drawn: the glass sees only a few.
    const cut = 6;
    this.squares = [];
    for (let a = 0; a < cut; a += 1) for (let b = 0; b < cut; b += 1) {
      const idx = [];
      const [i0, i1, j0, j1] = [a, a + 1, b, b + 1].map((k) => Math.floor((k * (n - 1)) / cut));
      for (let j = j0; j < j1; j += 1) for (let i = i0; i < i1; i += 1) {
        const x = -REACH + (i + 0.5) * step;
        const z = -REACH + (j + 0.5) * step;
        if (x * x + z * z > REACH * REACH) continue;
        const k = j * n + i;
        if ((i + j) % 2) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); else idx.push(k, k + n, k + n + 1, k, k + n + 1, k + 1);
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(attributes)) g.setAttribute(name, attribute);
      g.setIndex(idx);
      const [cx, cz] = [-REACH + ((i0 + i1) / 2) * step, -REACH + ((j0 + j1) / 2) * step];
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 18, cz), 52);
      const mesh = new THREE.Mesh(g, this.ground);
      this.world.add(mesh);
      this.squares.push(mesh);
    }
    if (this.lake) {
      this.water = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), waterMaterial());
      this.world.add(this.water);
    }
  }

  setHeights(h) {
    const { n, step, attributes: { position, normal } } = this.surface;
    const p = position.array;
    const m = normal.array;
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const k = j * n + i;
      p[k * 3 + 1] = h[k];
      const nx = h[k - (i ? 1 : 0)] - h[k + (i < n - 1 ? 1 : 0)];
      const nz = h[k - (j ? n : 0)] - h[k + (j < n - 1 ? n : 0)];
      const l = 1 / Math.hypot(nx, step * 2, nz);
      m[k * 3] = nx * l; m[k * 3 + 1] = step * 2 * l; m[k * 3 + 2] = nz * l;
    }
    this.surface.heights = h;
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  /** Where one mountain is in the shadow of another. */
  shadeGround() {
    if (!this.surface) return;
    const { n, step, heights: h, attributes: { shade } } = this.surface;
    const s = light.uSun.value;
    const flat = Math.hypot(s.x, s.z) || 1;
    const [dx, dz, up] = [s.x / flat, s.z / flat, (s.y / flat) * step];
    const out = shade.array;
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const k = j * n + i;
      if (h[k] < -8) { out[k] = 1; continue; }
      let lit = 1;
      for (let t = 1.5; t < 40; t *= 1.22) {
        const x = Math.round(i + dx * t);
        const z = Math.round(j + dz * t);
        if (x < 0 || z < 0 || x >= n || z >= n) break;
        const over = h[z * n + x] - (h[k] + up * t);
        if (over > 0) { lit = Math.min(lit, 1 - Math.min(1, over / (1 + t * 0.12))); if (lit <= 0) break; }
      }
      out[k] = 0.12 + lit * 0.88;
    }
    shade.needsUpdate = true;
  }

  // ── What stands on it ──

  clear(list) { list?.forEach((mesh) => { this.world.remove(mesh); mesh.geometry?.dispose(); mesh.material?.map?.dispose(); mesh.dispose?.(); }); return []; }

  makeTrees() {
    const r = rng(77);
    const most = this.small ? 620 : 1500;
    const spots = [];
    const { places, trails } = this.world_;
    const paths = trails.flatMap((t) => t.points.filter((_, i) => i % 3 === 0));
    for (let tries = 0; tries < most * 9 && spots.length < most; tries += 1) {
      const turn = r() * Math.PI * 2;
      const far = Math.sqrt(r()) * (EDGE - 2);
      const [x, z] = around(turn, far);
      // They grow in woods, not evenly.
      if (Math.sin(x * 0.11 + 2) + Math.sin(z * 0.13 + x * 0.05) + r() * 1.5 < 0.75) continue;
      const y = this.land.height(x, z);
      if (y < 0.7 || y > 15 + r() * 6) continue;
      const slope = Math.abs(this.land.height(x + 0.8, z) - y) + Math.abs(this.land.height(x, z + 0.8) - y);
      if (slope > 1.7) continue;
      if (places.some((p) => p.id !== "climb" && Math.hypot(p.x - x, p.z - z) < (p.r ? 5.5 : 8.5))) continue;
      // Nor where someone would stand to look at a place.
      if (places.some((p) => { const d = Math.hypot(p.x, p.z); return !p.r && d > 1 && Math.hypot(p.x * (1 + 11 / d) - x, p.z * (1 + 11 / d) - z) < 4.5; })) continue;
      // Nor between the fire and whoever is sitting by it.
      if (places.some((p) => { const d = Math.hypot(p.x, p.z); return (p.id === "camp" || p.id === "training") && Math.hypot(p.x * (1 - 10 / d) - x, p.z * (1 - 10 / d) - z) < 6; })) continue;
      if (this.lake && Math.hypot(this.lake.x - x, this.lake.z - z) < this.lake.r + 1.5) continue;
      if (paths.some(([a, b]) => Math.abs(a - x) < 1.7 && Math.abs(b - z) < 1.7)) continue;
      if (far < 50 && Math.abs(turnBetween(Math.round(turn / DAY_TURN) * DAY_TURN, turn)) < 0.17) continue;
      spots.push([x, y, z, 0.72 + r() * 0.85, r()]);
    }
    if (this.trees) this.clear([this.trees]);
    this.trees = new THREE.InstancedMesh(buildTree(), this.thing, spots.length);
    this.trees.frustumCulled = false;
    this.trees.userData.spots = spots;
    const at = new THREE.Object3D();
    spots.forEach(([x, y, z, s, k], i) => { at.position.set(x, y - 0.15, z); at.rotation.y = k * 6; at.scale.set(s, s * (1 + k * 0.35), s); at.updateMatrix(); this.trees.setMatrixAt(i, at.matrix); });
    this.world.add(this.trees);
    this.paintTrees();
  }

  paintTrees() {
    const c = this.colours;
    if (!c || !this.trees) return;
    const base = new THREE.Color(DAYLIGHT[c.dark ? "dark" : "light"].tree);
    const to = { winter: "#dfeaec", spring: "#82bb62", autumn: "#cc6f2c", summer: "#4d8f6c" }[c.season] || "#4d8f6c";
    const much = { winter: 0.5, spring: 0.55, autumn: 0.95, summer: 0.4 }[c.season] ?? 0.3;
    const colour = new THREE.Color();
    this.trees.userData.spots.forEach(([, , , , k], i) => this.trees.setColorAt(i, colour.copy(base).lerp(new THREE.Color(to), k * much * (c.dark ? 0.6 : 1))));
    this.trees.instanceColor.needsUpdate = true;
  }

  makePlaces() {
    this.placed = this.clear(this.placed);
    const lights = [];
    this.fire = null;
    this.marks = this.world_.places.map((place) => {
      const y = place.id === "climb" ? this.ground_(0, 0) - 1 : place.r ? this.ground_(place.x, place.z) - 0.2 : this.ground_(place.x, place.z);
      const mesh = new THREE.Mesh(buildPlace(place.way?.stored.reached ? "reached" : place.kind), this.thing);
      mesh.position.set(place.x, y, place.z);
      // Everything faces away from the mountain, the way people come round it.
      if (!place.r && place.id !== "climb") mesh.rotation.y = Math.atan2(place.x, place.z);
      const size = place.r || place.id === "climb" ? 1 : 1.12;
      mesh.scale.setScalar(size);
      this.world.add(mesh);
      this.placed.push(mesh);
      if (place.kind === "today") {
        const word = buildWord("Today");
        word.position.set(place.x + Math.sin(mesh.rotation.y) * BOARD[1], y + BOARD[0], place.z + Math.cos(mesh.rotation.y) * BOARD[1]);
        word.rotation.y = mesh.rotation.y;
        this.world.add(word);
        this.placed.push(word);
        mesh.userData.word = word;
      }
      if (place.kind === "camp") {
        this.fire = new THREE.Mesh(buildFire(), this.thing);
        this.fire.position.copy(mesh.position);
        this.fireLight = lights.length;
        this.world.add(this.fire);
        this.placed.push(this.fire);
      }
      const c = Math.cos(mesh.rotation.y);
      const s = Math.sin(mesh.rotation.y);
      (LIGHTS[place.kind] || []).forEach(([lx, ly, lz, big, colour]) => lights.push([place.x + (lx * c + lz * s) * size, y + ly * size, place.z + (-lx * s + lz * c) * size, big, colour]));
      return { id: place.id, place, mesh, word: mesh.userData.word, at: new THREE.Vector3(place.x, y + (place.r ? (place.late ? 8.6 : 3.2) : place.id === "climb" ? 7.5 : 7.8), place.z), base: new THREE.Vector3(place.x, y + 1.6, place.z) };
    });
    if (this.lake && this.water) {
      const h = -0.35;
      this.water.position.set(this.lake.x, h, this.lake.z);
      this.water.scale.set(this.lake.r * 1.75, 1, this.lake.r * 1.4);
    }
    this.lights = lights;
    this.makeWeather();
  }

  makeWays() {
    this.steps = this.clear(this.steps);
    const { trails, faces } = this.world_;
    const at = new THREE.Object3D();
    /** Footsteps along a line, one every so far. */
    const walk = (line, every, wide = 1) => {
      const out = [];
      let left = 0;
      for (let i = 1; i < line.length; i += 1) {
        const [ax, az] = line[i - 1];
        const [bx, bz] = line[i];
        const long = Math.hypot(bx - ax, bz - az);
        for (let d = left; d < long; d += every) out.push([ax + ((bx - ax) * d) / long, az + ((bz - az) * d) / long, Math.atan2(bx - ax, bz - az), (i - 1 + d / long) / (line.length - 1), wide]);
        left = ((left - long) % every + every) % every;
      }
      return out;
    };
    const lay = (spots, paint) => {
      if (!spots.length) return;
      const mesh = new THREE.InstancedMesh(buildStep(), this.thing, spots.length);
      mesh.frustumCulled = false;
      spots.forEach(([x, z, turn, , wide], i) => {
        const y = this.ground_(x, z);
        const ahead = this.ground_(x + Math.sin(turn) * 0.6, z + Math.cos(turn) * 0.6);
        at.position.set(x, y + 0.2, z);
        at.rotation.set(-Math.atan2(ahead - y, 0.6), turn, 0, "YXZ");
        at.scale.set(wide, 1, wide);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      const colour = new THREE.Color();
      mesh.userData.paint = (day) => { spots.forEach((spot, i) => mesh.setColorAt(i, colour.set(paint(spot, day)))); mesh.instanceColor.needsUpdate = true; };
      mesh.userData.paint(DAYLIGHT[this.colours?.dark ? "dark" : "light"]);
      this.world.add(mesh);
      this.steps.push(mesh);
    };
    lay(trails.flatMap((t) => walk(t.points, 1.9)), (_, day) => day.path);
    const today = faces[0];
    this.faces = faces;
    const done = today ? today.lanterns.filter((l) => l.done) : [];
    /** How far up today's face the climber is, 0 to 1. */
    this.upTo = today && done.length ? (done.length === today.lanterns.length && !today.count ? 1 : done[done.length - 1].t) : 0;
    lay(faces.flatMap((face) => walk(face.line, 1.25, face.index ? 0.8 : 1.15).map((s) => [...s, face.index])), ([, , , t, , index], day) => (t <= this.goldTo(index) ? "#ffc02e" : day.path));
    // The camps of an expedition, lit once they are reached.
    faces.forEach((face) => face.tents?.forEach(({ t, lit }) => {
      const [x, z] = along(face.line, t);
      const mesh = new THREE.Mesh(buildPlace(lit ? "tentlit" : "tentdark"), this.thing);
      const out = Math.atan2(x - face.at.x, z - face.at.z);
      mesh.position.set(x + Math.sin(out) * 0.9, this.ground_(x + Math.sin(out) * 0.9, z + Math.cos(out) * 0.9), z + Math.cos(out) * 0.9);
      mesh.rotation.y = out;
      this.world.add(mesh);
      this.steps.push(mesh);
    }));

    this.lamps = null;
    this.glows = null;
    const all = faces.flatMap((face) => face.lanterns.map((l) => ({ ...l, face: face.index })));
    this.lanterns = all.map((l) => ({ ...l, at: new THREE.Vector3(l.x, this.ground_(l.x, l.z) + 2.2, l.z) }));
    if (all.length) {
      const posts = new THREE.InstancedMesh(buildLantern(), this.thing, all.length);
      const bulbs = new THREE.InstancedMesh(buildBulb(), this.thing, all.length);
      const colour = new THREE.Color();
      this.lamps = { posts, bulbs };
      this.sizeLamps();
      this.lanterns.forEach((l, i) => {
        bulbs.setColorAt(i, colour.set(l.done ? "#ffc02e" : l.late ? "#ff5a3c" : l.face ? "#cfe6ea" : "#fff6df"));
      });
      posts.setColorAt(0, new THREE.Color("#ffffff"));
      for (let i = 1; i < all.length; i += 1) posts.setColorAt(i, new THREE.Color("#ffffff"));
      for (const mesh of [posts, bulbs]) { mesh.frustumCulled = false; this.world.add(mesh); this.steps.push(mesh); }
    }

    // Every light there is, as one thing to draw.
    const lights = [...(this.lights || []), ...this.lanterns.map((l) => [l.x, l.at.y + 0.1, l.z, l.done ? 6.5 : 3, l.done ? "#ffb347" : l.late ? "#ff4a2c" : "#bfd6dc"])];
    const g = new THREE.BufferGeometry();
    const c = new THREE.Color();
    g.setAttribute("position", new THREE.Float32BufferAttribute(lights.flatMap(([x, y, z]) => [x, y, z]), 3));
    g.setAttribute("size", new THREE.Float32BufferAttribute(lights.map((l) => l[3]), 1));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(lights.flatMap((l) => c.set(l[4]).toArray()), 3));
    const glows = new THREE.Points(g, this.glow);
    glows.frustumCulled = false;
    this.world.add(glows);
    this.steps.push(glows);
    this.glows = { first: (this.lights || []).length, position: g.attributes.position, size: g.attributes.size };
    this.sizeLamps();
    if (this.hiker) this.putHiker();
  }

  /** How far up a face is trodden, in gold. */
  goldTo(index) {
    if (this.play?.kind === "climb" && this.play.face === index) return this.play.t ?? 0;
    return index === 0 ? this.upTo || -1 : this.faces?.[index]?.upTo || -1;
  }

  repaint() {
    const day = DAYLIGHT[this.colours?.dark ? "dark" : "light"];
    this.steps?.forEach((mesh) => mesh.userData.paint?.(day));
  }

  /** The lanterns are drawn large from the air, to be seen from there, and life size to someone standing by them. */
  sizeLamps() {
    if (!this.lamps || !this.lanterns.length) return;
    const at = new THREE.Object3D();
    this.lanterns.forEach((l, i) => {
      const s = (l.face > 6 ? 0.62 : l.face ? 0.95 : 1.2) * this.lamp;
      const y = this.ground_(l.x, l.z);
      const tall = 1 + (1 - this.lamp) * 1.1;
      at.scale.set(s, s * tall, s); at.position.set(l.x, y, l.z); at.updateMatrix(); this.lamps.posts.setMatrixAt(i, at.matrix);
      at.scale.setScalar(s); at.position.y = y + 1.95 * s * (tall * 0.92); at.updateMatrix(); this.lamps.bulbs.setMatrixAt(i, at.matrix);
      l.at.y = at.position.y;
      if (this.glows) { const k = this.glows.first + i; this.glows.position.setY(k, l.at.y); this.glows.size.setX(k, (l.done ? 6.5 : 3) * this.lamp); }
    });
    if (this.glows) { this.glows.position.needsUpdate = true; this.glows.size.needsUpdate = true; }
    this.lamps.posts.instanceMatrix.needsUpdate = true;
    this.lamps.bulbs.instanceMatrix.needsUpdate = true;
  }

  /** What is late is the weather: cloud round the summit, and a small storm on any tag that has some. */
  makeWeather() {
    this.puffs = this.clear(this.puffs);
    const { places, lateBy } = this.world_;
    const r = rng(5);
    const spots = [];
    // Along the shore of the land, where the clouds come up against it.
    for (let i = 0; i < (this.small ? 34 : 64); i += 1) { const [x, z] = around(r() * 6.28, EDGE + 4 + r() * 26); spots.push([x, CLOUDS + 0.4 + r() * 1.5, z, 5 + r() * 9, 0]); }
    const storm = Math.min(16, Math.round(lateBy * 16));
    for (let i = 0; i < storm; i += 1) { 
      const [x, z] = around((i / storm) * 6.28 + r(), 15 + r() * 7);
      const y = SUMMIT * 0.74 + r() * 6;
      const big = 2.6 + r() * 1.6;
      [[0, 0, 1.25], [-1.1, -0.18, 0.8], [1.15, -0.14, 0.9], [0.45, 0.3, 0.8]].forEach(([a, up, s]) => spots.push([x + a * big, y + up * big, z + a * big * 0.35, s * big, 1]));
    }
    places.filter((p) => p.late && p.r).forEach((p) => { for (let i = 0; i < 4; i += 1) spots.push([p.x + (i - 1.5) * 2, this.ground_(p.x, p.z) + 5.5 + (i % 2) * 0.8, p.z + (r() - 0.5) * 2, 1.7 + r(), 2]); });
    const mesh = new THREE.InstancedMesh(buildPuff(), this.thing, spots.length);
    mesh.frustumCulled = false;
    const colour = new THREE.Color();
    mesh.userData.spots = spots;
    spots.forEach((s, i) => mesh.setColorAt(i, colour.set(["#ffffff", "#c6ced1", "#98a4aa"][s[4]])));
    this.world.add(mesh);
    this.puffs.push(mesh);
    this.drift(0);
  }

  drift(time) {
    const mesh = this.puffs?.[0];
    if (!mesh) return;
    const at = new THREE.Object3D();
    mesh.userData.spots.forEach(([x, y, z, s, kind], i) => {
      const a = kind === 1 ? time * 0.035 : 0;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      at.position.set(x * c - z * d + (kind ? 0 : Math.sin(time * 0.05 + i) * 2.4), y + Math.sin(time * 0.3 + i) * 0.3, x * d + z * c);
      at.scale.set(s, s * (kind ? 0.56 : 0.42), s * 0.8);
      at.rotation.y = kind ? 0 : i;
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  // ── The climber ──

  dress() {
    this.party?.forEach((it) => { this.world.remove(it); it.traverse((mesh) => mesh.geometry?.dispose()); });
    const parts = buildHiker(this.colours?.dark);
    this.hiker = new THREE.Group();
    const hang = (shape, x = 0, y = 0) => { const mesh = new THREE.Mesh(shape, this.thing); mesh.position.set(x, y, 0); this.hiker.add(mesh); return mesh; };
    hang(parts.body);
    this.limbs = { legs: [hang(parts.leg, -0.2, 1.02), hang(parts.leg, 0.2, 1.02)], arms: [hang(parts.arm, -0.52, 1.96), hang(parts.arm, 0.52, 1.96)], glass: hang(parts.glass) };
    this.dog = new THREE.Mesh(buildDog(this.colours?.dark), this.thing);
    this.party = [this.hiker, this.dog];
    this.party.forEach((it) => { it.scale.setScalar(1.35); it.visible = !this.alone; this.world.add(it); });
    this.putHiker();
  }

  /** How the climber holds themselves: legs and arms swung by `swing` (-1 to 1), or sitting. `glass`: holding it up. */
  bearing({ swing = 0, sit = false, glass = false }) {
    const { legs, arms, glass: lens } = this.limbs;
    legs.forEach((leg, i) => { leg.rotation.x = sit ? -1.45 : (i ? 1 : -1) * swing * 0.62; });
    arms.forEach((arm, i) => { arm.rotation.x = sit ? -0.7 : glass && i ? -1.15 : (i ? -1 : 1) * swing * 0.55 - (this.play?.kind === "climb" ? 0.25 : 0.08); });
    lens.visible = glass;
  }

  /** Where the two of them are: at whatever is being done, as far up today as the day is done, or wherever they were last sent. */
  putHiker(spot) {
    if (!this.hiker) { if (this.colours && this.land) this.dress(); return; }
    this.hiker.rotation.set(0, 0, 0);
    this.dog.rotation.set(0, 0, 0);
    if (this.play?.line) { this.onLine(); return; }
    if (this.play?.kind === "training") { this.onStone(); return; }
    if (this.play?.kind === "camp" && this.fire) { this.byFire(); return; }
    this.bearing({ glass: true });
    const today = this.world_.faces[0];
    const on = spot || (this.upTo ? along(today.line, Math.min(0.985, this.upTo + 0.012)) : around(-0.05, 58));
    this.me = on;
    const [x, z] = on;
    this.hiker.position.set(x, this.ground_(x, z), z);
    this.hiker.rotation.y = Math.atan2(x, z);
    this.dog.position.set(x + 1.8, this.ground_(x + 1.8, z + 0.6), z + 0.6);
    this.dog.rotation.y = Math.atan2(x, z) - 0.6;
  }

  /** On the way up something, facing on up it, with the dog a little behind. */
  onLine(swing = 0) {
    const { line, t, resting } = this.play;
    const [x, z] = along(line, t ?? 0);
    const [ax, az] = along(line, Math.min(1, (t ?? 0) + 0.015));
    const turn = t > 0.985 ? Math.atan2(x - this.play.at.x, z - this.play.at.z) : Math.atan2(ax - x, az - z);
    const big = this.play.kind === "way" ? 0.8 : 1.35;
    this.hiker.scale.setScalar(big);
    this.dog.scale.setScalar(big);
    this.hiker.position.set(x, this.ground_(x, z) - (resting ? 0.62 : 0), z);
    this.hiker.rotation.set(0, turn, 0);
    this.bearing({ swing, sit: resting });
    const [bx, bz] = along(line, Math.max(0, (t ?? 0) - (this.play.kind === "way" ? 0.025 : 0.022)));
    const [sx, sz] = [Math.cos(turn) * big * 0.75, -Math.sin(turn) * big * 0.75];
    this.dog.position.set(bx + sx, this.ground_(bx + sx, bz + sz) + Math.abs(swing) * 0.16, bz + sz);
    this.dog.rotation.set(0, turn, 0);
  }

  /** A spot about a place, in its own terms: `x` to its right, `z` out from the mountain. */
  about(place, x, z) {
    const a = Math.atan2(place.x, place.z);
    return [place.x + x * Math.cos(a) + z * Math.sin(a), place.z - x * Math.sin(a) + z * Math.cos(a)];
  }

  byFire() {
    const { place } = this.play;
    const a = Math.atan2(place.x, place.z);
    this.hiker.scale.setScalar(1.35);
    this.dog.scale.setScalar(1.35);
    const [x, z] = this.about(place, -3.2, 0.5);
    this.hiker.position.set(x, this.ground_(x, z) - 0.46, z);
    this.hiker.rotation.y = a + Math.PI * 0.42;
    this.bearing({ sit: true });
    const [dx, dz] = this.about(place, 2.1, -1.9);
    this.dog.position.set(dx, this.ground_(dx, dz) - 0.55, dz);
    this.dog.rotation.y = a - 1.1;
  }

  /** Sitting on the flat stone, looking out. */
  onStone() {
    const { place } = this.play;
    const a = Math.atan2(place.x, place.z);
    this.hiker.scale.setScalar(1.35);
    this.dog.scale.setScalar(1.35);
    const y = this.ground_(place.x, place.z);
    this.hiker.position.set(place.x, y - 0.02, place.z);
    this.hiker.rotation.y = a;
    this.bearing({ sit: true });
    const [x, z] = this.about(place, -2.5, 0.9);
    this.dog.position.set(x, this.ground_(x, z) - 0.5, z);
    this.dog.rotation.y = a + 0.5;
  }

  // ── What can be done here ──

  /** Whatever was being done is over; something else may be about to start. */
  clean() {
    this.breathe(null);
    this.mist = null;
    this.play = null;
    this.near = false;
    this.eyes = false;
    this.extras = this.clear(this.extras);
    if (this.alps) this.alps.visible = false;
    this.party?.forEach((it) => it.scale.setScalar(1.35));
  }

  /** Stop doing it, and look at the whole mountain again. */
  leave({ stay = false } = {}) {
    if (!this.play) return;
    this.clean();
    this.putHiker();
    this.repaint();
    if (!stay) this.whole({ turn: Math.round(this.want.turn / DAY_TURN) * DAY_TURN, ms: 1300 });
  }

  /**
   * One thing, being climbed. The climber goes up `line` as far as `share`
   * says, a few steps at a time, and the eye goes with them.
   * @param {{ key: string, line: [number, number][], face: number, at: { x: number, z: number }, share: () => number, resting: boolean, parts: boolean[] }} c
   *   `at`: the middle of the mountain it is on
   */
  climb(c) {
    const on = this.play?.kind === "climb" && this.play.key === c.key;
    if (!on) this.clean();
    this.play = on ? Object.assign(this.play, c) : { kind: "climb", t: upLine(c.share()), next: 0, ...c };
    // A bolt for each of its parts, clipped as they are finished; and somewhere to sit, while resting.
    const looks = JSON.stringify([c.parts, c.resting]);
    if (this.play.looks !== looks) {
      this.play.looks = looks;
      this.extras = this.clear(this.extras);
      const stand = (kind, t, side, size = 1) => {
        const [x, z] = along(c.line, t);
        const [ax, az] = along(c.line, Math.min(1, t + 0.01));
        const turn = Math.atan2(ax - x, az - z);
        const [px, pz] = [x + Math.cos(turn) * side, z - Math.sin(turn) * side];
        const mesh = new THREE.Mesh(buildPlace(kind), this.thing);
        mesh.position.set(px, this.ground_(px, pz) - 0.05, pz);
        mesh.rotation.y = kind === "rest" ? Math.atan2(px - c.at.x, pz - c.at.z) : turn;
        mesh.scale.setScalar(size);
        this.world.add(mesh);
        this.extras.push(mesh);
      };
      c.parts.forEach((done, i) => stand(done ? "clipped" : "bolt", upLine((i + 1) / (c.parts.length + 1)), 1, 1.5));
      if (c.resting) stand("rest", this.play.t, 2.6);
    }
    this.putHiker();
    this.repaint();
    if (on) { this.wake(300); return; }
    this.near = true;
    this.eyes = false;
    const [x, z] = along(c.line, this.play.t);
    this.fly(() => {
      this.stand = null;
      const far = 17 * this.wider();
      this.want.at.set(x, this.ground_(x, z) + 2.6, z);
      const side = Math.atan2(x - c.at.x, z - c.at.z);
      this.play.side = side;
      Object.assign(this.want, { turn: this.orbit.turn + turnBetween(this.orbit.turn, this.sightOf(this.want.at, side + 0.5, 0.2, far)), tilt: 0.2, far });
    }, { ms: 1900, lift: 6 });
  }

  /** Look out through the climber's own eyes, or from behind them. */
  through(on) {
    if (this.play?.kind !== "climb" || this.eyes === on) return;
    this.eyes = on;
    const [x, z] = along(this.play.line, this.play.t);
    const [ax, az] = along(this.play.line, Math.min(1, this.play.t + 0.06));
    this.fly(() => { this.stand = on ? { x, z, turn: Math.atan2(ax - x, az - z), tilt: 0.16, fov: 62 } : null; }, { ms: 900 });
  }

  /** The end of the day, by the fire. @param {{ place: any, lit: boolean }} c */
  camp(c) {
    const on = this.play?.kind === "camp";
    if (!on) this.clean();
    this.play = on ? Object.assign(this.play, c) : { kind: "camp", ...c };
    if (!on) {
      // On a phone there is less room over the panel: closer to the fire, and further back.
      this.play.tilt = this.aspect < 0.8 ? 0.02 : 0.17;
      const [x, z] = this.about(c.place, this.aspect < 0.8 ? -0.6 : 0.4, this.aspect < 0.8 ? -15 : -10.5);
      this.fly(() => { this.stand = { x, z, turn: Math.atan2(c.place.x, c.place.z), tilt: this.play.tilt, fov: 58, up: 3.1 }; }, { ms: 1700, lift: 8 });
      this.putHiker();
    }
    this.wake(3000);
  }

  /** The clearing, to breathe in: out over the edge of the land, with the mist below. @param {{ place: any }} c */
  train(c) {
    const on = this.play?.kind === "training";
    if (!on) this.clean();
    this.play = on ? Object.assign(this.play, c) : { kind: "training", full: 0, ...c };
    this.putHiker();
    if (on) { this.wake(600); return; }
    const r = rng(23);
    this.mist = new THREE.InstancedMesh(buildPuff(), this.thing, this.small ? 18 : 30);
    this.mist.frustumCulled = false;
    this.mist.userData.spots = Array.from({ length: this.mist.count }, () => { const out = 12 + r() * 24; return [...this.about(c.place, (r() - 0.5) * (36 + out * 2.2), out), 3 + r() * 4, r()]; });
    for (let i = 0; i < this.mist.count; i += 1) this.mist.setColorAt(i, new THREE.Color("#ffffff"));
    this.world.add(this.mist);
    this.extras = [this.mist];
    this.fill(0);
    const narrow = this.aspect < 0.8;
    const [x, z] = this.about(c.place, narrow ? 0.6 : 1, narrow ? -14 : -11);
    this.fly(() => { this.stand = { x, z, turn: Math.atan2(c.place.x, c.place.z), tilt: narrow ? -0.04 : 0.02, fov: 58, up: 3.4 }; }, { ms: 1700, lift: 8 });
  }

  /** The land breathes as `full` says (0 to 1, asked for each picture), or stops. @param {(() => number) | null} full */
  breathe(full) {
    this.breath = this.still ? null : full;
    if (this.ambient) { light.uAmb.value.copy(this.ambient); this.ambient = null; }
    if (this.play?.kind === "training") this.wake(300);
  }

  /** The mist risen and the light come up by so much. */
  fill(full) {
    const at = new THREE.Object3D();
    this.mist.userData.spots.forEach(([x, z, s, k], i) => {
      at.position.set(x, CLOUDS + 1 + k * 2 + full * (3.2 + k * 2.4), z);
      const big = s * (0.85 + full * 0.35);
      at.scale.set(big, big * 0.5, big * 0.8);
      at.rotation.y = k * 6;
      at.updateMatrix();
      this.mist.setMatrixAt(i, at.matrix);
    });
    this.mist.instanceMatrix.needsUpdate = true;
  }

  /** Something thrown on it: it leaps up, in a cloud of sparks. */
  feed() {
    if (!this.fire) return;
    this.leap = 1;
    this.toss(this.fire.position.clone().setY(this.fire.position.y + 1.6), ["#ffb04a", "#ff7a2e", "#ffe08a"], 60, { up: 7, wide: 3, small: 0.4 });
  }

  /** Where the flames are in the picture. */
  flames() { return this.fire && this.onScreen(this.fire.position.clone().setY(this.fire.position.y + 1.4)); }

  /**
   * Out over the clouds from the lookout: the real mountains, as high as
   * they are beside each other, and how much of them has been climbed.
   * @param {{ place: any, index: number, all: { name: string, height: number, share: number }[] }} c
   */
  range(c) {
    const on = this.play?.kind === "range";
    if (!on) this.clean();
    this.play = { ...this.play, kind: "range", ...c };
    const out = Math.atan2(c.place.x, c.place.z);
    const from = around(out, 114);
    const look = JSON.stringify([c.all.map((m) => Math.round(m.share * 60)), out]);
    if (this.alps?.userData.look !== look) {
      if (this.alps) { this.world.remove(this.alps); this.alps.children.forEach((mesh) => mesh.geometry.dispose()); }
      this.alps = new THREE.Group();
      this.alps.userData.look = look;
      this.peaks = c.all.map((m, i) => {
        const high = (m.height / 8849) * EVEREST;
        const turn = out - (i - (c.all.length - 1) / 2) * APART;
        const far = 172 + high * 0.9;
        const mesh = new THREE.Mesh(buildAlp({ high, seed: i + 3, snow: m.height > 3300 ? 2900 / m.height : 9, share: m.share }), this.thing);
        mesh.position.set(from[0] + Math.sin(turn) * far, CLOUDS - 1, from[1] + Math.cos(turn) * far);
        mesh.rotation.y = turn + Math.PI;
        this.alps.add(mesh);
        return { ...m, turn, at: mesh.position.clone().setY(CLOUDS + high + (m.share ? 9 : 2)), foot: mesh.position.clone() };
      });
      this.world.add(this.alps);
    }
    this.alps.visible = true;
    if (!on) this.lookOut(c.index, 1900);
    this.wake(600);
  }

  /** Turn to one of them. */
  lookOut(i, ms = 900) {
    const peak = this.peaks?.[i];
    if (!peak) return;
    const [x, z] = around(Math.atan2(this.play.place.x, this.play.place.z), 114);
    this.fly(() => { this.stand = { x, z, y: 13, turn: peak.turn, tilt: this.aspect < 0.8 ? -0.03 : 0.05, fov: this.aspect < 0.8 ? 62 : 52 }; }, { ms, lift: ms > 1000 ? 10 : 0 });
  }

  /** One expedition, on its own mountain. @param {{ key: string, line: any[], face: number, at: any, upTo: number }} c */
  way(c) {
    const on = this.play?.kind === "way" && this.play.key === c.key;
    if (!on) this.clean();
    this.play = on ? Object.assign(this.play, c) : { kind: "way", t: c.upTo, next: 0, ...c };
    this.putHiker();
    if (on) { this.wake(600); return; }
    this.near = true;
    this.findClimber(1700);
  }

  /** The nearest way round to `turn` from which `at` can be seen, with no other mountain in between. */
  sightOf(at, turn, tilt, far) {
    for (let i = 0; i < 17; i += 1) {
      const a = turn + Math.ceil(i / 2) * (i % 2 ? 0.2 : -0.2);
      const clear = [0.35, 0.5, 0.65, 0.8, 0.9, 1].every((k) => {
        const [x, z] = [at.x + Math.sin(a) * Math.cos(tilt) * far * k, at.z + Math.cos(a) * Math.cos(tilt) * far * k];
        return this.ground_(x, z) + 1.5 < at.y + Math.sin(tilt) * far * k;
      });
      if (clear) return a;
    }
    return turn;
  }

  /** The mountain of the expedition, from the side they are on. */
  findClimber(ms = 1000) {
    const { at, line, t } = this.play;
    const [x, z] = along(line, Math.min(0.9, t));
    this.fly(() => {
      this.stand = null;
      const far = (34 + (at.high || 12) * 1.15) * this.wider();
      this.want.at.set(at.x, this.ground_(at.x, at.z) * 0.56, at.z);
      const turn = this.sightOf(this.want.at, Math.atan2(x - at.x, z - at.z), 0.3, far);
      Object.assign(this.want, { turn: this.orbit.turn + turnBetween(this.orbit.turn, turn), tilt: 0.3, far });
    }, { ms, lift: 6 });
  }

  /** Paper in the air where the climber is. */
  cheer(big = true) {
    if (this.hiker) this.toss(this.hiker.position.clone().add(new THREE.Vector3(0, 3, 0)), PAPER, big ? 130 : 46, { up: big ? 9 : 6, wide: big ? 5 : 3, small: this.play?.kind === "way" ? 0.8 : 0.6 });
  }

  toss(at, colours, n, { up, wide, small }) {
    if (this.still) return;
    if (!this.scraps) {
      this.scraps = new THREE.InstancedMesh(buildBit(), this.thing, MOST_BITS);
      this.scraps.frustumCulled = false;
      this.world.add(this.scraps);
    }
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * 6.28;
      const k = Math.random();
      this.bits.push({ at: at.clone(), v: new THREE.Vector3(Math.sin(a) * wide * k, up * (0.45 + Math.random() * 0.75), Math.cos(a) * wide * k), spin: Math.random() * 9 - 4.5, life: 1.6 + Math.random() * 1.6, colour: new THREE.Color(colours[i % colours.length]), size: small * (0.6 + Math.random() * 0.7) });
    }
    this.bits = this.bits.slice(-MOST_BITS);
    this.wake(3500);
  }

  /** What moves by itself while something is being done. @returns {boolean} whether it should be smooth */
  carryOn(now, dt) {
    let moving = false;
    const p = this.play;
    if (p?.line && this.hiker) {
      const goal = p.kind === "way" ? p.upTo : p.done ? 1 : upLine(p.share());
      if (this.still) { if (p.t !== goal) { p.t = goal; this.onLine(); this.repaint(); } } else if (p.going) {
        const go = p.going;
        const t = Math.min(1, (now - go.began) / go.ms);
        p.t = go.from + (go.to - go.from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
        this.onLine(t < 1 ? Math.sin(t * Math.PI * 2 * go.strides) : 0);
        moving = true;
        if (t >= 1) { p.going = null; p.next = now + 2300; this.repaint(); }
      } else if (!p.resting && now > p.next && Math.abs(goal - p.t) > 0.0002) {
        const far = Math.abs(goal - p.t) * 60;
        p.going = { from: p.t, to: goal, began: now, ms: clamp(far * 420, 1500, 3400), strides: clamp(Math.round(far / 1.6), 2, 9) };
        moving = true;
      }
      if (p.kind === "climb") {
        const [x, z] = along(p.line, p.t);
        // The way goes round the mountain, and so does whoever is watching.
        const side = Math.atan2(x - p.at.x, z - p.at.z);
        if (Math.hypot(x - p.at.x, z - p.at.z) > 2) { this.want.turn += turnBetween(p.side ?? side, side); p.side = side; }
        if (this.eyes && this.stand) Object.assign(this.stand, { x, z });
        this.want.at.set(x, this.ground_(x, z) + 2.6, z);
      }
    }
    if (p?.kind === "training" && this.mist) {
      // Stopped half way, it settles; and it is never jerked about.
      const goal = this.breath ? this.breath() : 0;
      const gap = goal - p.full;
      if (Math.abs(gap) > 0.001) {
        p.full += gap * (1 - Math.exp(-dt * 6));
        this.fill(p.full);
        if (!this.breath) moving = true;
      }
      if (this.breath) { this.ambient ||= light.uAmb.value.clone(); light.uAmb.value.copy(this.ambient).multiplyScalar(1 + p.full * 0.14); }
    }
    if (this.fire) {
      const lit = p?.kind === "camp" && !p.lit ? 0 : 1;
      if (Math.abs(lit - this.heat) > 0.004) { this.heat += (lit - this.heat) * (this.still ? 1 : 1 - Math.exp(-1.6 * dt)); moving = true; }
      if (this.leap > 0.01) { this.leap *= Math.exp(-1.7 * dt); moving = true; }
      const lick = this.still ? 0 : Math.sin(now / 110) * 0.07 + Math.sin(now / 63) * 0.05;
      this.fire.scale.set(1, Math.max(0.12, this.heat * (1 + lick + this.leap * 0.9)), 1);
      if (this.glows && this.fireLight < this.glows.first) { this.glows.size.setX(this.fireLight, 12 * this.heat * (1 + lick * 0.6 + this.leap * 0.7)); this.glows.size.needsUpdate = true; }
      light.uFire.value.set(this.fire.position.x, this.fire.position.y + 1.5, this.fire.position.z, light.uDark.value * this.heat * (1.15 + lick * 1.4 + this.leap * 1.2));
      if (p?.kind === "camp" && this.heat > 0.4 && !this.still && Math.random() < dt * 3) this.bits.push({ at: this.fire.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.6, (Math.random() - 0.5) * 0.8)), v: new THREE.Vector3((Math.random() - 0.5) * 0.8, 2.6 + Math.random() * 2, (Math.random() - 0.5) * 0.8), spin: 3, life: 1.5, colour: new THREE.Color("#ffb04a"), size: 0.24, rises: true });
    }
    if (this.bits.length && !this.scraps) this.toss(new THREE.Vector3(), [], 0, { up: 0, wide: 0, small: 0 });
    if (this.scraps) {
      const at = new THREE.Object3D();
      this.bits = this.bits.filter((b) => { b.life -= dt; return b.life > 0; });
      this.bits.forEach((b, i) => {
        b.v.y -= (b.rises ? 0.6 : 7.5) * dt;
        b.v.multiplyScalar(1 - dt * 0.9);
        b.at.addScaledVector(b.v, dt);
        at.position.copy(b.at);
        at.rotation.set(b.spin * b.life, b.spin * b.life * 0.7, 0);
        at.scale.setScalar(b.size * Math.min(1, b.life * 2));
        at.updateMatrix();
        this.scraps.setMatrixAt(i, at.matrix);
        this.scraps.setColorAt(i, b.colour);
      });
      this.scraps.count = this.bits.length;
      this.scraps.instanceMatrix.needsUpdate = true;
      if (this.scraps.instanceColor) this.scraps.instanceColor.needsUpdate = true;
      if (this.bits.some((b) => !b.rises)) moving = true;
    }
    return moving;
  }

  /** A panel lies over this much of the left or the foot of the picture. */
  cover({ left = 0, bottom = 0 }) {
    Object.assign(this.room, { wantX: -left / 2, wantY: bottom / 2 });
    if (this.still) Object.assign(this.room, { x: this.room.wantX, y: this.room.wantY });
    this.wake(700);
  }

  // ── The eye ──

  pose() {
    if (this.stand) {
      const { x, z, turn, tilt, fov } = this.stand;
      return { at: new THREE.Vector3(x, this.stand.y ?? Math.max(CLOUDS + 4, this.ground_(x, z) + (this.stand.up || EYE)), z), to: new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)), fov };
    }
    const { turn, tilt, far, at } = this.orbit;
    const from = new THREE.Vector3(at.x + Math.sin(turn) * Math.cos(tilt) * far, at.y + Math.sin(tilt) * far, at.z + Math.cos(turn) * Math.cos(tilt) * far);
    from.y = Math.max(from.y, this.ground_(from.x, from.z) + (this.near ? 1.3 : 3));
    return { at: from, to: at.clone().sub(from).normalize(), fov: 38 };
  }

  /** Go from here to wherever `change` puts the eye, in one flight. @returns {Promise<void>} */
  fly(change, { ms = 1100, lift = 0, path = null } = {}) {
    this.travel?.done();
    const fromAir = !this.stand;
    const from = this.current ? { ...this.current } : this.pose();
    change();
    Object.assign(this.orbit, { turn: this.want.turn, tilt: this.want.tilt, far: this.want.far });
    this.orbit.at.copy(this.want.at);
    if (this.still) { this.wake(200); return Promise.resolve(); }
    return new Promise((resolve) => {
      this.travel = { from, began: 0, ms, lift, path, fromAir, done: () => { this.travel = null; resolve(); } };
      this.wake(ms + 400);
    });
  }

  /** Look at one place from the air. @param {{ x: number, z: number }} place */
  face(place, { far = 120, ms = 950 } = {}) {
    const turn = Math.hypot(place.x, place.z) < 2 ? this.want.turn : Math.atan2(place.x, place.z);
    return this.fly(() => {
      this.stand = null;
      this.want.turn = this.orbit.turn + turnBetween(this.orbit.turn, turn);
      this.want.tilt = 0.34;
      this.want.far = far * this.wider();
      this.want.at.set(place.x * 0.55, Math.max(6, this.ground_(place.x, place.z) * 0.8), place.z * 0.55);
    }, { ms });
  }

  /** The whole of it. */
  whole({ turn = this.want.turn, ms = 1000 } = {}) {
    return this.fly(() => { this.stand = null; Object.assign(this.want, { turn, tilt: 0.36, far: FAR * this.wider() }); this.want.at.set(0, this.middle(), 0); }, { ms, lift: 14 });
  }

  /** From higher up and with room below: for when the foot of the window is covered. */
  above() { return this.fly(() => { this.stand = null; Object.assign(this.want, { tilt: 0.72, far: FAR * 1.3 * this.wider() }); this.want.at.set(0, -58, 0); }); }

  /** What to look at to see all of it: lower on a tall window, where the foot of it is behind the cards. */
  middle() { return this.aspect < 0.8 ? 2 : 10; }

  /** On a narrow window it takes more distance to see as much. */
  wider() { return clamp(1.25 / Math.max(0.1, this.aspect || 1.6), 1, 1.75); }

  /** Down to the ground, to stand by a place and look about. `path`: spots to walk along, for someone already down there. */
  standAt({ x, z, turn, tilt = 0.06, up }, { ms = 1500, path = null } = {}) {
    return this.fly(() => { this.stand = { x, z, turn, tilt, fov: 58, up }; }, { ms, lift: path ? 0 : 16, path });
  }

  /** Into a place, just before its page opens over it. */
  dive(place) {
    const y = this.ground_(place.x, place.z);
    const from = this.current || this.pose();
    this.leaving = true;
    return this.fly(() => {
      const out = from.at.clone().sub(new THREE.Vector3(place.x, y, place.z)).setY(0).normalize();
      this.stand = { x: place.x + out.x * 9, z: place.z + out.z * 9, turn: Math.atan2(-out.x, -out.z), tilt: -0.12, fov: 44, up: 6 };
    }, { ms: 720 });
  }

  // Being turned by hand.
  turnBy(dx, dy) {
    if (this.stand) {
      this.stand.turn += dx * 0.0032 * (this.stand.fov / 58);
      this.stand.tilt = clamp(this.stand.tilt + dy * 0.0032 * (this.stand.fov / 58), -1.1, 1.2);
    } else {
      this.want.turn -= dx * 0.0052;
      this.want.tilt = clamp(this.want.tilt + dy * 0.004, this.near ? -0.12 : 0.09, 1.35);
    }
    this.wake();
  }

  nearer(by) {
    if (this.stand) this.stand.fov = clamp(this.stand.fov * by, 24, 74);
    else {
      this.want.far = this.near ? clamp(this.want.far * by, 7, 130) : clamp(this.want.far * by, 46, 250 * this.wider());
      if (!this.near && by > 1 && this.want.far > 120) this.want.at.lerp(new THREE.Vector3(0, 13, 0), 0.1);
    }
    this.wake();
  }

  // ── Where things are on the screen ──

  /** @param {THREE.Vector3} at */
  onScreen(at) {
    const p = at.clone();
    if (light.uRise.value < 1) p.y *= light.uRise.value;
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, behind: p.z > 1 || p.z < -1, far: this.camera.position.distanceTo(at) };
  }

  hidden(at) {
    const from = this.camera.position;
    return isHidden((x, z) => this.ground_(x, z), from, { x: at.x, y: at.y, z: at.z }, 22);
  }

  /** The ground under a point of the screen, or null for the sky. */
  spotAt(x, y) {
    const to = new THREE.Vector3((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const p = this.camera.position.clone();
    for (let d = 0; d < 420; d += 1.4) {
      p.addScaledVector(to, 1.4);
      if (Math.hypot(p.x, p.z) < REACH && this.ground_(p.x, p.z) > p.y) return [p.x, p.z];
      if (p.y < CLOUDS) return [p.x, p.z];
    }
    return null;
  }

  // ── The glass ──

  /**
   * Where the glass should be, and how big. `r` 0 puts it away. `at` is the
   * spot of the picture to have in its middle, when that isn't the one
   * under it: something at the edge of the window is seen whole that way.
   */
  hold({ x, y, r, at = [x, y] }) {
    Object.assign(this.lens, { wantX: x, wantY: y, wantR: r, wantDx: at[0] - x, wantDy: at[1] - y });
    if (this.still || this.lens.r < 1) Object.assign(this.lens, { x, y, dx: at[0] - x, dy: at[1] - y });
    if (this.still) this.lens.r = r;
    this.wake(900);
  }

  /**
   * Light standing round a place, seen only through the glass.
   * @param {{ x: number, z: number, r?: number } | null} place
   * @param {{ value: number, tone: string }[]} [columns]
   * @param {number | null} [ring]  a share of 1, round its foot
   */
  setBeams(place, columns = [], ring = null) {
    this.beams.children.slice().forEach((mesh) => { this.beams.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); });
    this.tops = [];
    this.wake(1200);
    if (!place) return;
    const TONES = { done: "#ffc02e", late: "#ff5a3c", ahead: "#6fd0e6", "": "#ffffff" };
    const add = (g, colour) => { const mesh = new THREE.Mesh(g, beamMaterial()); mesh.material.uniforms.uCol.value.set(colour); mesh.layers.set(1); mesh.frustumCulled = false; this.beams.add(mesh); return mesh; };
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).setY(0).normalize();
    const near = new THREE.Vector3(right.z, 0, -right.x);
    if (near.dot(this.camera.position.clone().sub(new THREE.Vector3(place.x, 0, place.z))) < 0) near.negate();
    // As big on the glass from near as from far.
    const far = this.camera.position.distanceTo(new THREE.Vector3(place.x, this.ground_(place.x, place.z), place.z));
    const unit = clamp(far * Math.tan((this.camera.fov * Math.PI) / 360) * 0.0142, 0.2, 2.6);
    const most = Math.max(1, ...columns.map((c) => c.value));
    columns.forEach((column, i) => {
      const across = (i - (columns.length - 1) / 2) * unit * 2.05;
      const [x, z] = [place.x + right.x * across + near.x * unit * 2.4, place.z + right.z * across + near.z * unit * 2.4];
      const high = unit * (0.24 + (column.value / most) * 4.6);
      const y = this.ground_(x, z);
      const mesh = add(new THREE.CylinderGeometry(unit * 0.62, unit * 0.62, 1, 20, 1, false).translate(0, 0.5, 0), TONES[column.tone]);
      mesh.position.set(x, y - 0.1, z);
      mesh.scale.y = high;
      // Over whatever stands there: it is a drawing on the glass, not a thing in the way.
      mesh.material.depthTest = false;
      mesh.renderOrder = 5;
      this.tops.push({ top: new THREE.Vector3(x, y + high, z), foot: new THREE.Vector3(x, y, z) });
    });
    if (ring != null) {
      const r = place.r ? place.r * 0.62 : 6.5;
      const band = (from, to, colour) => {
        const n = Math.max(2, Math.round((to - from) * 90));
        const pos = [];
        const idx = [];
        const start = Math.atan2(near.x, near.z) + Math.PI;
        for (let i = 0; i <= n; i += 1) {
          const a = start + (from + ((to - from) * i) / n) * Math.PI * 2;
          const [x, z] = [place.x + Math.sin(a) * r, place.z + Math.cos(a) * r];
          const y = this.ground_(x, z);
          pos.push(x, y + 0.15, z, x, y + unit * 0.95, z);
          if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        const mesh = add(g, colour);
        mesh.material.depthTest = false;
        mesh.material.vertexShader = "varying float vUp; uniform float uGrow; void main() { vUp = 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
      };
      if (ring < 1) band(ring, 1, "#ffffff");
      if (ring > 0) band(0, ring, "#ffc02e");
      this.beams.children.forEach((mesh, i) => { if (ring < 1 && i === columns.length) mesh.material.opacity = 0.4; });
    }
    this.grown = this.still ? 1 : 0;
  }

  /** Where a point of the land is, seen in the glass. */
  inGlass(at) {
    const p = this.onScreen(at);
    return { ...p, x: this.lens.x + (p.x - this.lens.x - this.lens.dx) * POWER, y: this.lens.y + (p.y - this.lens.y - this.lens.dy) * POWER };
  }

  // ── Drawing ──

  resize(width, height) {
    if (!width || !height) return;
    const first = !this.width;
    Object.assign(this, { width, height, aspect: width / height });
    // The air is as thick for someone who has to stand farther off to see it all.
    light.uHaze.value = 0.0023 / this.wider();
    this.renderer.setPixelRatio(this.sharp * this.quality);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = this.aspect;
    Object.assign(this.flat, { right: width, bottom: height });
    this.flat.updateProjectionMatrix();
    if (first) { this.want.far = FAR * this.wider(); this.want.at.y = this.middle(); this.orbit.at.y = this.want.at.y; this.orbit.far = this.want.far * (this.still ? 1 : 1.35); }
    this.wake(300);
  }

  /** Something happened: draw, and go on for a while. */
  wake(ms = AWAKE) {
    this.until = Math.max(this.until, performance.now() + (this.still ? 60 : ms));
    if (!this.running && !this.gone) { this.running = true; this.last = 0; requestAnimationFrame(this.frame); }
  }

  frame(now) {
    if (this.gone) return;
    if (!this.width || !this.land || !this.colours || document.visibilityState !== "visible") { this.running = false; return; }
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    if (this.last && !this.paced) this.watch(now - this.last);
    this.paced = false;
    this.last = now;
    const k = this.still ? 1 : 1 - Math.exp(-dt * 9);
    let moving = false;

    if (this.carryOn(now, dt)) moving = true;

    const o = this.orbit;
    const w = this.want;
    const gap = Math.abs(w.turn - o.turn) + Math.abs(w.tilt - o.tilt) + Math.abs(w.far - o.far) * 0.01 + w.at.distanceTo(o.at) * 0.02;
    if (gap > 0.0006) moving = true;
    o.turn += (w.turn - o.turn) * k; o.tilt += (w.tilt - o.tilt) * k; o.far += (w.far - o.far) * (this.rise < 1 ? k * 0.35 : k); o.at.lerp(w.at, k);

    if (this.rise < 1) { this.rise = Math.min(1, this.rise + dt / 1.25); moving = true; }
    light.uRise.value = 0.02 + 0.98 * (1 - (1 - this.rise) ** 3);

    if (this.morph) {
      const t = Math.min(1, (now - this.morph.began) / 800);
      const e = ease(Math.max(0, t));
      const { from, to } = this.morph;
      const h = new Float32Array(from.length);
      for (let i = 0; i < h.length; i += 1) h[i] = from[i] + (to[i] - from[i]) * e;
      this.setHeights(h);
      if (t >= 1) { this.morph = null; this.shadeGround(); }
      moving = true;
    }

    let pose = this.pose();
    if (this.travel) {
      const go = this.travel;
      go.began ||= now;
      const t = Math.min(1, (now - go.began) / go.ms);
      const e = ease(t);
      const at = go.from.at.clone().lerp(pose.at, e);
      const to = go.from.to.clone().lerp(pose.to, e).normalize();
      if (go.path) {
        const [x, z] = along(go.path, e);
        const blend = Math.min(1, t * 6, (1 - t) * 6);
        at.x += (x - at.x) * blend; at.z += (z - at.z) * blend;
        at.y = this.ground_(at.x, at.z) + EYE + Math.abs(Math.sin(t * go.ms * 0.0075)) * 0.16;
        const [ax, az] = along(go.path, Math.min(1, e + 0.03));
        const ahead = new THREE.Vector3(ax - x, 0.02, az - z);
        if (ahead.lengthSq() > 0.0001) to.lerp(ahead.normalize(), blend * 0.9).normalize();
      } else {
        at.y += Math.sin(Math.PI * e) * go.lift;
        at.y = Math.max(at.y, this.ground_(at.x, at.z) + 2);
      }
      pose = { at, to, fov: go.from.fov + (pose.fov - go.from.fov) * e };
      moving = true;
      if (t >= 1) go.done();
    }
    this.current = pose;
    this.camera.position.copy(pose.at);
    this.camera.fov = pose.fov;
    this.camera.lookAt(pose.at.clone().add(pose.to));
    const room = this.room;
    if (Math.abs(room.wantX - room.x) + Math.abs(room.wantY - room.y) > 0.5) { room.x += (room.wantX - room.x) * k; room.y += (room.wantY - room.y) * k; moving = true; }
    if (Math.abs(room.x) + Math.abs(room.y) > 1) this.camera.setViewOffset(this.width, this.height, room.x, room.y, this.width, this.height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const l = this.lens;
    const lk = this.still ? 1 : 1 - Math.exp(-dt * 16);
    l.x += (l.wantX - l.x) * lk; l.y += (l.wantY - l.y) * lk; l.dx += (l.wantDx - l.dx) * lk; l.dy += (l.wantDy - l.dy) * lk; l.r += (l.wantR - l.r) * (this.still ? 1 : 1 - Math.exp(-dt * 11));
    if (Math.abs(l.wantX - l.x) + Math.abs(l.wantY - l.y) + Math.abs(l.wantR - l.r) > 0.4) moving = true;
    if (this.beams.children.length && this.grown < 1) {
      this.grown = Math.min(1, this.grown + dt / 0.5);
      this.beams.children.forEach((mesh, i) => { mesh.material.uniforms.uGrow.value = ease(clamp(this.grown * 1.6 - i * 0.08, 0.02, 1)); });
      moving = true;
    }

    // The climber is you: seen from the air, and not while you are the one standing there.
    const standing = Boolean(this.stand) && !(this.travel?.fromAir && now - this.travel.began < this.travel.ms * 0.6);
    const seen = !this.play ? !this.alone && !standing : this.play.kind === "camp" ? this.heat > 0.25 : this.play.kind === "climb" ? !(this.eyes && standing) : this.play.kind === "training" ? !this.alone : this.play.kind === "way";
    this.party?.forEach((it) => { it.visible = seen; });
    // Nothing stands between the climber and whoever is watching: not the gate, not a signpost.
    const close = this.play?.kind === "climb" && this.hiker ? this.hiker.position : null;
    this.marks.forEach((mark) => { if (mark.place.r || mark.id === "climb") return; mark.mesh.visible = !close || (mark.mesh.position.distanceTo(this.camera.position) > 13 && mark.mesh.position.distanceTo(close) > (mark.id === "today" ? 22 : 7)); if (mark.word) mark.word.visible = mark.mesh.visible; });
    const lamp = (this.stand || this.play?.kind === "climb") && !this.leaving ? 0.42 : 1;
    if (Math.abs(lamp - this.lamp) > 0.002) { this.lamp += (lamp - this.lamp) * (this.still ? 1 : 1 - Math.exp(-dt * 5)); this.sizeLamps(); moving = true; }
    this.ground.uniforms.uFaceOn.value += ((this.stand || this.near ? 0 : 1) - this.ground.uniforms.uFaceOn.value) * k;
    const facing = Math.round(o.turn / DAY_TURN) * DAY_TURN;
    this.ground.uniforms.uFace.value += turnBetween(this.ground.uniforms.uFace.value, facing) * k;

    if (!this.still) {
      light.uTime.value = now / 1000;
      this.drift(now / 1000);
      if (this.hiker && !this.play) { this.hiker.rotation.z = Math.sin(now / 700) * 0.025; this.dog.rotation.x = Math.sin(now / 260) * 0.04; }
      this.glow.uniforms.uPixels.value = this.height * this.sharp * this.quality * 0.5 * (1 + Math.sin(now / 130) * 0.012);
    } else this.glow.uniforms.uPixels.value = this.height * this.sharp * this.quality * 0.5;
    this.draw();
    this.onFrame();
    this.watchers.forEach((tell) => tell(this));
    if (moving) this.until = Math.max(this.until, now + 120);
    if (now < this.until) requestAnimationFrame(this.frame);
    // While something is being done here it goes on, but gently: a clock can run for an hour.
    else if (!this.still && (this.play?.kind === "climb" || this.play?.kind === "camp" || this.breath)) { this.paced = true; this.later = setTimeout(() => requestAnimationFrame(this.frame), this.breath ? 24 : 100); } else this.running = false;
  }

  draw() {
    const { renderer, lens, glassPic } = this;
    const on = lens.r > 3;
    this.glass.visible = on;
    if (on) {
      const { uPlain, uWide, uShow } = this.glass.material.uniforms;
      const half = lens.r * uWide.value;
      const px = Math.max(64, Math.min(1400, Math.round(lens.r * 2 * uWide.value * POWER * Math.min(1.5, this.sharp) * this.quality)));
      if (Math.abs(glassPic.width - px) > 24 || px < 80) glassPic.setSize(px, px);
      uPlain.value = 1 / POWER;
      uShow.value = clamp((lens.r - 3) / 18, 0, 1);
      this.eye.copy(this.camera, false);
      this.eye.layers.enable(1);
      this.eye.setViewOffset(this.width, this.height, lens.x + lens.dx - half + (this.camera.view?.enabled ? this.room.x : 0), lens.y + lens.dy - half + (this.camera.view?.enabled ? this.room.y : 0), half * 2, half * 2);
      // setViewOffset works by the camera's own shape: the window's, not the glass's.
      this.eye.aspect = this.aspect;
      this.eye.updateProjectionMatrix();
      renderer.setRenderTarget(glassPic);
      renderer.clear();
      renderer.render(this.world, this.eye);
      renderer.setRenderTarget(null);
      this.glass.position.set(lens.x, lens.y, 0);
      this.glass.scale.set(lens.r, -lens.r, 1);
    }
    renderer.clear();
    renderer.render(this.world, this.camera);
    if (on) renderer.render(this.over, this.flat);
  }

  /** A slow machine gets a coarser picture sooner than a jerky one. */
  watch(ms) {
    if (ms > 2500) return;
    this.slow = this.slow * 0.9 + (ms > 42 ? 1 : ms < 24 ? -0.6 : 0) * 0.1;
    if ((this.slow > 0.62 || (ms > 200 && this.slow > 0.2)) && this.quality > LEAST) {
      this.quality = Math.max(LEAST, this.quality * (ms > 200 ? 0.5 : 0.75));
      this.slow = 0;
      this.renderer.setPixelRatio(this.sharp * this.quality);
      this.renderer.setSize(this.width, this.height, false);
    }
  }

  dispose() {
    this.gone = true;
    clearTimeout(this.later);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.world.traverse((thing) => { thing.geometry?.dispose(); });
    this.glassPic.dispose();
    this.renderer.dispose();
  }
}
