// @ts-nocheck
/* @vitest-environment node */
/**
 * Who is admin (they see Settings → Server), making someone one, and the
 * startup warning when nobody is: a server filled by import has no admin.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "./db.js";
import { findOrCreateUserByEmail } from "./auth.js";
import { listAdmins, setUserRole, upsertImportedUser } from "./store.js";
import { warnIfNoAdmin } from "./server.js";

const APP = "test-app";
let tempDir = "";
let db;
let config;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "zephyrly-admin-"));
  config = { appId: APP, appName: "Zephyrly Test", deletedTaskRetentionDays: 7, dbFile: join(tempDir, "taskflow.sqlite") };
  db = createDatabase(config);
});

afterEach(() => {
  try { db?.close(); } catch { /* closed */ }
  rmSync(tempDir, { recursive: true, force: true });
});

const importSomeone = (email) => upsertImportedUser(db, { appId: APP, email, fullName: "", provider: "import" });
const warnings = () => {
  const lines = [];
  const warned = warnIfNoAdmin(db, config, { warn: (line) => lines.push(line) });
  return { warned, lines };
};

describe("admins", () => {
  it("an imported server has none, and making one takes an email in any case", () => {
    importSomeone("isaac@example.com");
    importSomeone("friend@example.com");
    expect(listAdmins(db, APP)).toEqual([]);

    expect(setUserRole(db, { appId: APP, email: " Isaac@Example.com ", role: "admin" })).toEqual({ email: "isaac@example.com", role: "admin", was: "user" });
    expect(listAdmins(db, APP).map((admin) => admin.email)).toEqual(["isaac@example.com"]);
    expect(setUserRole(db, { appId: APP, email: "nobody@example.com", role: "admin" })).toBeNull();
    expect(() => setUserRole(db, { appId: APP, email: "isaac@example.com", role: "owner" })).toThrow(/admin" or "user/);
  });

  it("importing again never takes admin away", () => {
    importSomeone("isaac@example.com");
    setUserRole(db, { appId: APP, email: "isaac@example.com", role: "admin" });
    importSomeone("isaac@example.com");
    expect(listAdmins(db, APP).map((admin) => admin.email)).toEqual(["isaac@example.com"]);
  });

  it("the first person to sign up is still admin by themselves", () => {
    findOrCreateUserByEmail(db, config, { appId: APP, email: "first@example.com" });
    findOrCreateUserByEmail(db, config, { appId: APP, email: "second@example.com" });
    expect(listAdmins(db, APP).map((admin) => admin.email)).toEqual(["first@example.com"]);
  });
});

describe("the startup warning", () => {
  it("says so, with the command, when people have accounts and none is admin", () => {
    importSomeone("isaac@example.com");
    const { warned, lines } = warnings();
    expect(warned).toBe(true);
    expect(lines).toEqual([expect.stringMatching(/^\[admin\] None of the 1 accounts is an admin.*make-admin\.js you@example\.com$/)]);
  });

  it("is quiet on an empty server (the first sign-up will be admin) and once there is an admin", () => {
    expect(warnings().warned).toBe(false);
    importSomeone("isaac@example.com");
    setUserRole(db, { appId: APP, email: "isaac@example.com", role: "admin" });
    expect(warnings()).toEqual({ warned: false, lines: [] });
  });
});

describe("scripts/make-admin.js", () => {
  const run = (...args) => {
    db.close();
    try {
      return execFileSync(process.execPath, ["backend/scripts/make-admin.js", ...args], {
        env: { ...process.env, TASKFLOW_DB_FILE: config.dbFile, TASKFLOW_APP_ID: APP, NODE_NO_WARNINGS: "1" },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } finally {
      db = createDatabase(config);
    }
  };

  it("lists everyone, makes one admin, says so if already, and can undo", () => {
    importSomeone("isaac@example.com");
    importSomeone("friend@example.com");
    expect(run()).toContain("Nobody is admin.");
    expect(run("isaac@example.com")).toBe("isaac@example.com is now an admin: Settings → Server shows for them at once.\n");
    expect(listAdmins(db, APP).map((admin) => admin.email)).toEqual(["isaac@example.com"]);
    expect(run()).toMatch(/^admin {2}isaac@example\.com$/m);
    expect(run("isaac@example.com")).toBe("isaac@example.com was already an admin.\n");
    expect(run("--undo", "isaac@example.com")).toBe("isaac@example.com is a regular user again.\nNobody is admin now.\n");
  });

  it("an email nobody has fails, saying how to see them all", () => {
    importSomeone("isaac@example.com");
    let failure;
    try {
      run("typo@example.com");
    } catch (error) {
      failure = error;
    }
    expect(failure.status).toBe(1);
    expect(failure.stderr).toContain('No account with the email "typo@example.com"');
  });
});
