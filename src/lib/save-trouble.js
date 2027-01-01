// @ts-check
/**
 * @file Saying that something couldn't be saved: the message names it and
 * offers "Try again". Failures that arrive while it is up are added to it,
 * so the second never hides the first, and Try again retries them all.
 */
import { showDeleteToast } from "@/components/tasks/DeleteToast";

/** @typedef {{ title?: string, retry?: () => any }} Trouble */

/** @type {Trouble[]} */
let troubles = [];

/** @param {string} title */
const quoted = (title) => `“${title.length > 40 ? `${title.slice(0, 39)}…` : title}”`;

/** @param {Trouble[]} list */
export function troubleLabel(list) {
  const names = list.map((each) => (each.title ? quoted(each.title) : ""));
  if (list.length === 1) return `${names[0] || "A change"} couldn't be saved`;
  if (names.some((name) => !name)) return `${list.length} changes couldn't be saved`;
  if (list.length === 2) return `${names[0]} and ${names[1]} couldn't be saved`;
  return `${names[0]}, ${names[1]} and ${list.length - 2} more couldn't be saved`;
}

/** @param {Trouble} trouble */
export function reportSaveTrouble({ title = "", retry }) {
  troubles = [...troubles, { title, retry }];
  const showing = troubles;
  showDeleteToast({
    label: troubleLabel(showing),
    hideUndo: true,
    duration: 9000,
    action: showing.some((each) => each.retry)
      ? {
          label: "Try again",
          run: () => {
            const again = troubles;
            troubles = [];
            again.forEach((each) => each.retry?.());
          },
        }
      : undefined,
    // Read and let go: the next failure starts a new list.
    onGone: () => { troubles = []; },
  });
}
