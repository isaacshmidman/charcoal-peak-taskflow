// @ts-nocheck
/* @vitest-environment node */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "../db.js";
import { MAX_PER_GRANT, SHOWN_PER_GRANT, noteProblem, purgeOldProblems, recentProblems } from "./problems.js";
import { ToolError } from "./args.js";
import { runTool } from "./tools.js";

let tempDir = "";
let db;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "ai-problems-test-"));
  db = createDatabase({ appId: "test-app", appName: "Test", dbFile: join(tempDir, "t.sqlite"), deletedTaskRetentionDays: 7 });
});

afterEach(() => {
  db?.close();
  rmSync(tempDir, { recursive: true, force: true });
});

const rows = (grantId) => db.prepare(`SELECT * FROM ai_grant_problems WHERE grant_id = ? ORDER BY id`).all(grantId);

describe("a connection's recent problems", () => {
  it("count the same problem again within ten minutes on one line, and start a new line after", () => {
    noteProblem(db, "g1", "rate_limited");
    noteProblem(db, "g1", "rate_limited");
    expect(rows("g1")).toEqual([expect.objectContaining({ code: "rate_limited", count: 2 })]);

    db.prepare(`UPDATE ai_grant_problems SET last_at = ?`).run(new Date(Date.now() - 11 * 60_000).toISOString());
    noteProblem(db, "g1", "rate_limited");
    expect(rows("g1").map((r) => r.count)).toEqual([2, 1]);

    // A different tool is a different problem.
    noteProblem(db, "g1", "tool_failed", "create_task");
    noteProblem(db, "g1", "tool_failed", "update_task");
    expect(rows("g1")).toHaveLength(4);
  });

  it(`keep the newest ${MAX_PER_GRANT} per connection, show the newest ${SHOWN_PER_GRANT} with a sentence each, and go after 30 days`, () => {
    for (let i = 0; i < MAX_PER_GRANT + 3; i++) noteProblem(db, "g1", "tool_failed", `tool_${i}`);
    noteProblem(db, "g2", "plus_required");
    expect(rows("g1")).toHaveLength(MAX_PER_GRANT);

    const shown = recentProblems(db, ["g1", "g2", "g3"]);
    expect(shown.get("g1")).toHaveLength(SHOWN_PER_GRANT);
    expect(shown.get("g1")[0].message).toContain(`tool_${MAX_PER_GRANT + 2}`);
    expect(shown.get("g2")).toEqual([expect.objectContaining({ code: "plus_required", message: expect.stringContaining("Plus"), count: 1 })]);
    expect(shown.get("g3")).toEqual([]);

    db.prepare(`UPDATE ai_grant_problems SET last_at = ? WHERE grant_id = 'g2'`).run(new Date(Date.now() - 31 * 24 * 3600_000).toISOString());
    purgeOldProblems(db);
    expect(rows("g2")).toEqual([]);
    expect(rows("g1")).toHaveLength(MAX_PER_GRANT);
  });

  it("note a change tried on a read-only connection and a tool that breaks, but not an ordinary refusal", async () => {
    const ctx = { db, config: { appId: "test-app" }, appId: "test-app", user: { id: "u" }, grant: { id: "g1", can_write: 0 }, timeZone: "UTC" };
    await expect(runTool(ctx, "create_task", { title: "x" })).rejects.toBeInstanceOf(ToolError);
    await expect(runTool(ctx, "no_such_tool", {})).rejects.toBeInstanceOf(ToolError);
    expect(rows("g1").map((r) => [r.code, r.detail])).toEqual([["read_only", "create_task"]]);
  });
});
