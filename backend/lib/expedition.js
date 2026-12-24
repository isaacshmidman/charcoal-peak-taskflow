// @ts-check
/**
 * @file A tag as an expedition: a big goal that takes weeks, with a day to
 * be at the top by. What is stored is only that (`saved_tags.expedition_json`,
 * '' for an ordinary tag). Its steps are the tasks with the tag, and
 * everything else is worked out from them (src/lib/climb/expedition.js).
 *
 * Shared by the server, which refuses one that isn't sound, and the app.
 */

/**
 * @typedef {{
 *   v: 1,
 *   by: string,
 *   started: string,
 *   reached: string,
 * }} Expedition
 *   Days as YYYY-MM-DD. `by`: the day to be at the top, "" for no hurry.
 *   `started`: the day it set off. `reached`: the day it got there, "" until then.
 */

const KEYS = ["v", "by", "started", "reached"];

/** A real date as YYYY-MM-DD. @param {unknown} value */
const isDay = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * What's wrong with an expedition, or null when it's sound.
 * @param {any} e
 * @returns {string | null}
 */
export function expeditionProblem(e) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return "isn't an expedition";
  for (const key of Object.keys(e)) if (!KEYS.includes(key)) return `has an unknown setting "${key}"`;
  if (e.v !== 1) return "is from a newer version";
  if (!isDay(e.started)) return "needs the day it set off";
  if (e.by !== "" && !isDay(e.by)) return "has a summit day that isn't a date";
  if (e.reached !== "" && !isDay(e.reached)) return "was reached on a day that isn't a date";
  return null;
}

/**
 * A stored expedition, or null for an ordinary tag and for one that isn't sound.
 * @param {unknown} json
 * @returns {Expedition | null}
 */
export function parseExpedition(json) {
  if (typeof json !== "string" || !json.trim()) return null;
  try {
    const parsed = JSON.parse(json);
    return expeditionProblem(parsed) ? null : parsed;
  } catch {
    return null;
  }
}
