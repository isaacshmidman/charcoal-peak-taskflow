// @ts-nocheck
/* @vitest-environment node */
/**
 * Backups (backup.js) and the rehearsal of putting one back
 * (backup-rehearsal.js), on a database and files made for the test.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "./db.js";
import { promises as fsp } from "node:fs";
import { log } from "./log.js";
import { backupStatus, backupsRoot, checkBackup, copyBackupTo, describeBackup, listBackups, makeBackup, readLastRehearsal, startBackupLoop } from "./backup.js";
import { rehearseRestore } from "./backup-rehearsal.js";

const APP = "test-app";
let tempDir = "";
let db;
let config;
const iso = () => new Date().toISOString();

function addTask(id, userId = "user_1") {
  db.prepare(
    `INSERT INTO tasks (id, app_id, title, status, task_type, recurrence, recurrence_days_json, due_date, tags_json, created_date, updated_date, created_by_id, created_by)
     VALUES (?, ?, 'A task', 'todo', 'one_time', 'none', '[]', '2026-11-20', '[]', ?, ?, ?, ?)`
  ).run(id, APP, iso(), iso(), userId, userId === "user_1" ? "someone@example.com" : "other@example.com");
}

function addFile(id, taskId, contents, { thumb = false } = {}) {
  const relPath = join(APP, "user_1", taskId, `${id}_photo.jpg`);
  const abs = join(tempDir, "attachments", relPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, contents);
  if (thumb) writeFileSync(`${abs}.thumb.webp`, "thumb");
  db.prepare(
    `INSERT INTO task_attachments (id, app_id, user_id, task_id, filename, mime_type, size_bytes, storage_path, thumb_path, is_image, created_date)
     VALUES (?, ?, 'user_1', ?, 'photo.jpg', 'image/jpeg', ?, ?, ?, 1, ?)`
  ).run(id, APP, taskId, Buffer.byteLength(contents), relPath, thumb ? `${relPath}.thumb.webp` : null, iso());
  return { relPath, abs };
}

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "zephyrly-backup-"));
  config = {
    host: "127.0.0.1", port: 0, appId: APP, appName: "Zephyrly Test", publicAppUrl: "http://127.0.0.1:4173",
    dbFile: join(tempDir, "taskflow.sqlite"), sessionCookieName: "s", sessionTtlDays: 30, deletedTaskRetentionDays: 7,
    allowAnyPassword: false, googleMode: "disabled", integrationsEnabled: false, syncIntervalMs: 60000,
    // Only the tests about it rehearse: otherwise one run between 02:00
    // and 05:00 would.
    backupRehearsals: false,
  };
  db = createDatabase(config);
  db.prepare(`INSERT INTO users (id, app_id, email, role, auth_provider, created_date, updated_date) VALUES ('user_1', ?, 'someone@example.com', 'admin', 'local', ?, ?)`).run(APP, iso(), iso());
  db.prepare(`INSERT INTO users (id, app_id, email, role, auth_provider, created_date, updated_date) VALUES ('user_2', ?, 'other@example.com', 'user', 'local', ?, ?)`).run(APP, iso(), iso());
});

afterEach(() => {
  try { db?.close(); } catch { /* closed in the test */ }
  rmSync(tempDir, { recursive: true, force: true });
});

describe("making a backup", () => {
  it("holds the database as it was and every file it refers to, and says what is in it", async () => {
    addTask("task_1");
    addTask("task_2");
    addTask("task_3", "user_2");
    const file = addFile("att_1", "task_1", "the photo's bytes", { thumb: true });
    // A file on disk the database knows nothing of is not part of the data.
    writeFileSync(join(tempDir, "attachments", "stray.bin"), "stray");

    const made = await makeBackup(config, { db, now: new Date("2026-11-15T03:12:40Z") });

    expect(made.name).toBe("2026-11-15_03-12-40");
    expect(made.folder).toBe(join(tempDir, "backups", "2026-11-15_03-12-40"));
    expect(made.manifest.tables).toMatchObject({ users: 2, tasks: 3, task_attachments: 1 });
    expect(made.manifest.files).toMatchObject({ count: 2, missing_count: 0 });
    expect(made.manifest.database.integrity).toBe("ok");
    expect(describeBackup(made.manifest)).toMatch(/^2 people, 3 tasks, 0 notes, 2 files, /);
    expect(readFileSync(join(made.folder, "attachments", file.relPath), "utf8")).toBe("the photo's bytes");
    expect(existsSync(join(made.folder, "attachments", `${file.relPath}.thumb.webp`))).toBe(true);
    expect(existsSync(join(made.folder, "attachments", "stray.bin"))).toBe(false);

    // What happens on the server afterwards doesn't reach the backup.
    db.prepare(`DELETE FROM tasks`).run();
    unlinkSync(file.abs);
    const kept = new DatabaseSync(join(made.folder, "taskflow.sqlite"), { readOnly: true });
    expect(kept.prepare(`SELECT COUNT(*) AS n FROM tasks`).get().n).toBe(3);
    kept.close();
    expect(readFileSync(join(made.folder, "attachments", file.relPath), "utf8")).toBe("the photo's bytes");
    expect((await checkBackup(made.folder)).ok).toBe(true);
  });

  it("works on a database the server has open, reading it only", async () => {
    addTask("task_1");
    // No connection handed over: the script's way, beside a running server.
    const made = await makeBackup(config, { now: new Date("2026-11-15T03:12:40Z") });
    expect(made.manifest.tables.tasks).toBe(1);
  });

  it("names a file the server had already lost, and still makes the backup", async () => {
    addTask("task_1");
    const file = addFile("att_1", "task_1", "bytes");
    unlinkSync(file.abs);

    const made = await makeBackup(config, { db });
    expect(made.manifest.files).toMatchObject({ count: 0, missing_count: 1, missing: [file.relPath] });
    const checked = await checkBackup(made.folder);
    expect(checked.ok).toBe(false);
    expect(checked.problems).toEqual(["1 file was already missing from the server when this backup was made."]);
  });

  it("keeps the newest few and removes the rest, touching nothing else in the folder", async () => {
    const root = backupsRoot(config);
    mkdirSync(join(root, "my-own-folder"), { recursive: true });
    for (let day = 1; day <= 5; day += 1) {
      await makeBackup(config, { db, keep: 3, now: new Date(`2026-11-0${day}T03:00:00Z`) });
    }
    expect((await listBackups(root)).map((backup) => backup.name)).toEqual(["2026-11-05_03-00-00", "2026-11-04_03-00-00", "2026-11-03_03-00-00"]);
    expect(readdirSync(root).sort()).toEqual(["2026-11-03_03-00-00", "2026-11-04_03-00-00", "2026-11-05_03-00-00", "my-own-folder"]);
  });

  it("a backup cut short is never listed as one, and is cleared away a day later", async () => {
    const root = backupsRoot(config);
    mkdirSync(join(root, "2026-11-01_03-00-00.partial"), { recursive: true });
    writeFileSync(join(root, "2026-11-01_03-00-00.partial", "taskflow.sqlite"), "half");
    expect(await listBackups(root)).toEqual([]);

    await makeBackup(config, { db, now: new Date("2026-11-03T03:00:00Z") });
    expect(readdirSync(root)).toEqual(["2026-11-03_03-00-00"]);
  });

  it("keeps them where the settings say", async () => {
    const elsewhere = join(tempDir, "other-drive");
    const made = await makeBackup({ ...config, backupDir: elsewhere }, { db });
    expect(made.folder.startsWith(elsewhere)).toBe(true);
  });
});

describe("looking a backup over", () => {
  it("says what is wrong with one that was damaged afterwards", async () => {
    addTask("task_1");
    const file = addFile("att_1", "task_1", "the photo's bytes");
    const made = await makeBackup(config, { db });

    writeFileSync(join(made.folder, "attachments", file.relPath), "cut");
    let checked = await checkBackup(made.folder);
    expect(checked.ok).toBe(false);
    expect(checked.problems[0]).toContain("wrong size");

    unlinkSync(join(made.folder, "attachments", file.relPath));
    checked = await checkBackup(made.folder);
    expect(checked.problems).toEqual([`A file is missing: ${file.relPath}`]);

    const damaged = new DatabaseSync(join(made.folder, "taskflow.sqlite"));
    damaged.exec(`DELETE FROM tasks`);
    damaged.close();
    checked = await checkBackup(made.folder);
    expect(checked.problems).toContain("Table tasks holds 0; the manifest says 1.");
  });

  it("a folder that isn't a finished backup is said to be that", async () => {
    mkdirSync(join(tempDir, "backups", "nothing-here"), { recursive: true });
    const checked = await checkBackup(join(tempDir, "backups", "nothing-here"));
    expect(checked.ok).toBe(false);
    expect(checked.problems[0]).toContain("no readable manifest.json");
  });
});

describe("the daily backup", () => {
  it("makes one when there is none or the newest is over a day old, and not otherwise", async () => {
    addTask("task_1");
    const loop = startBackupLoop(db, { ...config, backups: true });
    try {
      await loop.runNow();
      const root = backupsRoot(config);
      expect(await listBackups(root)).toHaveLength(1);
      // The newest is fresh: nothing to do.
      await loop.runNow();
      expect(await listBackups(root)).toHaveLength(1);
    } finally {
      loop.stop();
    }
  });
});

describe("a second copy, on another drive", () => {
  const second = () => join(tempDir, "second-drive");

  it("copies a finished backup whole, as real files, and checks the copy", async () => {
    addTask("task_1");
    const file = addFile("att_1", "task_1", "the photo's bytes", { thumb: true });
    const made = await makeBackup(config, { db, now: new Date("2026-11-15T03:12:40Z") });
    mkdirSync(second());

    const copied = await copyBackupTo(made.folder, second());
    expect(copied).toMatchObject({ name: "2026-11-15_03-12-40", already: false });
    expect(readdirSync(second())).toEqual(["2026-11-15_03-12-40"]);
    expect((await checkBackup(copied.folder)).ok).toBe(true);
    const copy = join(copied.folder, "attachments", file.relPath);
    expect(readFileSync(copy, "utf8")).toBe("the photo's bytes");
    // Its own file, not a second name for the first backup's (which is
    // itself a second name for the server's file).
    expect(statSync(copy).ino).not.toBe(statSync(join(made.folder, "attachments", file.relPath)).ino);
    expect(statSync(copy).nlink).toBe(1);

    // Asked again, it is already there.
    expect((await copyBackupTo(made.folder, second())).already).toBe(true);
  });

  it("refuses a second folder that isn't there, instead of making one on the main disk", async () => {
    const made = await makeBackup(config, { db });
    await expect(copyBackupTo(made.folder, second())).rejects.toThrow(/isn't there: is the drive connected/);
    expect(existsSync(second())).toBe(false);
  });

  it("a copy that can't be finished (a full drive) leaves nothing that looks like a backup", async () => {
    const made = await makeBackup(config, { db, now: new Date("2026-11-15T03:12:40Z") });
    mkdirSync(second());
    const full = Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
    vi.spyOn(fsp, "cp").mockImplementationOnce(async (from, to) => {
      mkdirSync(to, { recursive: true });
      writeFileSync(join(to, "taskflow.sqlite"), "half");
      throw full;
    });
    await expect(copyBackupTo(made.folder, second())).rejects.toThrow(/ENOSPC/);
    expect(readdirSync(second())).toEqual([]);
    vi.restoreAllMocks();
  });

  it("a copy spoiled on the way fails its check and is not kept", async () => {
    addTask("task_1");
    const file = addFile("att_1", "task_1", "the photo's bytes");
    const made = await makeBackup(config, { db, now: new Date("2026-11-15T03:12:40Z") });
    mkdirSync(second());
    const realCp = fsp.cp.bind(fsp);
    vi.spyOn(fsp, "cp").mockImplementationOnce(async (from, to, options) => {
      await realCp(from, to, options);
      writeFileSync(join(to, "attachments", file.relPath), "short");
    });
    await expect(copyBackupTo(made.folder, second())).rejects.toThrow(/failed its check: A file is the wrong size/);
    expect(readdirSync(second())).toEqual([]);
    vi.restoreAllMocks();
  });

  it("the daily backup copies each new one there and keeps the last few", async () => {
    mkdirSync(second());
    // Three old copies already there; keep 2.
    for (let day = 1; day <= 3; day += 1) {
      const old = await makeBackup(config, { db, now: new Date(`2026-11-0${day}T03:00:00Z`) });
      await copyBackupTo(old.folder, second());
    }
    const info = vi.spyOn(log, "info").mockImplementation(() => {});
    const loop = startBackupLoop(db, { ...config, backups: true, backupCopyDir: second(), backupCopyKeep: 2 });
    try {
      await loop.runNow();
      const [newest] = await listBackups(backupsRoot(config));
      expect((await listBackups(second())).map((backup) => backup.name)).toEqual([newest.name, "2026-11-03_03-00-00"]);
      expect(info.mock.calls.map((call) => call.join(" "))).toEqual([
        expect.stringMatching(/^\[backup\] made /),
        `[backup] copied ${newest.name} to the second drive · removed 2 old`,
      ]);
    } finally {
      loop.stop();
      vi.restoreAllMocks();
    }
  });

  it("a missing second drive is said loudly, once, without stopping the first backup; plugged in, it catches up", async () => {
    vi.spyOn(log, "info").mockImplementation(() => {});
    const error = vi.spyOn(log, "error").mockImplementation(() => {});
    const loop = startBackupLoop(db, { ...config, backups: true, backupCopyDir: second() });
    try {
      await loop.runNow();
      const [newest] = await listBackups(backupsRoot(config));
      expect(newest).toBeTruthy();
      expect(error.mock.calls.map((call) => call.join(" "))).toEqual([
        expect.stringMatching(new RegExp(`^\\[backup\\] second copy FAILED for ${newest.name}: The second folder .* isn't there`)),
      ]);
      // The next hourly look: same backup, same reason, no second line.
      await loop.runNow();
      expect(error).toHaveBeenCalledTimes(1);

      mkdirSync(second());
      await loop.runNow();
      expect((await listBackups(second())).map((backup) => backup.name)).toEqual([newest.name]);
    } finally {
      loop.stop();
      vi.restoreAllMocks();
    }
  });
});

describe("rehearsing putting a backup back", () => {
  it("starts the real server on a copy, gets everyone's things from it, and leaves nothing behind", async () => {
    addTask("task_1");
    addTask("task_2");
    addTask("task_3", "user_2");
    addFile("att_1", "task_1", "the photo's bytes");
    const made = await makeBackup(config, { db });
    const before = statSync(join(made.folder, "taskflow.sqlite")).mtimeMs;

    const result = await rehearseRestore(made.folder, config);

    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.did).toEqual([
      expect.stringMatching(/^The backup is whole: 2 people, 3 tasks, 0 notes, 1 file, /),
      "This version of the app opened the database.",
      "The server gave every person their tasks and notes, and a stored file where they have one.",
      "The server on the copy reports healthy.",
    ]);
    // The backup itself was only read, and the copy is gone.
    expect(statSync(join(made.folder, "taskflow.sqlite")).mtimeMs).toBe(before);
    expect(readdirSync(backupsRoot(config))).toEqual([made.name]);
    // The live database got no sessions out of it.
    expect(db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get().n).toBe(0);
  });

  it("fails, saying why, when a stored file in the backup has been swapped", async () => {
    addTask("task_1");
    const file = addFile("att_1", "task_1", "the photo's bytes");
    const made = await makeBackup(config, { db });
    unlinkSync(join(made.folder, "attachments", file.relPath));

    const result = await rehearseRestore(made.folder, config);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("A file is missing");
    expect(readdirSync(backupsRoot(config))).toEqual([made.name]);
  });
});

describe("a rehearsal every week, by itself", () => {
  /** A clock the test moves; starts at 01:00 server time on 1 Dec. */
  const fakeClock = () => {
    let time = new Date(2026, 11, 1, 1, 0).getTime();
    return { now: () => time, pass: (ms) => { time += ms; } };
  };
  const HOUR = 3_600_000;

  it("over eight days of hourly looks, rehearses once a week in the night, not every night or every hour", async () => {
    addTask("task_1");
    vi.spyOn(log, "info").mockImplementation(() => {});
    const clock = fakeClock();
    const rehearsed = [];
    const loop = startBackupLoop(db, { ...config, backups: true, backupRehearsals: true }, {
      now: clock.now,
      rehearse: async (folder) => {
        rehearsed.push({ folder, hour: new Date(clock.now()).getHours() });
        return { ok: true, problems: [], did: [] };
      },
    });
    try {
      for (let hour = 0; hour < 8 * 24; hour += 1) {
        await loop.runNow();
        clock.pass(HOUR);
      }
    } finally {
      loop.stop();
      vi.restoreAllMocks();
    }
    // The first night, and then not again until a week has passed: day 8's
    // night is 7 days and 0 hours later, which is due again.
    expect(rehearsed.map((r) => r.hour)).toEqual([2, 2]);
    expect(new Date(clock.now()).getDate()).toBe(9);
    // It was the newest backup each time.
    const last = await readLastRehearsal(backupsRoot(config));
    expect(rehearsed[1].folder.endsWith(last.backup)).toBe(true);
  });

  it("puts the newest back for real, and says so in the log, in last-rehearsal.json and in Settings", async () => {
    addTask("task_1");
    addFile("att_1", "task_1", "the photo's bytes");
    const info = vi.spyOn(log, "info").mockImplementation(() => {});
    const clock = fakeClock();
    clock.pass(2 * HOUR); // 03:00
    const loop = startBackupLoop(db, { ...config, backups: true, backupRehearsals: true }, { now: clock.now });
    try {
      await loop.runNow();
    } finally {
      loop.stop();
    }
    const [newest] = await listBackups(backupsRoot(config));
    expect(info.mock.calls.map((call) => call.join(" "))).toContain(
      `[backup] rehearsal passed: ${newest.name} put back on a server of its own, which gave everyone their things`
    );
    expect(await readLastRehearsal(backupsRoot(config))).toEqual({ at: new Date(clock.now()).toISOString(), backup: newest.name, ok: true, problems: [] });
    // The file beside the backups is not taken for one, and the rehearsal left nothing else.
    expect(readdirSync(backupsRoot(config)).sort()).toEqual([newest.name, "last-rehearsal.json"]);
    expect((await backupStatus(config)).rehearsal).toMatchObject({ backup: newest.name, ok: true });
    vi.restoreAllMocks();
  });

  it("a failed rehearsal is said loudly with its reasons, and isn't tried again every hour", async () => {
    vi.spyOn(log, "info").mockImplementation(() => {});
    const error = vi.spyOn(log, "error").mockImplementation(() => {});
    const clock = fakeClock();
    clock.pass(2 * HOUR);
    let tries = 0;
    const loop = startBackupLoop(db, { ...config, backups: true, backupRehearsals: true }, {
      now: clock.now,
      rehearse: async () => {
        tries += 1;
        return { ok: false, problems: ["The server gave Someone 2 tasks; the database holds 3."], did: [] };
      },
    });
    try {
      await loop.runNow();
      clock.pass(HOUR);
      await loop.runNow();
    } finally {
      loop.stop();
    }
    expect(tries).toBe(1);
    expect(error.mock.calls.map((call) => call.join(" "))).toEqual([
      expect.stringMatching(/^\[backup\] REHEARSAL FAILED: \S+: The server gave Someone 2 tasks; the database holds 3\.$/),
    ]);
    expect((await readLastRehearsal(backupsRoot(config))).ok).toBe(false);
    vi.restoreAllMocks();
  });

  it("outside 02:00 to 05:00, or turned off, it waits", async () => {
    vi.spyOn(log, "info").mockImplementation(() => {});
    const clock = fakeClock();
    clock.pass(4 * HOUR); // 05:00
    let tries = 0;
    const rehearse = async () => { tries += 1; return { ok: true, problems: [] }; };
    const loop = startBackupLoop(db, { ...config, backups: true, backupRehearsals: true }, { now: clock.now, rehearse });
    const off = startBackupLoop(db, { ...config, backups: true, backupRehearsals: false }, { now: () => clock.now() - 2 * HOUR, rehearse });
    try {
      await loop.runNow();
      await off.runNow();
    } finally {
      loop.stop();
      off.stop();
      vi.restoreAllMocks();
    }
    expect(tries).toBe(0);
  });
});
