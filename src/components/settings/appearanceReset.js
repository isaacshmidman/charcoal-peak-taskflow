// @ts-check
/**
 * @file "Put it all back to how it came", at the foot of Appearance: every
 * choice on that page forgotten, and a way to have them all again. Which
 * design is shown is left alone, since changing it opens the app afresh.
 */
import { look, setLook, USUAL } from "@/lib/climb/look";
import {
  DEFAULT_NAV_ORDER,
  GETTING_AROUND_KEY,
  HIDDEN_VIEWS_KEY,
  TASKS_VIEW_KEY,
} from "@/lib/navigation";

/** Heard by the Appearance page, which reads its choices again. */
export const APPEARANCE_RESET = "appearance-reset";

/** Where each choice is kept, and what stored value means "as it came". */
const KEPT = [
  ...["textSize", "rows", "weekStart", "singleKeys", "clock", "motion", "doneSound", "barNumbers"].map((name) => [`pref:${name}`]),
  [GETTING_AROUND_KEY, "mountain"],
  ["defaultNav"],
  [TASKS_VIEW_KEY, "list"],
  ["defaultCalendarView", "month"],
  ["navOrder", JSON.stringify(DEFAULT_NAV_ORDER)],
  [HIDDEN_VIEWS_KEY, "[]"],
  ["climbHidden"],
  ["airHidden"],
];

const TOLD = ["device-pref-changed", "navOrderChanged", "climbShownChanged", "airShownChanged", APPEARANCE_RESET];

const tell = () => TOLD.forEach((name) => window.dispatchEvent(new Event(name)));

/** @param {Array<[string, string | null]>} values */
function write(values) {
  for (const [key, value] of values) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch { /* storage is off: nothing was kept to begin with */ }
  }
}

/** @param {string} key */
function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * @param {{ appearance: string, setAppearance: (next: any) => void }} theme
 * @returns {(() => void) | null} what undoes it, or null when all was as it came
 */
export function putAppearanceBack({ appearance, setAppearance }) {
  /** @type {Array<[string, string | null]>} */
  const before = KEPT.map(([key]) => [key, read(key)]);
  const worn = { ...look() };
  const untouched = appearance === "system"
    && before.every(([, value], i) => value == null || value === KEPT[i][1])
    && Object.entries(USUAL).every(([part, usual]) => worn[/** @type {keyof typeof worn} */ (part)] === usual);
  if (untouched) return null;

  write(KEPT.map(([key]) => [key, null]));
  setLook(USUAL);
  setAppearance("system");
  tell();
  return () => {
    write(before);
    setLook(worn);
    setAppearance(appearance);
    tell();
  };
}
