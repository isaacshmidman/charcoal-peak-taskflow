// @ts-nocheck
import { describe, expect, it } from "vitest";
import { describeBackups, describeRehearsal, describeTimings, whenLabel } from "./ServerSection";

const now = new Date(2026, 11, 6, 15, 0);
const at = (days, hour = 3, minute = 12) => new Date(2026, 11, 6 - days, hour, minute).toISOString();
const healthy = { on: true, newest: at(0), count: 14, age_hours: 12, sound: true, problems: [], second_drive: null };

describe("the Server row in Settings", () => {
  it("says when the newest backup was made in this device's time", () => {
    expect(whenLabel(at(0), now)).toMatch(/^Today, /);
    expect(whenLabel(at(1), now)).toMatch(/^Yesterday, /);
    expect(whenLabel(at(9), now)).not.toMatch(/^(Today|Yesterday)/);
  });

  it("is quiet when all is well", () => {
    expect(describeBackups(healthy, now)).toEqual({ text: expect.stringMatching(/^Today, .* · 14 kept$/), trouble: [] });
    expect(describeBackups({ ...healthy, second_drive: { newest: "x", failure: null } }, now).text).toMatch(/· on the second drive$/);
  });

  it("is trouble past 48 hours, a failed check, or a failed second copy, and not before", () => {
    expect(describeBackups({ ...healthy, age_hours: 47.9 }, now).trouble).toEqual([]);
    expect(describeBackups({ ...healthy, age_hours: 49 }, now).trouble).toEqual([expect.stringContaining("No new backup for 2 days")]);
    expect(describeBackups({ ...healthy, sound: false, problems: ["A file is missing: a.jpg"] }, now).trouble).toEqual([
      "The newest backup failed its check: A file is missing: a.jpg",
    ]);
    expect(describeBackups({ ...healthy, second_drive: { newest: null, failure: "x: is the drive connected?" } }, now).trouble).toEqual([
      "The copy to the second drive failed: x: is the drive connected?",
    ]);
  });

  it("an unchecked newest backup (just after a restart) is not trouble", () => {
    expect(describeBackups({ ...healthy, sound: null }, now).trouble).toEqual([]);
  });

  it("says how the last hour went", () => {
    expect(describeTimings({ requests: 1204, p95_ms: 28, slow: 0, failed: 0 })).toBe("1,204 requests, 95% under 28 ms");
    expect(describeTimings({ requests: 1, p95_ms: 4, slow: 1, failed: 2 })).toBe("1 request, 95% under 4 ms · 1 slow · 2 failed");
    expect(describeTimings({ requests: 0 })).toBe("Nothing asked yet");
  });

  it("says how the last weekly rehearsal went, red only when it failed", () => {
    expect(describeRehearsal(null, now)).toEqual({ text: "Not yet: once a week, 02:00–05:00 server time", trouble: [] });
    expect(describeRehearsal({ at: at(1, 2, 0), backup: "b", ok: true, problems: [] }, now)).toEqual({ text: expect.stringMatching(/^Passed, Yesterday, /), trouble: [] });
    const failed = describeRehearsal({ at: at(1, 2, 0), backup: "2026-12-05_03-12-40", ok: false, problems: ["A file is missing: a.jpg"] }, now);
    expect(failed.text).toMatch(/^Failed, Yesterday, /);
    expect(failed.trouble).toEqual([expect.stringContaining("Putting back 2026-12-05_03-12-40 failed: A file is missing: a.jpg")]);
  });
});
