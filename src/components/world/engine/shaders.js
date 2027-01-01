// @ts-nocheck
/**
 * @file How the land is lit and coloured. One light for everything on it:
 * the sun or the moon from where it is, the sky from above, and haze with
 * distance, all in the colours lib/sky.js has for this minute. Colours go
 * straight to the screen as they are written, like the rest of the app's.
 */
import * as THREE from "three";

/** Shared by every material, so one change of light changes them all. */
export const light = {
  uSun: { value: new THREE.Vector3(0.4, 0.8, 0.5) },
  uSunCol: { value: new THREE.Color("#fff0cc") },
  uAmb: { value: new THREE.Color("#b8c8cc") },
  uHazeCol: { value: new THREE.Color("#e8ecd8") },
  uCloudCol: { value: new THREE.Color("#ffffff") },
  /** The lake. Here and not its own, so that it has them however late it is made. */
  uLakeTop: { value: new THREE.Color("#9fb9be") },
  uLakeDeep: { value: new THREE.Color("#3f6b74") },
  uHaze: { value: 0.0026 },
  uDark: { value: 0 },
  uRise: { value: 1 },
  uTime: { value: 0 },
  /** Where camp's fire is, and how much light it gives. */
  uFire: { value: new THREE.Vector4(0, 0, 0, 0) },
};

const LIT = /* glsl */ `
  uniform vec3 uSun, uSunCol, uAmb, uHazeCol, uCloudCol;
  uniform float uHaze, uDark, uTime;
  uniform vec4 uFire;
  varying vec3 vAt;
  vec3 lit(vec3 base, vec3 n, float shade) {
    float d = max(dot(n, uSun), 0.0) * shade;
    vec3 c = base * (uAmb * (0.7 + 0.3 * n.y) + uSunCol * d);
    vec3 to = uFire.xyz - vAt;
    float gone = dot(to, to);
    c += (base * 0.85 + 0.05) * vec3(1.0, 0.56, 0.24) * uFire.w * (0.25 + 0.75 * max(dot(n, to / sqrt(gone + 0.01)), 0.0)) / (1.0 + gone * 0.035);
    return c;
  }
  vec3 haze(vec3 c) {
    // The foot of everything is in the clouds, and what is far is in the air.
    float low = 1.0 - smoothstep(-7.0, -1.5, vAt.y);
    c = mix(c, uCloudCol, low);
    float far = distance(vAt, cameraPosition);
    return mix(c, uHazeCol, 1.0 - exp(-pow(far * uHaze, 1.7)));
  }
`;
const RISE = /* glsl */ `uniform float uRise; varying vec3 vAt;`;

/** The ground: coloured by its height and its steepness, with the map's own contour lines on it. */
export function groundMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...light,
      uLow: { value: new THREE.Color() }, uWood: { value: new THREE.Color() }, uRock: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uSnowCol: { value: new THREE.Color("#ffffff") },
      uPaper: { value: new THREE.Color("#f6eed9") }, uLine: { value: new THREE.Color("#5c4b32") },
      uSnow: { value: 34 }, uFrost: { value: 0 }, uFace: { value: 0 }, uFaceOn: { value: 0 }, uLines: { value: 0.3 },
    },
    vertexShader: /* glsl */ `
      ${RISE}
      attribute float shade;
      varying float vShade, vH; varying vec3 vN;
      void main() {
        vH = position.y; vShade = shade;
        vN = normalize(vec3(normal.x * uRise, normal.y, normal.z * uRise));
        vAt = vec3(position.x, position.y * uRise, position.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${LIT}
      uniform float uRise, uSnow, uFrost, uFace, uFaceOn, uLines;
      uniform vec3 uLow, uWood, uRock, uHigh, uSnowCol, uPaper, uLine;
      varying float vShade, vH; varying vec3 vN;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float soft(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 n = normalize(vN);
        float grain = soft(vAt.xz * 1.7) * 0.6 + soft(vAt.xz * 5.3) * 0.4 - 0.5;
        float h = vH + grain * 2.4;
        float steep = 1.0 - n.y;
        vec3 c = mix(uLow, uWood, smoothstep(2.0, 9.0, h + soft(vAt.xz * 0.12) * 6.0 - 3.0));
        c = mix(c, uRock, smoothstep(9.0, 20.0, h));
        c = mix(c, uHigh, smoothstep(22.0, 36.0, h));
        c = mix(c, uRock * 0.86, smoothstep(0.36, 0.62, steep + grain * 0.12) * smoothstep(3.0, 8.0, vH));
        float snow = smoothstep(uSnow - 3.0, uSnow + 5.0, h + (n.y - 0.6) * 14.0);
        // In winter it lies in the low country too, where it is flat.
        snow = max(snow, uFrost * smoothstep(0.80, 0.97, n.y + grain * 0.24));
        c = mix(c, uSnowCol, snow);
        c *= 1.0 + grain * 0.1;
        // The day being looked at stands out a little from the rest of the week.
        float r = length(vAt.xz);
        float turn = atan(vAt.x, vAt.z) - uFace;
        turn = abs(mod(turn + 3.14159265, 6.2831853) - 3.14159265);
        float face = uFaceOn * (1.0 - smoothstep(0.36, 0.5, turn)) * (1.0 - smoothstep(43.0, 51.0, r));
        c = mix(c, c * 1.12 + vec3(0.05, 0.035, 0.0), face);

        vec3 out3 = lit(c, n, vShade);
        // Contour lines, a heavier one every fifth.
        float every = vH / 2.4;
        float w = fwidth(every);
        float line = 1.0 - smoothstep(0.0, 1.5, abs(fract(every - 0.5) - 0.5) / max(w, 1e-4));
        float fifth = step(abs(mod(floor(every + 0.5), 5.0)), 0.5);
        line *= (0.45 + 0.55 * fifth) * (1.0 - smoothstep(0.22, 0.62, w)) * step(-1.0, vH);
        float flatness = 1.0 - uRise;
        out3 = mix(out3, uPaper * mix(0.96, 1.0, vShade), flatness * 0.9);
        out3 = mix(out3, uLine, line * mix(uLines, 0.6, flatness));
        gl_FragColor = vec4(haze(out3), 1.0);
      }`,
  });
}

/** Things that stand on it: each corner has its own colour, and how much it shines by itself after dark. */
export function thingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...light, uGlow: { value: 0 } },
    vertexShader: /* glsl */ `
      ${RISE}
      attribute vec3 tint; attribute float glow;
      varying vec3 vN, vTint; varying float vGlow;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vTint = tint;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint *= instanceColor;
        #endif
        p = modelMatrix * p; p.y *= uRise;
        vN = normalize(mat3(modelMatrix) * n); vGlow = glow; vAt = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      ${LIT}
      uniform float uGlow;
      varying vec3 vN, vTint; varying float vGlow;
      void main() {
        vec3 c = lit(vTint, normalize(vN), 1.0);
        c = mix(c, vTint * 1.15, clamp(vGlow * uGlow, 0.0, 1.0));
        gl_FragColor = vec4(haze(c), 1.0);
      }`,
  });
}

/** The clouds the land stands in, and the lake. */
export function cloudMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...light },
    vertexShader: /* glsl */ `${RISE} void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `
      ${LIT}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = vAt.xz * 0.028 + uTime * 0.012;
        float a = soft(q) * 0.55 + soft(q * 2.3 + 7.0) * 0.3 + soft(q * 5.1) * 0.15;
        vec3 c = mix(uCloudCol * (0.80 + 0.06 * uDark), uCloudCol, smoothstep(0.25, 0.7, a));
        float far = distance(vAt, cameraPosition);
        gl_FragColor = vec4(mix(c, uHazeCol, 1.0 - exp(-pow(far * 0.0026, 1.6))), 1.0);
      }`,
  });
}

export function waterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...light },
    vertexShader: /* glsl */ `${RISE} void main() { vec4 p = modelMatrix * vec4(position, 1.0); p.y *= uRise; vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `
      ${LIT}
      uniform vec3 uLakeTop, uLakeDeep;
      void main() {
        vec3 to = normalize(cameraPosition - vAt);
        vec3 n = normalize(vec3(sin(vAt.x * 2.1 + uTime * 1.3) * 0.03 + sin(vAt.z * 3.7 - uTime) * 0.02, 1.0, sin(vAt.z * 2.6 + uTime * 0.9) * 0.03));
        float skim = pow(1.0 - max(dot(to, n), 0.0), 2.0);
        vec3 c = mix(uLakeDeep, uLakeTop, 0.25 + 0.75 * skim);
        c += uSunCol * pow(max(dot(reflect(-to, n), uSun), 0.0), 90.0) * 0.9;
        gl_FragColor = vec4(haze(c), 1.0);
      }`,
  });
}

/** The sky all round, with the sun or the moon where it is, and stars. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...light, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uGlowCol: { value: new THREE.Color() }, uStars: { value: 0 }, uUp: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uLow, uBody, uGlowCol, uSun; uniform float uStars, uUp, uDark;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(41.3, 289.1, 97.7))) * 43758.5); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(uLow, uMid, smoothstep(-0.02, 0.2, d.y));
        c = mix(c, uTop, smoothstep(0.14, 0.62, d.y));
        float near = dot(d, uSun);
        c = mix(c, uGlowCol, pow(max(near, 0.0), 26.0) * mix(0.55, 0.2, uDark));
        float edge = mix(0.99925, 0.9988, uUp);
        c = mix(c, uBody, smoothstep(edge, edge + 0.0002, near));
        vec3 cell = floor(d * 130.0);
        float star = hash(cell);
        vec3 mid = (cell + 0.5) / 130.0;
        float dotted = 1.0 - smoothstep(0.0004, 0.0022, distance(d, normalize(mid)));
        c += uStars * step(0.9965, star) * dotted * smoothstep(0.03, 0.3, d.y) * (0.4 + 0.6 * hash(cell + 3.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** Light standing on the ground, seen only through the glass. */
export function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color("#ffc02e") }, uGrow: { value: 1 } },
    vertexShader: /* glsl */ `varying float vUp; uniform float uGrow; void main() { vUp = position.y; vec3 p = position; p.y *= uGrow; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; varying float vUp; void main() { gl_FragColor = vec4(mix(uCol, vec3(1.0), smoothstep(0.93, 1.0, vUp) * 0.6), mix(0.45, 0.94, vUp)); }`,
  });
}

/** Soft round lights, for lanterns, windows and the fire. */
export function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...light, uPixels: { value: 900 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      ${RISE} attribute vec3 tint; attribute float size; varying vec3 vTint; uniform float uPixels;
      void main() { vTint = tint; vec4 p = vec4(position.x, position.y * uRise, position.z, 1.0); vec4 v = viewMatrix * p; gl_Position = projectionMatrix * v; gl_PointSize = min(size * uPixels * projectionMatrix[1][1] / -v.z, 220.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vTint; uniform float uGlow; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.4) * uGlow; gl_FragColor = vec4(vTint * a, a); }`,
  });
}

/**
 * The magnifying glass. What is under its middle is enlarged and stays
 * sharp (it is drawn again, not blown up); towards the rim the glass bends
 * until, at the very edge, it meets the picture round it.
 */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uPic: { value: null }, uPlain: { value: 0.45 }, uWide: { value: 0.74 }, uTint: { value: new THREE.Color("#ffffff") }, uShow: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPic; uniform float uPlain, uWide, uShow; uniform vec3 uTint; varying vec2 vP;
      vec3 through(vec2 dir, float r, float more) {
        float s = r * uPlain + (uWide - uPlain) * pow(r, 7.0) * more;
        return texture2D(uPic, 0.5 + dir * min(s, uWide) / uWide * 0.5).rgb;
      }
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        vec2 dir = r > 0.0 ? vP / r : vec2(0.0);
        // The rim splits the light a little, as thick glass does.
        vec3 c = vec3(through(dir, r, 1.0).r, through(dir, r, 0.965).g, through(dir, r, 0.93).b);
        float rim = smoothstep(0.86, 1.0, r);
        float top = max(dot(dir, normalize(vec2(-0.55, 0.83))), 0.0);
        float under = max(dot(dir, normalize(vec2(0.55, -0.83))), 0.0);
        c += uTint * rim * (0.10 + 0.55 * pow(top, 5.0) + 0.26 * pow(under, 7.0));
        c *= 1.0 - 0.16 * smoothstep(0.7, 0.97, r) * (1.0 - rim);
        float gleam = smoothstep(0.08, 0.0, abs(length(vP - vec2(0.10, -0.16)) - 0.98)) * smoothstep(0.5, 1.0, top) * 0.18;
        c += gleam;
        gl_FragColor = vec4(c, (1.0 - smoothstep(0.985, 1.0, r)) * uShow);
      }`,
  });
}
