// @ts-check
/**
 * @file What has changed, in plain lines, newest first (Settings → What's
 * new), and whether the newest has been looked at. After an update that
 * brought news, the menus carry a small dot until it is opened once.
 * Someone here for the first time has nothing to catch up on.
 */
import { useSyncExternalStore } from "react";

/** Newest first. `id` changes only when there is news to tell. */
export const ROUNDS = [
  {
    id: "2027-01",
    when: "December 2026 and January 2027",
    lines: [
      "Press a task with the right button for everything you can do with it.",
      "“Add a task” takes one line. Type it and press Enter.",
      "Choose several tasks and finish, move or delete them together.",
      "Undo and redo work everywhere, and Back closes what you opened.",
      "The board and the calendar now work well on phones.",
      "In a note, type / to add things and [[ to link another note.",
      "Search finds tasks, notes and settings, and can write a new task.",
      "Hours can be shown as 14:00, and words can be bigger.",
      "A soft sound when something's done, if you want one.",
      "Tags can be renamed and merged, and notes can be pinned.",
    ],
  },
];

const KEY = "whatsNewSeen";
const SEEN = "zephyrly:news-seen";

/** Something of the app's own is kept here already, so this is not a first visit. */
const usedBefore = () => Object.keys(window.localStorage).some((key) => /^taskflow_(offline|pending)_/.test(key));

// Looked at once, as the app starts and before it has kept anything.
try {
  if (window.localStorage.getItem(KEY) === null && !usedBefore()) window.localStorage.setItem(KEY, ROUNDS[0].id);
} catch { /* storage is off: nothing is marked */ }

const unread = () => {
  try {
    return window.localStorage.getItem(KEY) !== ROUNDS[0].id;
  } catch {
    return false;
  }
};

export function markNewsSeen() {
  try {
    window.localStorage.setItem(KEY, ROUNDS[0].id);
  } catch { /* the dot stays for this visit */ }
  window.dispatchEvent(new Event(SEEN));
}

/** @param {() => void} heard */
function subscribe(heard) {
  window.addEventListener(SEEN, heard);
  window.addEventListener("storage", heard);
  return () => {
    window.removeEventListener(SEEN, heard);
    window.removeEventListener("storage", heard);
  };
}

/** Whether there is news not yet looked at. */
export const useUnreadNews = () => useSyncExternalStore(subscribe, unread, () => false);
