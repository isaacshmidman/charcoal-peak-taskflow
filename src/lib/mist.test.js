import { describe, expect, it } from "vitest";
import { daysLeft, mistHills } from "./mist.js";

const now = Date.parse("2026-12-16T10:00:00Z");
const inDays = (n) => new Date(now + n * 86_400_000 + 3_600_000).toISOString();

describe("mistHills", () => {
  it("puts what is soonest gone first, a hill to a day for a week, then wider", () => {
    const hills = mistHills(
      [{ id: "a", expires_at: inDays(6) }, { id: "b", expires_at: inDays(1) }, { id: "c", expires_at: inDays(6) }, { id: "d", expires_at: inDays(200) }],
      [{ id: "n", expires_at: inDays(6) }, { id: "o", expires_at: inDays(0) }, { id: "p", expires_at: inDays(20) }],
      now,
      7,
    );
    expect(hills.map((hill) => hill.title)).toEqual(["Last day", "1 day left", "6 days left", "Within a month", "Within a year"]);
    expect(hills[2].tasks.map((t) => t.id)).toEqual(["a", "c"]);
    expect(hills[2].notes.map((n) => n.id)).toEqual(["n"]);
  });

  it("works it out from when it was deleted, for a record that doesn't say", () => {
    expect(daysLeft({ deleted_at: inDays(-2) }, now, 7)).toBe(5);
    expect(daysLeft({ expires_at: inDays(-3) }, now, 7)).toBe(0);
    expect(daysLeft({}, now, 7)).toBe(7);
  });
});
