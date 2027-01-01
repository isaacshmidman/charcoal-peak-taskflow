// @ts-check
/** @file The g-keys as they are named on screen, in the shortcuts list and the strip after g. */
import { BOARD_PATH, TODAY_PATH } from "@/lib/world/parts";
import { isGoToShown, readHiddenViews } from "@/lib/navigation";

/** Letter, page, name. */
const GO_TO = [
  ["o", "/Mountain", "The mountain"],
  ["h", "/Home", "Home"],
  ["t", "/Today", "Today"],
  ["a", "/Active", "Tasks"],
  ["g", "/Groupings", "Tasks: board"],
  ["c", "/Calendar", "Calendar"],
  ["d", "/Completed", "Tasks: completed"],
  ["n", "/Notes", "Notes"],
  ["m", TODAY_PATH, "Today's way up"],
  ["e", BOARD_PATH, "Expeditions"],
  ["s", "/Settings", "Settings"],
];

/** The ones whose page is on (Settings → Appearance). */
export function goToShown(hidden = readHiddenViews()) {
  return GO_TO.filter(([, path]) => isGoToShown(path, hidden));
}
