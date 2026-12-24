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
import { buildBulb, buildDog, buildHiker, buildLantern, buildPlace, buildPuff, buildStep, buildTree, buildWord, LIGHTS } from "./props";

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
    if (this.steps) this.steps.forEach((mesh) => mesh.userData.paint?.(day));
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
    this.marks = this.world_.places.map((place) => {
      const y = place.id === "climb" ? this.ground_(0, 0) - 0.4 : place.r ? this.ground_(place.x, place.z) - 0.2 : this.ground_(place.x, place.z);
      const mesh = new THREE.Mesh(buildPlace(place.kind), this.thing);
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
      }
      const c = Math.cos(mesh.rotation.y);
      const s = Math.sin(mesh.rotation.y);
      (LIGHTS[place.kind] || []).forEach(([lx, ly, lz, big, colour]) => lights.push([place.x + (lx * c + lz * s) * size, y + ly * size, place.z + (-lx * s + lz * c) * size, big, colour]));
      return { id: place.id, place, mesh, at: new THREE.Vector3(place.x, y + (place.r ? (place.late ? 8.6 : 3.2) : place.id === "climb" ? 7.5 : 7.8), place.z), base: new THREE.Vector3(place.x, y + 1.6, place.z) };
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
    const done = today ? today.lanterns.filter((l) => l.done) : [];
    /** How far up today's face the climber is, 0 to 1. */
    this.upTo = today && done.length ? (done.length === today.lanterns.length && !today.count ? 1 : done[done.length - 1].t) : 0;
    lay(faces.flatMap((face) => walk(face.line, 1.25, face.index ? 0.8 : 1.15).map((s) => [...s, face.index])), ([, , , t, , index], day) => (index === 0 && t <= this.upTo ? "#ffc02e" : day.path));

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

  /** The lanterns are drawn large from the air, to be seen from there, and life size to someone standing by them. */
  sizeLamps() {
    if (!this.lamps || !this.lanterns.length) return;
    const at = new THREE.Object3D();
    this.lanterns.forEach((l, i) => {
      const s = (l.face ? 0.95 : 1.2) * this.lamp;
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
    this.party?.forEach((mesh) => { this.world.remove(mesh); mesh.geometry.dispose(); });
    this.hiker = new THREE.Mesh(buildHiker(this.colours?.dark), this.thing);
    this.dog = new THREE.Mesh(buildDog(this.colours?.dark), this.thing);
    this.party = [this.hiker, this.dog];
    this.party.forEach((mesh) => { mesh.scale.setScalar(1.35); mesh.visible = !this.alone; this.world.add(mesh); });
    this.putHiker();
  }

  /** Where the two of them are: as far up today as the day is done, or wherever they were last sent. */
  putHiker(spot) {
    if (!this.hiker) { if (this.colours && this.land) this.dress(); return; }
    const today = this.world_.faces[0];
    const on = spot || (this.upTo ? along(today.line, Math.min(0.985, this.upTo + 0.012)) : around(-0.05, 58));
    this.me = on;
    const [x, z] = on;
    this.hiker.position.set(x, this.ground_(x, z), z);
    this.hiker.rotation.y = Math.atan2(x, z);
    this.dog.position.set(x + 1.8, this.ground_(x + 1.8, z + 0.6), z + 0.6);
    this.dog.rotation.y = Math.atan2(x, z) - 0.6;
  }

  // ── The eye ──

  pose() {
    if (this.stand) {
      const { x, z, turn, tilt, fov } = this.stand;
      return { at: new THREE.Vector3(x, Math.max(CLOUDS + 4, this.ground_(x, z) + (this.stand.up || EYE)), z), to: new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)), fov };
    }
    const { turn, tilt, far, at } = this.orbit;
    const from = new THREE.Vector3(at.x + Math.sin(turn) * Math.cos(tilt) * far, at.y + Math.sin(tilt) * far, at.z + Math.cos(turn) * Math.cos(tilt) * far);
    from.y = Math.max(from.y, this.ground_(from.x, from.z) + 3);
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
      this.want.tilt = clamp(this.want.tilt + dy * 0.004, 0.09, 1.35);
    }
    this.wake();
  }

  nearer(by) {
    if (this.stand) this.stand.fov = clamp(this.stand.fov * by, 24, 74);
    else {
      this.want.far = clamp(this.want.far * by, 46, 250 * this.wider());
      if (by > 1 && this.want.far > 120) this.want.at.lerp(new THREE.Vector3(0, 13, 0), 0.1);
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
    if (this.last) this.watch(now - this.last);
    this.last = now;
    const k = this.still ? 1 : 1 - Math.exp(-dt * 9);
    let moving = false;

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
    this.party?.forEach((mesh) => { mesh.visible = !this.alone && !standing; });
    const lamp = this.stand && !this.leaving ? 0.42 : 1;
    if (Math.abs(lamp - this.lamp) > 0.002) { this.lamp += (lamp - this.lamp) * (this.still ? 1 : 1 - Math.exp(-dt * 5)); this.sizeLamps(); moving = true; }
    this.ground.uniforms.uFaceOn.value += ((this.stand ? 0 : 1) - this.ground.uniforms.uFaceOn.value) * k;
    const facing = Math.round(o.turn / DAY_TURN) * DAY_TURN;
    this.ground.uniforms.uFace.value += turnBetween(this.ground.uniforms.uFace.value, facing) * k;

    if (!this.still) {
      light.uTime.value = now / 1000;
      this.drift(now / 1000);
      if (this.hiker) { this.hiker.rotation.z = Math.sin(now / 700) * 0.025; this.dog.rotation.x = Math.sin(now / 260) * 0.04; }
      this.glow.uniforms.uPixels.value = this.height * this.sharp * this.quality * 0.5 * (1 + Math.sin(now / 130) * 0.012);
    } else this.glow.uniforms.uPixels.value = this.height * this.sharp * this.quality * 0.5;
    this.draw();
    this.onFrame();
    if (moving) this.until = Math.max(this.until, now + 120);
    if (now < this.until) requestAnimationFrame(this.frame);
    else this.running = false;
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
      this.eye.setViewOffset(this.width, this.height, lens.x + lens.dx - half, lens.y + lens.dy - half, half * 2, half * 2);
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
    document.removeEventListener("visibilitychange", this.onVisible);
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.world.traverse((thing) => { thing.geometry?.dispose(); });
    this.glassPic.dispose();
    this.renderer.dispose();
  }
}
