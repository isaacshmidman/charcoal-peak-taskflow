// @ts-check
/**
 * @file The breathing done on this device, and how it felt afterwards. It
 * stays here: it isn't sent to the server, and no connected app sees it.
 */
import { toDateStr } from "@/lib/dates";
import { exerciseBy } from "./breath";

const KEY = "breathLog";
const MOST = 300;
/** How often one has to have been judged before anything is said about it. */
const ENOUGH = 3;

/** @typedef {"calmer" | "same" | "tenser"} Felt */
/** @typedef {{ id: string, day: string, minutes: number, felt: Felt | "" }} Sat */

export const FELT = /** @type {{ value: Felt, label: string }[]} */ ([
  { value: "calmer", label: "Calmer" },
  { value: "same", label: "The same" },
  { value: "tenser", label: "Tenser" },
]);

/** @returns {Sat[]} oldest first */
export function readSat() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((sat) => sat && exerciseBy(sat.id) && typeof sat.day === "string" && Number.isFinite(sat.minutes))
      .map((sat) => ({ id: sat.id, day: sat.day, minutes: sat.minutes, felt: FELT.some((f) => f.value === sat.felt) ? sat.felt : "" }));
  } catch {
    return [];
  }
}

/** @param {Sat[]} all */
function write(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(-MOST))); } catch { /* storage refused: it still did you good */ }
}

/** One more finished. @param {string} id @param {number} minutes @param {Date} [now] */
export function addSat(id, minutes, now = new Date()) {
  write([...readSat(), { id, day: toDateStr(now), minutes, felt: "" }]);
}

/** How the last one felt. @param {Felt} felt */
export function feltLast(felt) {
  const all = readSat();
  if (!all.length) return;
  all[all.length - 1] = { ...all[all.length - 1], felt };
  write(all);
}

/** The one that most often leaves this person calmer, once there is enough to say so, or "". @param {Sat[]} all */
export function worksBest(all) {
  let best = { id: "", share: 0 };
  for (const id of new Set(all.map((sat) => sat.id))) {
    const judged = all.filter((sat) => sat.id === id && sat.felt);
    const share = judged.filter((sat) => sat.felt === "calmer").length / (judged.length || 1);
    if (judged.length >= ENOUGH && share > 0.6 && share > best.share) best = { id, share };
  }
  return best.id;
}

/** Minutes breathed in the seven days up to and with today. @param {Sat[]} all @param {Date} [now] */
export function minutesThisWeek(all, now = new Date()) {
  const from = new Date(now);
  from.setDate(from.getDate() - 6);
  const first = toDateStr(from);
  return all.filter((sat) => sat.day >= first).reduce((sum, sat) => sum + sat.minutes, 0);
}
