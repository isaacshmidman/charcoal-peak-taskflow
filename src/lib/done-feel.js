// @ts-check
/**
 * @file What a finished task feels like: a very short buzz on phones that
 * can, and one soft wooden tick when the sound is turned on in Settings →
 * Appearance. Called once by the thing that ticks (hooks/useTaskActions.jsx).
 */
import { readPref } from "@/lib/device-prefs";

/** @type {AudioContext | null} */
let audio = null;

/** One wooden "tock", made here so there's nothing to download. */
export function playDone() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const at = audio.currentTime;
    const tone = audio.createOscillator();
    const loud = audio.createGain();
    tone.type = "sine";
    tone.frequency.setValueAtTime(880, at);
    tone.frequency.exponentialRampToValueAtTime(420, at + 0.05);
    loud.gain.setValueAtTime(0.0001, at);
    loud.gain.exponentialRampToValueAtTime(0.12, at + 0.004);
    loud.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    tone.connect(loud).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.12);
  } catch { /* no sound on this device */ }
}

export function feelDone() {
  const still = readPref("motion") === "less" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!still && window.matchMedia?.("(pointer: coarse)").matches) navigator.vibrate?.(8);
  if (readPref("doneSound") === "on") playDone();
}
