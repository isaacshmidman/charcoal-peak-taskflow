// @ts-check
/**
 * @file Putting Zephyrly on the device. The browser makes its offer once,
 * soon after the page loads, so it is kept here until Settings is opened.
 */
import { useSyncExternalStore } from "react";

/** @type {any} */
let offer = null;
let installed = false;
const heard = new Set();
const tell = () => heard.forEach((listener) => listener());

// The design before the mountain has no button for it, so the browser's own offer is left alone there.
if (typeof window !== "undefined" && document.documentElement.dataset.design !== "earlier") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    installed = true;
    tell();
  });
}

function isStandalone() {
  return Boolean(window.matchMedia?.("(display-mode: standalone)").matches || /** @type {any} */ (navigator).standalone);
}

/** iPhone and iPad have no offer of their own; an iPad can call itself a Mac. */
function isApplePhone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** @returns {"button" | "steps" | null} what there is to offer: nothing once installed */
function way() {
  if (installed || isStandalone()) return null;
  if (offer) return "button";
  return isApplePhone() ? "steps" : null;
}

/** @param {() => void} listener */
function subscribe(listener) {
  heard.add(listener);
  return () => heard.delete(listener);
}

export const useInstall = () => useSyncExternalStore(subscribe, way, () => null);

/** Show the browser's own question. An offer can be shown only once. */
export async function install() {
  const asked = offer;
  if (!asked) return;
  offer = null;
  await asked.prompt();
  tell();
}
