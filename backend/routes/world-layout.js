// @ts-check
/**
 * @file GET/PUT /api/apps/:appId/world-layout: what a person put where on
 * the mountain (backend/world-layout.js). `layout` is `{ tags, spots }`, or
 * null when they never moved anything. A PUT replaces it;
 * `{ "layout": null }` forgets it. Signed-in only.
 */
import { readJsonBody, sendJson } from "../http.js";
import { requireAuthenticatedUser } from "../auth.js";
import { getWorldLayout, setWorldLayout } from "../world-layout.js";

/**
 * @param {import("node:http").IncomingMessage} request
 * @param {import("node:http").ServerResponse} response
 * @param {{ config: any, db: any, segments: string[] }} ctx
 * @returns {Promise<boolean>}
 */
export async function handleWorldLayoutRoute(request, response, { config, db, segments }) {
  if (segments[0] !== "api" || segments[1] !== "apps" || segments[3] !== "world-layout" || segments.length !== 4) return false;
  const appId = segments[2];
  if (!appId || appId !== config.appId) return false;
  const user = requireAuthenticatedUser(db, config, request, appId);
  const who = { appId, userId: user.id };
  if (request.method === "GET") {
    sendJson(response, 200, { layout: getWorldLayout(db, who) });
    return true;
  }
  if (request.method === "PUT") {
    const body = /** @type {any} */ ((await readJsonBody(request)) || {});
    sendJson(response, 200, { layout: setWorldLayout(db, { ...who, layout: body.layout }) });
    return true;
  }
  sendJson(response, 405, { message: "Method not allowed.", code: "method_not_allowed" });
  return true;
}
