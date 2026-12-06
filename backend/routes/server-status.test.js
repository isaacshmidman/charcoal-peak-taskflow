// @ts-nocheck
/* @vitest-environment node */
/**
 * GET /server-status: the backups and the server's speed, for an admin
 * only (the row in Settings, ServerSection.jsx).
 */
import http from "node:http";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequestHandler } from "../server.js";
import { createDatabase, closeDatabase } from "../db.js";
import { createSession, findOrCreateUserByEmail } from "../auth.js";
import { makeBackup, startBackupLoop } from "../backup.js";
import { log } from "../log.js";

const APP_ID = "test-app";
let tempDir = "";
let server;
let port;
let db;
let config;

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "server-status-test-"));
  config = {
    host: "127.0.0.1", port: 0, appId: APP_ID, appName: "Zephyrly Test", publicAppUrl: "http://127.0.0.1:4173",
    dbFile: join(tempDir, "taskflow.sqlite"), sessionCookieName: "taskflow_test_session", sessionTtlDays: 30,
    deletedTaskRetentionDays: 7, allowAnyPassword: false, googleMode: "disabled", integrationsEnabled: false,
    syncIntervalMs: 60000, notificationPollMs: 60000, backups: true, backupRehearsals: false,
  };
  db = createDatabase(config);
  server = http.createServer(createRequestHandler(config, db));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

/** The first person on a server is its admin; everyone after is not. */
function signIn(email) {
  const user = findOrCreateUserByEmail(db, config, { appId: APP_ID, email });
  const session = createSession(db, config, { headers: {}, socket: {} }, { appId: APP_ID, user });
  return { user, cookie: session.sessionCookie.split(";")[0] };
}

const status = (cookie) =>
  fetch(`http://127.0.0.1:${port}/api/apps/${APP_ID}/server-status`, { headers: cookie ? { Cookie: cookie } : {} });

describe("GET /server-status", () => {
  it("signed out: 401", async () => {
    expect((await status()).status).toBe(401);
  });

  it("someone who isn't the admin: 403, and nothing about the server", async () => {
    signIn("admin@example.com");
    const { user, cookie } = signIn("someone@example.com");
    expect(user.role).toBe("user");
    const res = await status(cookie);
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toMatch(/backup|timings/);
  });

  it("the admin, before any backup: says there is none", async () => {
    const { user, cookie } = signIn("admin@example.com");
    expect(user.role).toBe("admin");
    const res = await status(cookie);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.backup).toEqual({ on: true, newest: null, count: 0, age_hours: null, sound: null, problems: [], second_drive: null, rehearsal: null });
    // This very request isn't counted until it is answered; the ones before it are.
    expect(body.timings).toMatchObject({ slow: 0, failed: 0 });
    expect(typeof body.timings.requests).toBe("number");
  });

  it("the admin, after the daily backup: the newest, how many, how old, and that its check passed", async () => {
    const { cookie } = signIn("admin@example.com");
    await makeBackup(config, { db, now: new Date(Date.now() - 50 * 3_600_000) });
    vi.spyOn(log, "info").mockImplementation(() => {});
    const loop = startBackupLoop(db, config);
    try {
      // The newest is 50 hours old, so the loop makes one and looks it over.
      await loop.runNow();
    } finally {
      loop.stop();
    }
    const { backup } = await (await status(cookie)).json();
    expect(backup).toMatchObject({ count: 2, sound: true, problems: [] });
    expect(backup.age_hours).toBeLessThan(0.1);
    expect(Date.parse(backup.newest)).toBeGreaterThan(Date.now() - 60_000);
  });

  it("names the second drive's newest copy, and why a copy failed", async () => {
    const { cookie } = signIn("admin@example.com");
    const second = join(tempDir, "second-drive");
    const withCopy = { ...config, backupCopyDir: second };
    vi.spyOn(log, "info").mockImplementation(() => {});
    vi.spyOn(log, "error").mockImplementation(() => {});
    const loop = startBackupLoop(db, withCopy);
    try {
      await loop.runNow();
    } finally {
      loop.stop();
    }
    // The route reads the server's own settings: give them the second drive.
    config.backupCopyDir = second;
    let { backup } = await (await status(cookie)).json();
    expect(backup.second_drive).toEqual({ newest: null, failure: expect.stringMatching(/isn't there: is the drive connected/) });

    mkdirSync(second);
    const again = startBackupLoop(db, withCopy);
    try {
      await again.runNow();
    } finally {
      again.stop();
    }
    ({ backup } = await (await status(cookie)).json());
    expect(backup.second_drive).toEqual({ newest: expect.stringMatching(/^\d{4}-\d{2}-\d{2}_/), failure: null });
  });
});
