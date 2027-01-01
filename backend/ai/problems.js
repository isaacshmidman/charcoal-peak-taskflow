// @ts-check
/**
 * @file What went wrong for each AI connection lately: a short record per
 * connection, shown in Settings → Connected apps under it, so a connection
 * that "keeps disconnecting" or "doesn't always work" says why.
 *
 * Only what the person can act on, or what explains a failure they saw:
 * a renewal refused or expired, Plus not active, a limit reached, a change
 * tried on a read-only connection, a tool that failed. Not the ordinary
 * hourly token expiry, which apps handle by themselves.
 *
 * The same problem again within REPEAT_WINDOW_MS counts up on its last
 * entry instead of adding one, so a burst of rate-limited requests is one
 * line. At most MAX_PER_GRANT entries are kept per connection, for 30 days.
 */
import { REQUESTS_PER_MINUTE, WRITES_PER_HOUR } from "./rate-limit.js";

export const MAX_PER_GRANT = 10;
const REPEAT_WINDOW_MS = 10 * 60 * 1000;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** How many Settings shows. */
export const SHOWN_PER_GRANT = 5;

/**
 * @typedef {"refresh_refused" | "refresh_expired" | "plus_required" | "rate_limited" | "write_limit" | "read_only" | "tool_failed"} ProblemCode
 */

/**
 * What Settings says for each problem. `detail` is a tool name, where there is one.
 * @param {string} code
 * @param {string | null} detail
 */
export function problemMessage(code, detail) {
  switch (code) {
    case "refresh_refused":
      return "Renewing its sign-in was refused: it sent an outdated token. If it keeps happening, connect it again.";
    case "refresh_expired":
      return "Its sign-in ran out after 90 days without being renewed. Connect it again.";
    case "plus_required":
      return "Turned away: Zephyrly Plus isn't active on this account.";
    case "rate_limited":
      return `Slowed down: it sent more than ${REQUESTS_PER_MINUTE} requests in a minute.`;
    case "write_limit":
      return `A change was refused: it reached ${WRITES_PER_HOUR} changes in an hour, the most one connection can make.`;
    case "read_only":
      return `It tried to change something${detail ? ` (${detail})` : ""}, but this connection can only read. Allow changes below if you want it to.`;
    case "tool_failed":
      return `Zephyrly hit an error running ${detail || "a tool"}. Try again; if it keeps failing, the server log has the details.`;
    default:
      return "Something went wrong.";
  }
}

/**
 * Note a problem. Never throws: recording must not turn a handled refusal
 * into a failure.
 *
 * @param {any} db
 * @param {string} grantId
 * @param {ProblemCode} code
 * @param {string | null} [detail]
 */
export function noteProblem(db, grantId, code, detail = null) {
  try {
    const now = new Date();
    const last = db
      .prepare(`SELECT id, code, detail, last_at FROM ai_grant_problems WHERE grant_id = ? ORDER BY last_at DESC, id DESC LIMIT 1`)
      .get(grantId);
    if (last && last.code === code && (last.detail ?? null) === (detail ?? null) && now.getTime() - Date.parse(last.last_at) <= REPEAT_WINDOW_MS) {
      db.prepare(`UPDATE ai_grant_problems SET count = count + 1, last_at = ? WHERE id = ?`).run(now.toISOString(), last.id);
      return;
    }
    db.prepare(`INSERT INTO ai_grant_problems (grant_id, code, detail, first_at, last_at) VALUES (?, ?, ?, ?, ?)`).run(
      grantId,
      code,
      detail,
      now.toISOString(),
      now.toISOString()
    );
    db.prepare(
      `DELETE FROM ai_grant_problems WHERE grant_id = ? AND id NOT IN (
         SELECT id FROM ai_grant_problems WHERE grant_id = ? ORDER BY last_at DESC, id DESC LIMIT ?
       )`
    ).run(grantId, grantId, MAX_PER_GRANT);
  } catch {
    // Best-effort.
  }
}

/**
 * The newest problems of each of these connections, for Settings.
 * @param {any} db
 * @param {string[]} grantIds
 * @returns {Map<string, { code: string, message: string, count: number, first_at: string, last_at: string }[]>}
 */
export function recentProblems(db, grantIds) {
  /** @type {Map<string, any[]>} */
  const byGrant = new Map(grantIds.map((id) => [id, []]));
  if (!grantIds.length) return byGrant;
  const rows = db
    .prepare(
      `SELECT * FROM ai_grant_problems WHERE grant_id IN (${grantIds.map(() => "?").join(", ")}) ORDER BY last_at DESC, id DESC`
    )
    .all(...grantIds);
  for (const row of rows) {
    const list = byGrant.get(row.grant_id);
    if (!list || list.length >= SHOWN_PER_GRANT) continue;
    list.push({
      code: row.code,
      message: problemMessage(row.code, row.detail),
      count: Number(row.count),
      first_at: row.first_at,
      last_at: row.last_at,
    });
  }
  return byGrant;
}

/**
 * Housekeeping, with the other AI purges.
 * @param {any} db
 */
export function purgeOldProblems(db) {
  db.prepare(`DELETE FROM ai_grant_problems WHERE last_at <= ?`).run(new Date(Date.now() - RETENTION_MS).toISOString());
}
