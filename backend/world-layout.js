// @ts-check
/**
 * @file What a person put where on the mountain (src/lib/world/world.js):
 * which tags are mountains on it, and the spot of anything they moved.
 * Kept with their other preferences on the user row, like how Home is
 * arranged (home-layout.js), so it is the same mountain on every device.
 *
 * The server keeps the shape honest and nothing more: what can stand
 * where is the app's business.
 */

const MOST_TAGS = 16;
const MOST_SPOTS = 80;
const LONGEST_NAME = 200;
/** Nothing is farther from the summit than this. */
const FARTHEST = 130;

/**
 * Null when there is nothing in it to keep, which means "never arranged".
 * `tags` is null until the person has chosen any.
 * @param {unknown} raw
 * @returns {{ tags: string[] | null, spots: Record<string, [number, number]> } | null}
 */
export function cleanWorldLayout(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { tags: wanted, spots: places } = /** @type {any} */ (raw);
  const tags = Array.isArray(wanted)
    ? [...new Set(wanted.filter((name) => typeof name === "string" && name && name.length <= LONGEST_NAME))].slice(0, MOST_TAGS)
    : null;
  /** @type {Map<string, [number, number]>} */
  const spots = new Map();
  if (places && typeof places === "object" && !Array.isArray(places)) {
    for (const [id, spot] of Object.entries(places)) {
      if (spots.size >= MOST_SPOTS) break;
      if (!id || id.length > LONGEST_NAME + 4 || !Array.isArray(spot) || spot.length !== 2) continue;
      if (!spot.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= FARTHEST)) continue;
      spots.set(id, [Math.round(spot[0] * 10) / 10, Math.round(spot[1] * 10) / 10]);
    }
  }
  if (!tags && !spots.size) return null;
  return { tags, spots: Object.fromEntries(spots) };
}

/** @param {string | null | undefined} raw @returns {Record<string, any>} */
function parsePreferences(raw) {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** @param {any} db @param {{ appId: string, userId: string }} who */
export function getWorldLayout(db, { appId, userId }) {
  const row = db.prepare(`SELECT preferences_json FROM users WHERE app_id = ? AND id = ?`).get(appId, userId);
  return cleanWorldLayout(parsePreferences(row?.preferences_json).worldLayout);
}

/**
 * Replace it. Null forgets it, and everything goes back to its own spot.
 * @param {any} db
 * @param {{ appId: string, userId: string, layout: unknown }} input
 */
export function setWorldLayout(db, { appId, userId, layout }) {
  const row = db.prepare(`SELECT preferences_json FROM users WHERE app_id = ? AND id = ?`).get(appId, userId);
  const preferences = parsePreferences(row?.preferences_json);
  const cleaned = cleanWorldLayout(layout);
  if (cleaned) preferences.worldLayout = cleaned;
  else delete preferences.worldLayout;
  db.prepare(`UPDATE users SET preferences_json = ?, updated_date = ? WHERE app_id = ? AND id = ?`).run(
    JSON.stringify(preferences),
    new Date().toISOString(),
    appId,
    userId
  );
  return cleaned;
}
