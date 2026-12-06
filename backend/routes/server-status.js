// @ts-check
/**
 * @file GET /api/apps/:appId/server-status — the backups and how fast the
 * server answers, for the row in Settings that only an admin sees
 * (src/components/settings/ServerSection.jsx).
 *
 * Both used to be only lines in the log. A backup that stopped being made
 * three weeks ago should be seen without opening a terminal.
 *
 * Reads only. There is deliberately no route that makes or restores a
 * backup: a restore stays a deliberate act at the terminal
 * (docs/backups.md).
 */
import { HttpError, sendJson } from "../http.js";
import { requireAuthenticatedUser } from "../auth.js";
import { backupStatus } from "../backup.js";

/**
 * @param {import("node:http").IncomingMessage} request
 * @param {import("node:http").ServerResponse} response
 * @param {{ config: any, db: any, segments: string[], timings?: { numbers: () => any } }} ctx
 * @returns {Promise<boolean>}
 */
export async function handleServerStatusRoute(request, response, { config, db, segments, timings }) {
  if (segments[0] !== "api" || segments[1] !== "apps" || segments[3] !== "server-status" || segments.length !== 4) {
    return false;
  }
  const appId = segments[2];
  if (!appId || appId !== config.appId) return false;
  if (request.method !== "GET") throw new HttpError(405, "Use GET.", "method_not_allowed");

  // From the session, never from anything sent.
  const user = requireAuthenticatedUser(db, config, request, appId);
  if (user.role !== "admin") throw new HttpError(403, "Only the server's admin can see this.", "admin_only");

  sendJson(response, 200, {
    backup: await backupStatus(config),
    timings: timings ? timings.numbers() : null,
  });
  return true;
}
