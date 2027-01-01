// @ts-check
/**
 * @file Saying that something couldn't be saved: the message names it and
 * offers "Try again". Failures that arrive while it is up are added to it,
 * so the second never hides the first, and Try again retries them all. If
 * that fails too, "Copy the details" appears, for whoever helps.
 */
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { copyDetails } from "@/lib/trouble-details";

/** @typedef {{ title?: string, retry?: () => any, error?: unknown }} Trouble */

/** A failure this soon after Try again is the same trouble again. */
const SAME_TROUBLE_MS = 5 * 60 * 1000;
let triedAt = 0;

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
export function reportSaveTrouble({ title = "", retry, error }) {
  troubles = [...troubles, { title, retry, error }];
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
            triedAt = Date.now();
            again.forEach((each) => each.retry?.());
          },
        }
      : undefined,
    also: Date.now() - triedAt < SAME_TROUBLE_MS
      ? { label: "Copy the details", done: "Copied", run: () => copyDetails("A change couldn't be saved", showing.at(-1)?.error) }
      : null,
    // Read and let go: the next failure starts a new list.
    onGone: () => { troubles = []; },
  });
}
