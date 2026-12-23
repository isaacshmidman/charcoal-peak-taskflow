// @ts-check
/**
 * @file What the climber and the dog look like, and the dog's name
 * (Settings → Appearance). Kept on this device like the rest of
 * Appearance. The pictures on a canvas ask for it as they draw (`look`);
 * components are told when it changes (`useLook`).
 */
import { useSyncExternalStore } from "react";

/** @typedef {{ id: string, name: string, light: string, dark: string, shade: string, darkShade: string }} Cloth  its colour and the shaded side of it, in the light theme and the dark one */
/** @typedef {{ jacket: string, hat: string, pack: string, skin: string, dog: string, name: string }} Choice */

/** @type {Cloth[]} */
export const JACKETS = [
  { id: "ember", name: "Ember", light: "#e2521f", shade: "#b93d12", dark: "#d9572f", darkShade: "#a93f20" },
  { id: "lake", name: "Lake", light: "#2f7fc4", shade: "#1f5f9a", dark: "#3f8cc9", darkShade: "#2a6695" },
  { id: "moss", name: "Moss", light: "#5f8f3a", shade: "#456c28", dark: "#6d9a48", darkShade: "#4d7230" },
  { id: "plum", name: "Plum", light: "#8a4a9c", shade: "#6a3579", dark: "#9a5cab", darkShade: "#74407f" },
  { id: "rose", name: "Rose", light: "#d9507a", shade: "#b0375d", dark: "#d86486", darkShade: "#a8456a" },
  { id: "coal", name: "Coal", light: "#3f4a55", shade: "#2a333c", dark: "#66747f", darkShade: "#4a565f" },
];
/** @type {Cloth[]} */
export const PACKS = [
  { id: "sun", name: "Sun", light: "#ffc02e", shade: "#d99512", dark: "#e8b13e", darkShade: "#b98222" },
  { id: "pine", name: "Pine", light: "#2f8f83", shade: "#1f6b62", dark: "#3f9a8e", darkShade: "#2a7067" },
  { id: "sky", name: "Sky", light: "#7cc4e8", shade: "#4d9cc6", dark: "#74b4d4", darkShade: "#4f8cab" },
  { id: "brick", name: "Brick", light: "#c0432f", shade: "#93301f", dark: "#c1553f", darkShade: "#923c2a" },
  { id: "sand", name: "Sand", light: "#d9c39a", shade: "#b39c70", dark: "#c9b48c", darkShade: "#a08d67" },
];
/** @type {Cloth[]} */
export const HATS = [
  { id: "snow", name: "Snow", light: "#ffffff", shade: "#ffffff", dark: "#eef3ea", darkShade: "#eef3ea" },
  { id: "berry", name: "Berry", light: "#c7354f", shade: "#c7354f", dark: "#cf4a62", darkShade: "#cf4a62" },
  { id: "sea", name: "Sea", light: "#2b6fa8", shade: "#2b6fa8", dark: "#3d80b8", darkShade: "#3d80b8" },
  { id: "fern", name: "Fern", light: "#4f8f5b", shade: "#4f8f5b", dark: "#5f9f6b", darkShade: "#5f9f6b" },
  { id: "honey", name: "Honey", light: "#f0b429", shade: "#f0b429", dark: "#e2ab36", darkShade: "#e2ab36" },
];
export const SKINS = [
  { id: "1", name: "First", light: "#f3d0b0" },
  { id: "2", name: "Second", light: "#e3a878" },
  { id: "3", name: "Third", light: "#c68550" },
  { id: "4", name: "Fourth", light: "#975c33" },
  { id: "5", name: "Fifth", light: "#653b22" },
];
/** The dog's coat, and its ears and far legs. */
export const COATS = [
  { id: "honey", name: "Honey", light: "#e8a35a", dark: "#d99a55", ears: "#6b3d1d" },
  { id: "cocoa", name: "Cocoa", light: "#7d4e2d", dark: "#8a5a37", ears: "#4a2b16" },
  { id: "cloud", name: "Cloud", light: "#f6f1e6", dark: "#e9e5da", ears: "#c9b999" },
  { id: "ash", name: "Ash", light: "#9aa6ad", dark: "#98a5ab", ears: "#5a666d" },
  { id: "night", name: "Night", light: "#39404a", dark: "#59636f", ears: "#1f242b" },
];

const KEY = "climbLook";
/** The two of them as they come. @type {Choice} */
export const USUAL = { jacket: "ember", hat: "snow", pack: "sun", skin: "2", dog: "honey", name: "" };
/** How long a dog's name can be. */
export const NAME_LENGTH = 16;

const PARTS = /** @type {const} */ ({ jacket: JACKETS, hat: HATS, pack: PACKS, skin: SKINS, dog: COATS });

/** Only what there is to choose from; anything else is as it comes. @param {any} raw @returns {Choice} */
export function tidy(raw) {
  const choice = { ...USUAL };
  for (const part of /** @type {Array<keyof typeof PARTS>} */ (Object.keys(PARTS))) {
    if (PARTS[part].some((/** @type {{ id: string }} */ one) => one.id === raw?.[part])) choice[part] = raw[part];
  }
  if (typeof raw?.name === "string") choice.name = raw.name.replace(/\s+/g, " ").trim().slice(0, NAME_LENGTH);
  return choice;
}

const load = () => { try { return tidy(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { return { ...USUAL }; } };

/** @type {Choice | null} */
let current = null;
/** @type {Set<() => void>} */
const listeners = new Set();

/** @returns {Choice} */
export const look = () => (current ??= load());

/** @param {Partial<Choice>} changes */
export function setLook(changes) {
  current = tidy({ ...look(), ...changes });
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage refused: it lasts for this visit */ }
  listeners.forEach((listener) => listener());
}

const onStorage = (/** @type {StorageEvent} */ event) => {
  if (event.key !== KEY) return;
  current = load();
  listeners.forEach((listener) => listener());
};
/** @param {() => void} listener */
function subscribe(listener) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

/** What was chosen, kept current. @returns {Choice} */
export const useLook = () => useSyncExternalStore(subscribe, look, look);

/** @template {{ id: string }} T @param {T[]} all @param {string} id */
export const chosen = (all, id) => all.find((one) => one.id === id) || all[0];

/** What to call the dog where its name would go: "Biscuit", or "The dog". @param {Choice} [choice] */
export const dogName = (choice = look()) => choice.name || "The dog";
