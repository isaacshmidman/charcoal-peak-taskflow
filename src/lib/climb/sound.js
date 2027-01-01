// @ts-check
/**
 * @file The sounds of the climb: wind, boots, a carabiner, a fire. All
 * made here out of noise and a few tones, so there is nothing to download.
 *
 * Silent until someone turns it on, on that device. A browser only lets a
 * page make sound after a press, and turning it on is one.
 */
import { useSyncExternalStore } from "react";

const KEY = "climbSound";
/** @type {Set<() => void>} */
const listeners = new Set();
let on = false;
try { on = localStorage.getItem(KEY) === "on"; } catch { /* stays off */ }

/** @type {AudioContext | null} */
let ctx = null;
/** @type {GainNode | null} */
let out = null;
/** @type {AudioBuffer | null} */
let hiss = null;

/** The sound desk, once sound is on and the page has been pressed. */
function desk() {
  if (!on) return null;
  try {
    if (!ctx) {
      const Kind = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (!Kind) return null;
      ctx = new Kind();
      out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(ctx.destination);
      hiss = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return { ctx, out: /** @type {GainNode} */ (out), hiss: /** @type {AudioBuffer} */ (hiss) };
  } catch {
    return null;
  }
}

/** A short puff of noise. @param {{ from?: number, low?: number, high?: number, length?: number, loud?: number }} puff */
function puff({ from = 0, low = 400, high = 2400, length = 0.09, loud = 0.2 }) {
  const d = desk();
  if (!d) return;
  const at = d.ctx.currentTime + from;
  const source = d.ctx.createBufferSource();
  source.buffer = d.hiss;
  const band = d.ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = (low + high) / 2;
  band.Q.value = 0.8;
  const gain = d.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0008, at + length);
  source.connect(band).connect(gain).connect(d.out);
  source.start(at, Math.random() * 3, length + 0.05);
}

/** A tone that rings and fades. @param {number} pitch @param {{ from?: number, length?: number, loud?: number, type?: OscillatorType }} [how] */
function ring(pitch, { from = 0, length = 0.6, loud = 0.12, type = "sine" } = {}) {
  const d = desk();
  if (!d) return;
  const at = d.ctx.currentTime + from;
  const tone = d.ctx.createOscillator();
  tone.type = type;
  tone.frequency.value = pitch;
  const gain = d.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0006, at + length);
  tone.connect(gain).connect(d.out);
  tone.start(at);
  tone.stop(at + length + 0.05);
}

/** A boot on gravel, or on snow. @param {boolean} [snow] */
export const step = (snow = false) => puff(snow ? { low: 900, high: 3800, length: 0.13, loud: 0.07 } : { low: 250, high: 1500, length: 0.07, loud: 0.09 });

/** A carabiner closing. */
export function clip() {
  puff({ low: 3000, high: 8000, length: 0.03, loud: 0.12 });
  ring(2630, { length: 0.22, loud: 0.06, type: "triangle" });
  ring(3940, { length: 0.3, loud: 0.035, from: 0.03 });
  ring(2110, { length: 0.18, loud: 0.04, from: 0.07, type: "triangle" });
}

/** A ledge reached. */
export function ledge() {
  ring(392, { length: 0.9, loud: 0.07 });
  ring(587.3, { length: 1.1, loud: 0.06, from: 0.09 });
}

/** The top of the mountain. */
export function top() {
  [261.6, 392, 523.3, 659.3, 784, 1046.5].forEach((pitch, i) => {
    ring(pitch, { from: i * 0.13, length: 2.8, loud: 0.075 });
    ring(pitch * 2.004, { from: i * 0.13, length: 1.6, loud: 0.02 });
  });
}

/** Enough rope for now: a bell, far off. */
export function bell() {
  [0, 0.9].forEach((from) => { ring(523.3, { from, length: 2.4, loud: 0.12 }); ring(1318, { from, length: 1.2, loud: 0.03 }); });
}

/**
 * A breath, as long as it is: air that brightens going in and darkens going out.
 * @param {boolean} inward @param {number} seconds
 * @returns {() => void} what to call to end it early
 */
export function breath(inward, seconds) {
  const d = desk();
  if (!d) return () => {};
  const at = d.ctx.currentTime;
  const source = d.ctx.createBufferSource();
  source.buffer = d.hiss;
  source.loop = true;
  const low = d.ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(inward ? 260 : 820, at);
  low.frequency.linearRampToValueAtTime(inward ? 900 : 220, at + seconds);
  const gain = d.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.1, at + seconds * 0.45);
  gain.gain.linearRampToValueAtTime(0, at + seconds);
  source.connect(low).connect(gain).connect(d.out);
  source.start(at);
  source.stop(at + seconds + 0.05);
  return () => {
    const now = d.ctx.currentTime;
    if (now >= at + seconds) return;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.06);
    source.stop(now + 0.4);
  };
}

/** The dog, pleased. */
export function yip() {
  const d = desk();
  if (!d) return;
  [0, 0.17].forEach((from) => {
    const at = d.ctx.currentTime + from;
    const tone = d.ctx.createOscillator();
    tone.type = "sawtooth";
    tone.frequency.setValueAtTime(520, at);
    tone.frequency.exponentialRampToValueAtTime(980, at + 0.04);
    tone.frequency.exponentialRampToValueAtTime(430, at + 0.1);
    const low = d.ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1500;
    const gain = d.ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.1, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + 0.12);
    tone.connect(low).connect(gain).connect(d.out);
    tone.start(at);
    tone.stop(at + 0.14);
  });
}

/** A sheet of paper opened, or folded away: a crease at a time. */
export function paper() {
  const d = desk();
  if (!d) return;
  [0, 0.09, 0.17, 0.28, 0.36, 0.5].forEach((from) => setTimeout(() => puff({ low: 1500 + Math.random() * 1200, high: 7000, length: 0.05 + Math.random() * 0.05, loud: 0.05 + Math.random() * 0.05 }), from * 1000));
}

/** One crack from the fire. */
export const crackle = () => puff({ low: 900 + Math.random() * 2600, high: 5200, length: 0.02 + Math.random() * 0.03, loud: 0.03 + Math.random() * 0.12 });

/**
 * The wind, until the function it gives back is called.
 * @param {() => number} strength  asked often: 0 for still air, 1 for a storm
 */
export function wind(strength) {
  /** @type {null | (() => void)} */
  let stop = null;
  const begin = () => {
    const d = desk();
    if (!d || stop) return;
    const source = d.ctx.createBufferSource();
    source.buffer = d.hiss;
    source.loop = true;
    const low = d.ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 380;
    const gain = d.ctx.createGain();
    gain.gain.value = 0;
    source.connect(low).connect(gain).connect(d.out);
    source.start();
    let t = Math.random() * 100;
    const timer = setInterval(() => {
      t += 0.25;
      const gust = 0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
      const how = strength();
      gain.gain.setTargetAtTime((0.035 + how * 0.16) * gust, d.ctx.currentTime, 0.5);
      low.frequency.setTargetAtTime(280 + (how * 500 + 160) * gust, d.ctx.currentTime, 0.6);
    }, 250);
    stop = () => {
      clearInterval(timer);
      gain.gain.setTargetAtTime(0, d.ctx.currentTime, 0.2);
      setTimeout(() => { try { source.stop(); } catch { /* already */ } }, 900);
    };
  };
  const follow = () => {
    if (on) begin();
    else { stop?.(); stop = null; }
  };
  follow();
  listeners.add(follow);
  return () => { listeners.delete(follow); stop?.(); stop = null; };
}

/** Turn sound on or off, and remember it here. @param {boolean} next */
export function setSound(next) {
  on = next;
  try { localStorage.setItem(KEY, next ? "on" : "off"); } catch { /* this visit only */ }
  if (next) clip();
  listeners.forEach((listener) => listener());
}

/** Whether sound is on. */
export function useSound() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => on, () => false);
}
