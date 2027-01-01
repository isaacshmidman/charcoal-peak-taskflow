// @ts-check
/**
 * @file Which day a house in Completed's village stands for, and going to
 * it in the list. A week's lit houses read as its finished things do in
 * time: the first finished at the left, the last at the right.
 */
import { useEffect, useState } from "react";
import { format } from "date-fns/format";
import { readPref } from "@/lib/device-prefs";

/** @typedef {{ key: string, items: unknown[] }} Group  a day ("2026-12-15") or, further back, a month ("2026-11") */

/** What the house at `i` leads to. @param {Group[]} groups @param {number} i @param {number} lit  how many houses are lit @returns {string} */
export function dayOfHouse(groups, i, lit) {
  const oldestFirst = [...groups].sort((a, b) => a.key.localeCompare(b.key));
  const all = oldestFirst.reduce((n, group) => n + group.items.length, 0);
  // More finished than there are houses: each stands for a share of them.
  let at = Math.floor((i * all) / Math.max(1, lit));
  const found = oldestFirst.find((group) => (at -= group.items.length) < 0) || oldestFirst[oldestFirst.length - 1];
  return found?.key || "";
}

/** "Show Tuesday, Dec 15" or "Show November". @param {string} key */
export function houseSays(key) {
  const byMonth = key.length === 7;
  return `Show ${format(new Date(`${key}${byMonth ? "-01" : ""}T00:00:00`), byMonth ? "MMMM yyyy" : "EEEE, MMM d")}`;
}

/** Bring the day marked `data-day` under the page's header, with the keyboard on its name. @param {string} key */
export function goToDay(key) {
  /** @type {HTMLElement | null} */
  const day = document.querySelector(`[data-day="${key}"]`);
  if (!day) return false;
  const edge = document.querySelector(".ds-page-head")?.getBoundingClientRect().bottom ?? 0;
  const still = readPref("motion") === "less" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo?.({ top: window.scrollY + day.getBoundingClientRect().top - edge - 8, behavior: still ? "auto" : "smooth" });
  day.focus({ preventScroll: true });
  return true;
}

/**
 * For Completed: what each week's village does when a lit house is pressed.
 * @param {{ weeks: Record<string, Group[]>, inOrder: unknown[], drawn: unknown, reach: (n: number) => void }} list
 *   `inOrder`: every finished thing as listed. `reach`: draw that many of them. `drawn`: changes when more are on the page
 * @returns {(week: string, homes: number) => { houseName: (i: number) => string, onHouse: (i: number) => void }}
 */
export function useVillage({ weeks, inOrder, drawn, reach }) {
  const [going, setGoing] = useState(/** @type {string | null} */ (null));
  // A day far down is on the page only once the list has been drawn that far.
  useEffect(() => { if (going && goToDay(going)) setGoing(null); }, [going, drawn]);
  return (week, homes) => {
    const groups = weeks[week];
    const lit = Math.min(homes, groups.reduce((n, group) => n + group.items.length, 0));
    return {
      houseName: (i) => houseSays(dayOfHouse(groups, i, lit)),
      onHouse: (i) => {
        const key = dayOfHouse(groups, i, lit);
        const last = groups.find((group) => group.key === key)?.items.at(-1);
        // With what comes after it, so that it can be brought to the top.
        reach(inOrder.indexOf(last) + 40);
        setGoing(key);
      },
    };
  };
}
