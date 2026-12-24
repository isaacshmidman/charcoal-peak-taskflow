// @ts-check
import http from "node:http";
import { createReadStream, existsSync, readFile, statSync } from "node:fs";
import { gzip } from "node:zlib";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { backendConfig } from "./config.js";
import { closeDatabase, getDatabase } from "./db.js";
import { HttpError, acceptsGzip, getRequestUrl, publicOrigin, sendError, sendJson } from "./http.js";
import { log } from "./log.js";
import { anyPasswordAllowed, purgeExpiredAuthRecords } from "./auth.js";
import { contentSecurityPolicy, scriptNonce, securityHeaders } from "./security-headers.js";
import { purgeExpiredAiRecords } from "./ai/grants.js";
import { purgeExpiredOAuthRecords } from "./ai/oauth.js";
import { listAdmins, purgeExpiredDeletedTasks } from "./store.js";
import { startSyncLoop } from "./sync.js";
import { createTimings } from "./lib/timings.js";
import { startBackupLoop } from "./backup.js";
import { startNotificationLoop } from "./notifications.js";
import { handleAuthRoute } from "./routes/auth.js";
import { handleIntegrationsRoute } from "./routes/integrations.js";
import { handleNotificationsRoute } from "./routes/notifications.js";
import { handleScheduleDefaultsRoute } from "./routes/schedule-defaults.js";
import { handleHomeLayoutRoute } from "./routes/home-layout.js";
import { handleWorldLayoutRoute } from "./routes/world-layout.js";
import { handleClientErrorsRoute } from "./routes/client-errors.js";
import { handleSessionsRoute } from "./routes/sessions.js";
import { handleBillingRoute } from "./routes/billing.js";
import { handleAttachmentsRoute } from "./routes/attachments.js";
import { handleEntitiesRoute, purgeOldCreateKeys } from "./routes/entities.js";
import { handleExportRoute } from "./routes/export.js";
import { handleRestoreRoute } from "./routes/restore.js";
import { handleAiRoute } from "./routes/ai.js";
import { handleServerStatusRoute } from "./routes/server-status.js";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function parsePath(pathname) {
  return pathname.split("/").filter(Boolean);
}

function getPublicSettings(config) {
  return {
    id: config.appId,
    app_id: config.appId,
    name: config.appName || "Zephyrly",
    auth_providers: {
      // hasGoogleCredentials is computed in config.js from the Google
      // client id + secret env vars; surfaced here so the Login page
      // knows whether to enable the "Sign in with Google" button.
      google: !!config.hasGoogleCredentials,
      // Email/password login is gated by the same flag that actually
      // accepts the request inside loginWithEmailPassword — keeps the
      // login UI honest about what will work.
      email_password: anyPasswordAllowed(config),
    },
    deleted_task_retention_days: config.deletedTaskRetentionDays,
    // For the Terms and Privacy pages (src/pages/Legal.jsx).
    support_email: config.supportEmail || "",
  };
}

function ensureAppId(appId, config) {
  if (!appId || appId !== config.appId) {
    throw new HttpError(404, "Unknown app.", "unknown_app");
  }
}

// Paths that can never be a page of the app: any part that starts with a dot
// (/.env, /.git/config, /a/.hidden), and anything under /@ (/@fs/…, /@vite/…
// belong to Vite's dev server, which a build doesn't have). They have no file
// extension, so each used to fall back to the app's page with a 200 — which a
// vulnerability scanner records as a find, and keeps probing.
//
// This is not a list of what scanners ask for (/wp-admin, /graphql): a path
// with no extension that the server doesn't know is exactly what one of the
// app's own routes looks like, so those must keep getting the page.
// /.well-known/ never comes through here; it is answered before static files.
function canNeverBeAppRoute(pathname) {
  let decoded = pathname;
  try {
    // %2e is a dot and %40 an @, however the request spelled them.
    decoded = decodeURIComponent(pathname);
  } catch {
    // Not valid percent-encoding: judge the path as written.
  }
  const parts = parsePath(decoded);
  if (parts[0]?.startsWith("@")) return true;
  return parts.some((part) => part.startsWith("."));
}

function resolveStaticFile(requestPathname, distRoot) {
  // Nothing in dist/ answers these: not the app's page, and not a file either.
  if (canNeverBeAppRoute(requestPathname)) return null;
  // Strip leading slash; reject any traversal.
  const safe = requestPathname.replace(/^\/+/, "").replace(/\.\.\/?/g, "");
  if (!safe) {
    const indexPath = resolve(distRoot, "index.html");
    return existsSync(indexPath) ? indexPath : null;
  }
  const direct = resolve(distRoot, safe);
  if (!direct.startsWith(distRoot)) return null;
  if (existsSync(direct) && statSync(direct).isFile()) return direct;
  // SPA fallback: routes with no file extension serve index.html.
  if (!extname(safe)) {
    const indexPath = resolve(distRoot, "index.html");
    if (existsSync(indexPath)) return indexPath;
  }
  return null;
}

/**
 * How long a browser may keep a file without asking again. Only a file
 * whose name changes when its contents do can be kept for good.
 * @param {string} filePath
 */
function getCacheControl(filePath) {
  const parts = filePath.split("/");
  const name = parts.pop() || "";
  const folder = parts.pop() || "";
  // The page, the service worker, and the list of the build's files
  // (which the service worker reads to find a new build) are never kept.
  if (/sw\.js$|registerSW\.js$|\.html$|^asset-list\.json$/i.test(name)) {
    return "no-store";
  }
  // The build's own files: each carries a fingerprint of its contents in
  // its name, so a changed file is a new address and the old one can be
  // kept for a year.
  if (folder === "assets") return "public, max-age=31536000, immutable";
  // The typeface keeps one name but almost never changes: a week.
  if (folder === "fonts") return "public, max-age=604800";
  // Everything else keeps its name when it changes (the manifest, the
  // icons, the logo). Kept for a year, a new icon or a changed manifest
  // never reached an installed app. An hour is long enough to save the
  // requests and short enough that a change arrives the same day.
  return "public, max-age=3600";
}

/** File types that shrink when compressed (images and fonts already are). */
const COMPRESSIBLE = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg"]);

/**
 * Compressed copies of the app's own files, made the first time each is
 * asked for. The build is a handful of files that don't change while the
 * server runs; a copy is redone if its file's size or date does.
 * @type {Map<string, { stamp: string, gzipped: Buffer }>}
 */
const compressedFiles = new Map();

/**
 * @param {string} filePath
 * @param {(gzipped: Buffer | null) => void} done  null: send it as it is
 */
function compressedCopy(filePath, done) {
  let stamp = "";
  try {
    const stat = statSync(filePath);
    if (stat.size < 1024) return done(null);
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return done(null);
  }
  const kept = compressedFiles.get(filePath);
  if (kept && kept.stamp === stamp) return done(kept.gzipped);
  readFile(filePath, (readError, contents) => {
    if (readError) return done(null);
    gzip(contents, { level: 9 }, (gzipError, gzipped) => {
      if (gzipError) return done(null);
      compressedFiles.set(filePath, { stamp, gzipped });
      done(gzipped);
    });
  });
}

function serveStaticFile(response, filePath) {
  const ext = extname(filePath).toLowerCase();
  response.setHeader("Content-Type", CONTENT_TYPES[ext] || "application/octet-stream");
  response.setHeader("Cache-Control", getCacheControl(filePath));
  if (ext === ".html") {
    // The app is never meant to be inside another site's frame; the
    // consent page for AI apps especially must not be clickable through one.
    response.setHeader("X-Frame-Options", "DENY");
    // And the page may only run its own scripts, so an injected one can't
    // read the sign-in token (see security-headers.js). The nonce is for the
    // one script Cloudflare adds on the way to the browser.
    response.setHeader("Content-Security-Policy", contentSecurityPolicy(filePath, scriptNonce()));
  }
  if (!COMPRESSIBLE.has(ext) || !acceptsGzip(response.req)) {
    response.writeHead(200);
    createReadStream(filePath).pipe(response);
    return;
  }
  compressedCopy(filePath, (gzipped) => {
    if (response.destroyed || response.writableEnded) return;
    if (!gzipped) {
      response.writeHead(200);
      createReadStream(filePath).pipe(response);
      return;
    }
    response.writeHead(200, { "Content-Encoding": "gzip", "Content-Length": gzipped.length });
    response.end(gzipped);
  });
}

/**
 * Say so at startup when people have accounts but nobody is admin: then
 * nobody sees Settings → Server (backups, speed). It happens when every
 * account came in by import, which never makes an admin.
 */
export function warnIfNoAdmin(db, config, out = log) {
  try {
    const people = Number(/** @type {any} */ (db.prepare("SELECT COUNT(*) AS n FROM users WHERE app_id = ?").get(config.appId))?.n || 0);
    if (people === 0 || listAdmins(db, config.appId).length > 0) return false;
    out.warn(
      `[admin] None of the ${people} accounts is an admin, so nobody sees Settings → Server (backups, speed). Make yours one: docker compose exec taskflow node backend/scripts/make-admin.js you@example.com`
    );
    return true;
  } catch {
    return false;
  }
}

export function createTaskflowServer(config = backendConfig) {
  const db = getDatabase(config);
  const requestHandler = createRequestHandler(config, db);
  const server = http.createServer(requestHandler);
  /** @type {{ stop: () => void } | null} */
  let syncHandle = null;
  /** @type {{ stop: () => void } | null} */
  let notificationHandle = null;
  /** @type {{ stop: () => void } | null} */
  let backupHandle = null;

  return {
    server,
    db,
    requestHandler,
    start() {
      return new Promise((resolveStart) => {
        server.listen(config.port, config.host, () => {
          log.info(`backend listening on http://${config.host}:${config.port}`);
          if (config.allowAnyPassword && !anyPasswordAllowed(config)) {
            log.warn(
              `TASKFLOW_ALLOW_ANY_PASSWORD is set but IGNORED: it only works when the app's address is this machine (${config.publicAppUrl} isn't). Remove it from the server's .env.`
            );
          }
          warnIfNoAdmin(db, config);
          syncHandle = startSyncLoop(db, config);
          // A backup a day (backup.js).
          backupHandle = startBackupLoop(db, config);
          notificationHandle = startNotificationLoop(db, config);
          resolveStart(server);
        });
      });
    },
    stop() {
      return new Promise((resolveStop, reject) => {
        syncHandle?.stop();
        syncHandle = null;
        notificationHandle?.stop();
        notificationHandle = null;
        backupHandle?.stop();
        backupHandle = null;
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          closeDatabase();
          resolveStop(undefined);
        });
      });
    },
  };
}

export function createRequestHandler(config = backendConfig, db = getDatabase(config)) {
  const baseHeaders = securityHeaders(config);
  // How long answers take, in the log (lib/timings.js).
  const timings = createTimings({ slowMs: config.slowRequestMs });
  return async (request, response) => {
    timings.watch(request, response);
    for (const [name, value] of baseHeaders) response.setHeader(name, value);
    // CORS for the app's own origin only. This used to echo back ANY
    // Origin with credentials allowed, i.e. "every website may call this
    // API as the signed-in user". The SameSite=Lax session cookie kept
    // that from being usable, but the header shouldn't have offered it.
    // The app itself is same-origin (the server serves the SPA), so this
    // matters only for a dev setup that points VITE_API_BASE_URL across
    // ports — which is exactly what publicAppUrl names.
    const requestOrigin = request.headers.origin || "";
    // The answer differs by who is asking (CORS) and by whether they can
    // read a compressed one.
    response.setHeader("Vary", "Origin, Accept-Encoding");
    if (requestOrigin && requestOrigin === publicOrigin(config)) {
      response.setHeader("Access-Control-Allow-Origin", requestOrigin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-App-Id, X-Origin-URL, If-None-Match, Idempotency-Key");
      response.setHeader("Access-Control-Expose-Headers", "ETag");
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    }

    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }

    try {
      const requestUrl = getRequestUrl(request);
      const segments = parsePath(requestUrl.pathname);

      const ctx = { config, db, url: requestUrl, segments, timings };
      // OAuth discovery documents live at the site root, and must not fall
      // through to the SPA's index.html.
      if (requestUrl.pathname.startsWith("/.well-known/")) {
        await handleAiRoute(request, response, ctx);
        return;
      }

      // Static assets — anything not under /api hits the dist/ fallback.
      if (!requestUrl.pathname.startsWith("/api")) {
        const staticFile = resolveStaticFile(requestUrl.pathname, config.distRoot || backendConfig.distRoot);
        if (staticFile) {
          serveStaticFile(response, staticFile);
          return;
        }
      }

      // Healthcheck (used by Docker + uptime probes).
      if (requestUrl.pathname === "/health" || requestUrl.pathname === "/api/health") {
        purgeExpiredAuthRecords(db);
        purgeExpiredAiRecords(db);
        purgeExpiredOAuthRecords(db);
        purgeOldCreateKeys(db);
        // Recently deleted runs out on time, with its files, whether or not
        // anyone opens it. Housekeeping: never what decides health.
        try {
          purgeExpiredDeletedTasks(db, config.appId, config);
        } catch (error) {
          log.warn(`[health] Recently deleted purge failed: ${error instanceof Error ? error.message : error}`);
        }
        sendJson(response, 200, { ok: true, app_id: config.appId });
        return;
      }

      // Public settings (unauth — needed before login).
      if (
        request.method === "GET" &&
        segments[0] === "api" &&
        segments[1] === "apps" &&
        segments[2] === "public" &&
        segments[3] === "prod" &&
        segments[4] === "public-settings" &&
        segments[5] === "by-id"
      ) {
        const appId = segments[6];
        ensureAppId(appId, config);
        sendJson(response, 200, getPublicSettings(config));
        return;
      }

      // Per-route dispatch. Each handler returns true if it matched.
      // Order matters: auth first (some routes are unauthenticated),
      // then per-feature handlers under /api/apps/:appId/*.
      // The app reporting that it broke: open to the signed-out too.
      if (await handleClientErrorsRoute(request, response, ctx)) return;
      if (await handleAuthRoute(request, response, ctx)) return;
      if (await handleIntegrationsRoute(request, response, ctx)) return;
      if (await handleNotificationsRoute(request, response, ctx)) return;
      if (await handleScheduleDefaultsRoute(request, response, ctx)) return;
      if (await handleHomeLayoutRoute(request, response, ctx)) return;
      if (await handleWorldLayoutRoute(request, response, ctx)) return;
      if (await handleSessionsRoute(request, response, ctx)) return;
      if (await handleBillingRoute(request, response, ctx)) return;
      if (await handleServerStatusRoute(request, response, ctx)) return;
      // Attachments before entities so /tasks/:id/attachments wins over
      // the generic /tasks/:id PUT/DELETE dispatch in entities.
      if (await handleAttachmentsRoute(request, response, ctx)) return;
      if (await handleExportRoute(request, response, ctx)) return;
      if (await handleRestoreRoute(request, response, ctx)) return;
      if (await handleAiRoute(request, response, ctx)) return;
      if (await handleEntitiesRoute(request, response, ctx)) return;

      throw new HttpError(404, "Route not found.", "not_found");
    } catch (error) {
      sendError(response, error);
    }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const taskflowServer = createTaskflowServer();
  taskflowServer.start();
}
