// @ts-check
/**
 * @file What a note is called wherever it is named: the list, search, links
 * and Recently deleted. Its title, or else its first words. Only ever shown:
 * nothing here is saved, so a note without a title stays without one.
 */
import { activeSchedule, isFilled } from "@/lib/schedule";

/** As many letters of the first line as a name takes. */
const LONGEST = 48;

/** The start of a line, cut between words. @param {string} line */
function firstWords(line) {
  if (line.length <= LONGEST) return line;
  const cut = line.slice(0, LONGEST + 1);
  const space = cut.lastIndexOf(" ");
  // One very long word is cut where it must be, and never through a pair
  // of halves that make one character.
  const words = space > LONGEST / 2 ? cut.slice(0, space) : cut.slice(0, LONGEST).replace(/[\uD800-\uDBFF]$/, "");
  return `${words.replace(/[\s,;:.]+$/, "")}…`;
}

/**
 * @param {{ title?: string | null, content_text?: string | null, schedule_json?: string | null } | null | undefined} note
 * @param {string} [blank]  what to call one with no words at all
 * @returns {string}
 */
export function noteName(note, blank = "New note") {
  const title = note?.title?.trim();
  if (title) return title;
  // A schedule is what such a note shows; the words under it are put away.
  const schedule = activeSchedule(note);
  const words = schedule
    ? schedule.slots.find(isFilled)?.text
    : note?.content_text?.split("\n").find((line) => line.trim());
  const line = (words || "").replace(/\s+/g, " ").trim();
  return line ? firstWords(line) : blank;
}
