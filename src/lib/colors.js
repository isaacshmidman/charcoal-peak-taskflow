/**
 * Shared colour palette for priorities: the swatch (colorDot), the flag
 * of a task row (colorFlag) and the soft tint of a calendar chip
 * (colorBg). Keep the three in step — a colour added here needs all of them.
 */

/**
 * @typedef {{ value: string, label: string, class: string }} ColorOption
 */

/** @type {ColorOption[]} */
export const COLOR_OPTIONS = [
  { value: "red", label: "Red", class: "bg-red-400" },
  { value: "orange", label: "Orange", class: "bg-orange-400" },
  { value: "yellow", label: "Yellow", class: "bg-yellow-400" },
  { value: "green", label: "Green", class: "bg-green-400" },
  { value: "blue", label: "Blue", class: "bg-blue-400" },
  { value: "violet", label: "Violet", class: "bg-violet-400" },
  { value: "pink", label: "Pink", class: "bg-pink-400" },
  { value: "teal", label: "Teal", class: "bg-teal-400" },
  { value: "cyan", label: "Cyan", class: "bg-cyan-400" },
  { value: "rose", label: "Rose", class: "bg-rose-400" },
  { value: "slate", label: "Gray", class: "bg-ink-400" },
  { value: "black", label: "Black", class: "bg-ink-900 dark:bg-ink-100" },
  { value: "white", label: "White", class: "bg-white border border-ink-300 dark:border-ink-500" },
  { value: "brown", label: "Brown", class: "bg-amber-700" },
  { value: "red_alt", label: "Red (deep)", class: "bg-red-600" },
  { value: "orange_alt", label: "Orange (deep)", class: "bg-orange-600" },
  { value: "yellow_alt", label: "Yellow (deep)", class: "bg-yellow-600" },
  { value: "green_alt", label: "Green (deep)", class: "bg-green-700" },
  { value: "blue_alt", label: "Blue (deep)", class: "bg-blue-700" },
  { value: "violet_alt", label: "Violet (deep)", class: "bg-violet-700" },
];

/** Small circular dot class per color — used by inline priority indicators. */
/** @type {Record<string, string>} */
export const colorDot = {
  red: "bg-red-400",
  orange: "bg-orange-400",
  yellow: "bg-yellow-400",
  green: "bg-green-400",
  blue: "bg-blue-400",
  violet: "bg-violet-400",
  pink: "bg-pink-400",
  teal: "bg-teal-400",
  cyan: "bg-cyan-400",
  rose: "bg-rose-400",
  slate: "bg-ink-400",
  black: "bg-ink-900 dark:bg-ink-100",
  white: "bg-white border border-ink-300 dark:border-ink-500",
  brown: "bg-amber-700",
  red_alt: "bg-red-600",
  orange_alt: "bg-orange-600",
  yellow_alt: "bg-yellow-600",
  green_alt: "bg-green-700",
  blue_alt: "bg-blue-700",
  violet_alt: "bg-violet-700",
};

/**
 * A soft tint of the priority's colour, for the places where colour IS the
 * point: chips on the calendar, the swatch behind a priority's name. Task
 * rows in a list don't use it — there the colour is a flag beside
 * the title (colorFlag below) and the row stays plain.
 *
 * Dark mode is the same hue at low opacity, so a tint reads as a tint of
 * the surface it sits on rather than a block of its own.
 */
/** @type {Record<string, string>} */
export const colorBg = {
  red: "bg-red-50 border-red-100 dark:bg-red-400/[0.12] dark:border-red-400/20",
  orange: "bg-orange-50 border-orange-100 dark:bg-orange-400/[0.12] dark:border-orange-400/20",
  yellow: "bg-yellow-50 border-yellow-100 dark:bg-yellow-400/[0.12] dark:border-yellow-400/20",
  green: "bg-green-50 border-green-100 dark:bg-green-400/[0.12] dark:border-green-400/20",
  blue: "bg-blue-50 border-blue-100 dark:bg-blue-400/[0.12] dark:border-blue-400/20",
  violet: "bg-violet-50 border-violet-100 dark:bg-violet-400/[0.12] dark:border-violet-400/20",
  pink: "bg-pink-50 border-pink-100 dark:bg-pink-400/[0.12] dark:border-pink-400/20",
  teal: "bg-teal-50 border-teal-100 dark:bg-teal-400/[0.12] dark:border-teal-400/20",
  cyan: "bg-cyan-50 border-cyan-100 dark:bg-cyan-400/[0.12] dark:border-cyan-400/20",
  rose: "bg-rose-50 border-rose-100 dark:bg-rose-400/[0.12] dark:border-rose-400/20",
  slate: "bg-ink-100 border-ink-200 dark:bg-night-raised dark:border-night-line",
  black: "bg-ink-900 border-ink-900 text-white dark:bg-night-sunken dark:border-night-line-strong dark:text-ink-100",
  white: "bg-white border-ink-200 dark:bg-night-raised dark:border-night-line-strong",
  brown: "bg-amber-50 border-amber-100 dark:bg-amber-600/[0.14] dark:border-amber-600/25",
  red_alt: "bg-red-100 border-red-200 dark:bg-red-500/20 dark:border-red-500/30",
  orange_alt: "bg-orange-100 border-orange-200 dark:bg-orange-500/20 dark:border-orange-500/30",
  yellow_alt: "bg-yellow-100 border-yellow-200 dark:bg-yellow-500/20 dark:border-yellow-500/30",
  green_alt: "bg-green-100 border-green-200 dark:bg-green-500/20 dark:border-green-500/30",
  blue_alt: "bg-blue-100 border-blue-200 dark:bg-blue-500/20 dark:border-blue-500/30",
  violet_alt: "bg-violet-100 border-violet-200 dark:bg-violet-500/20 dark:border-violet-500/30",
};

/**
 * The left edge of a chip on the calendar: the priority's colour at full
 * strength, a couple of pixels wide, so a day of chips can be read by
 * colour down its left side without every chip shouting.
 *
 * Each says its colour twice, once for the dark: the tints above set the
 * whole border in the dark, which would otherwise take the edge with it.
 */
/** @type {Record<string, string>} */
export const colorEdge = {
  red: "border-l-red-400 dark:border-l-red-400",
  orange: "border-l-orange-400 dark:border-l-orange-400",
  yellow: "border-l-yellow-400 dark:border-l-yellow-400",
  green: "border-l-green-400 dark:border-l-green-400",
  blue: "border-l-blue-400 dark:border-l-blue-400",
  violet: "border-l-violet-400 dark:border-l-violet-400",
  pink: "border-l-pink-400 dark:border-l-pink-400",
  teal: "border-l-teal-400 dark:border-l-teal-400",
  cyan: "border-l-cyan-400 dark:border-l-cyan-400",
  rose: "border-l-rose-400 dark:border-l-rose-400",
  slate: "border-l-ink-400 dark:border-l-ink-500",
  black: "border-l-ink-900 dark:border-l-ink-100",
  white: "border-l-ink-300 dark:border-l-ink-500",
  brown: "border-l-amber-700 dark:border-l-amber-700",
  red_alt: "border-l-red-600 dark:border-l-red-600",
  orange_alt: "border-l-orange-600 dark:border-l-orange-600",
  yellow_alt: "border-l-yellow-600 dark:border-l-yellow-600",
  green_alt: "border-l-green-700 dark:border-l-green-700",
  blue_alt: "border-l-blue-700 dark:border-l-blue-700",
  violet_alt: "border-l-violet-700 dark:border-l-violet-700",
};

/**
 * The flag beside a task, in its priority's colour. This is how a list
 * shows priority (components/tasks/Flag.jsx).
 */
/** @type {Record<string, string>} */
export const colorFlag = {
  red: "text-red-500 dark:text-red-400",
  orange: "text-orange-500 dark:text-orange-400",
  yellow: "text-yellow-500 dark:text-yellow-300",
  green: "text-green-500 dark:text-green-400",
  blue: "text-blue-500 dark:text-blue-400",
  violet: "text-violet-500 dark:text-violet-400",
  pink: "text-pink-500 dark:text-pink-400",
  teal: "text-teal-500 dark:text-teal-400",
  cyan: "text-cyan-500 dark:text-cyan-400",
  rose: "text-rose-500 dark:text-rose-400",
  slate: "text-ink-400 dark:text-ink-400",
  black: "text-ink-900 dark:text-ink-50",
  white: "text-ink-300 dark:text-white",
  brown: "text-amber-700 dark:text-amber-600",
  red_alt: "text-red-600 dark:text-red-500",
  orange_alt: "text-orange-600 dark:text-orange-500",
  yellow_alt: "text-yellow-600 dark:text-yellow-500",
  green_alt: "text-green-700 dark:text-green-500",
  blue_alt: "text-blue-700 dark:text-blue-500",
  violet_alt: "text-violet-700 dark:text-violet-500",
};

/**
 * The same flag for something drawn on a canvas, which has no classes to
 * take a colour from (the flags on the climb). One bright shade that can be
 * seen on a mountain by day and by night.
 * @type {Record<string, string>}
 */
const FLAG_HEX = {
  red: "#ef4444", orange: "#fb923c", yellow: "#facc15", green: "#4ade80", blue: "#60a5fa", violet: "#a78bfa", pink: "#f472b6",
  teal: "#2dd4bf", cyan: "#22d3ee", rose: "#fb7185", slate: "#ffffff", black: "#0b1f26", white: "#ffffff", brown: "#b45309",
};
/** @param {string | undefined} color */
export const flagColour = (color) => FLAG_HEX[String(color || "slate").replace("_alt", "")] || FLAG_HEX.slate;

/** True when the given color has a dark background and needs light text. */
/**
 * @param {string | undefined} colorKey
 * @returns {boolean}
 */
export function isDarkColor(colorKey) {
  return colorKey === "black";
}

/**
 * Parse a #RRGGBB / #RGB hex string to an `{r,g,b}` object.
 * Returns null when the input doesn't match.
 * @param {string} hex
 * @returns {{ r: number, g: number, b: number } | null}
 */
export function parseHexColor(hex) {
  if (typeof hex !== "string") return null;
  const m = hex.trim().toLowerCase().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

/** Produce an `rgba(...)` string from a hex color + alpha (0..1). */
/**
 * @param {string} hex
 * @param {number} [alpha]
 * @returns {string | null}
 */
export function hexToRgba(hex, alpha = 1) {
  const c = parseHexColor(hex);
  if (!c) return null;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}

/**
 * True when an arbitrary hex color is "dark" (perceptual luminance below 50%).
 * Used to choose between light / dark text on a hex-colored surface.
 * @param {string} hex
 * @returns {boolean}
 */
export function isHexDark(hex) {
  const c = parseHexColor(hex);
  if (!c) return false;
  // Standard relative luminance approximation (sRGB).
  const lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  return lum < 0.55;
}
