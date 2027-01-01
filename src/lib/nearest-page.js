// @ts-check
/** @file The page whose name is nearest to an address with nothing at it. */

/** Names people might type, and the page each means. */
const NAMES = [
  ["home", "/Home", "Home"],
  ["today", "/Today", "Today"],
  ["tasks", "/Active", "Tasks"],
  ["active", "/Active", "Tasks"],
  ["board", "/Groupings", "the board"],
  ["groupings", "/Groupings", "the board"],
  ["completed", "/Completed", "Completed"],
  ["done", "/Completed", "Completed"],
  ["calendar", "/Calendar", "Calendar"],
  ["notes", "/Notes", "Notes"],
  ["settings", "/Settings", "Settings"],
  ["recentlydeleted", "/RecentlyDeleted", "Recently deleted"],
  ["deleted", "/RecentlyDeleted", "Recently deleted"],
  ["mountain", "/Mountain", "the mountain"],
];

/** How many letters must change to turn one word into the other. @param {string} a @param {string} b */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/**
 * @param {string} pathname
 * @returns {{ path: string, name: string } | null} null when nothing is near
 */
export function nearestPage(pathname) {
  const typed = pathname.split("/").filter(Boolean)[0]?.toLowerCase().replace(/[^a-z]/g, "") || "";
  if (typed.length < 2) return null;
  let best = null;
  let least = Infinity;
  for (const [word, path, name] of NAMES) {
    // The start of a name, or one with a letter or two astray.
    const away = typed.length >= 3 && word.startsWith(typed) ? 0.5 : distance(typed, word);
    if (away < least) { least = away; best = { path, name }; }
  }
  return least <= Math.max(1, Math.floor(typed.length / 3)) ? best : null;
}
