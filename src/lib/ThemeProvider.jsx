/**
 * Appearance / theme provider.
 *
 * Stored as `appearance` in localStorage with values:
 *   - "light"  → force light mode
 *   - "dark"   → force dark mode
 *   - "system" → follow `prefers-color-scheme` (live-updates on OS change)
 *   - "sun"    → with the day: light while the sun is up where the person
 *                is, dark once it has set (hooks/useSky.js)
 *
 * Default is "system".
 *
 * The provider applies/removes the `dark` class on `<html>`. Tailwind's
 * `darkMode: "class"` config + the `.dark { --background, ... }` block in
 * index.css then take care of every shadcn-token-based component automatically.
 *
 * To avoid a flash of light theme on initial load (FOUC), there's a tiny
 * blocking script in index.html that reads localStorage and toggles the class
 * BEFORE React mounts. This provider re-applies the same logic on every
 * change (Settings dropdown, system theme flip, etc.).
 */
import { paintSky, skyNow, subscribeToSky } from "@/hooks/useSky";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "appearance";
/** @typedef {"system" | "light" | "dark" | "sun"} Appearance */
/**
 * @typedef {{
 *   appearance: Appearance,
 *   isDark: boolean,
 *   setAppearance: (next: Appearance) => void,
 * }} ThemeContextValue
 */

/** @type {Appearance} */
const DEFAULT_APPEARANCE = "system";
const VALID = /** @type {Set<Appearance>} */ (new Set(["system", "light", "dark", "sun"]));

/** @returns {Appearance} */
function readStored() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && VALID.has(/** @type {Appearance} */ (v))) return /** @type {Appearance} */ (v);
  } catch {}
  return DEFAULT_APPEARANCE;
}

/**
 * @param {Appearance} appearance
 * @returns {boolean}
 */
function resolveDark(appearance) {
  if (appearance === "dark") return true;
  if (appearance === "light") return false;
  if (appearance === "sun") return !skyNow().up;
  // system
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** @param {boolean} isDark */
function applyDarkClass(isDark) {
  const root = document.documentElement;
  if (isDark) root.classList.add("dark");
  else root.classList.remove("dark");
  // The sky has a palette for each theme.
  paintSky();
}

const ThemeContext = createContext(/** @type {ThemeContextValue} */ ({
  appearance: DEFAULT_APPEARANCE,
  isDark: false,
  setAppearance: (_) => {},
}));

/** @param {{ children: import("react").ReactNode }} props */
export function ThemeProvider({ children }) {
  const [appearance, setAppearanceState] = useState(readStored);
  const [isDark, setIsDark] = useState(() => resolveDark(readStored()));

  // Apply on every change.
  useEffect(() => {
    const dark = resolveDark(appearance);
    setIsDark(dark);
    applyDarkClass(dark);
  }, [appearance]);

  // Live-follow OS theme when in "system" mode.
  useEffect(() => {
    if (appearance !== "system") return;
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const dark = mql.matches;
      setIsDark(dark);
      applyDarkClass(dark);
    };
    // Some old Safari versions only support addListener.
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else mql.addListener(onChange);
    return () => {
      if (mql.removeEventListener) mql.removeEventListener("change", onChange);
      else mql.removeListener(onChange);
    };
  }, [appearance]);

  // "With the day": the theme turns at sunrise and at sunset, on its own.
  useEffect(() => {
    if (appearance !== "sun") return undefined;
    return subscribeToSky(() => {
      const dark = !skyNow().up;
      setIsDark(dark);
      applyDarkClass(dark);
    });
  }, [appearance]);

  const setAppearance = useCallback(/** @param {Appearance} next */ (next) => {
    const v = VALID.has(next) ? next : DEFAULT_APPEARANCE;
    setAppearanceState(v);
    try { localStorage.setItem(STORAGE_KEY, v); } catch {}
  }, []);

  const value = useMemo(() => ({ appearance, isDark, setAppearance }), [appearance, isDark, setAppearance]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** @returns {ThemeContextValue} */
export function useTheme() {
  return useContext(ThemeContext);
}
