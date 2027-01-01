import { describe, expect, it } from "vitest";
import { repeatLine, timesUntilEnd } from "./repeat-words";

// Tuesday, Dec 15, 2026.
const task = (/** @type {any} */ more) => ({ task_type: "recurring", due_date: "2026-12-15", ...more });

describe("repeatLine", () => {
  it("says the rule and the next date", () => {
    expect(repeatLine(task({ recurrence: "biweekly" }))).toBe("Every other Tuesday. Next: Tue, Dec 29.");
    expect(repeatLine(task({ recurrence: "monthly" }))).toBe("Every month on the 15th. Next: Fri, Jan 15.");
    expect(repeatLine(task({ recurrence: "custom_days", recurrence_days: [5, 1] }))).toBe("Every Monday and Friday. Next: Fri, Dec 18.");
  });

  it("counts the times when there is an end", () => {
    const ends = task({ recurrence: "weekly", recurrence_end_date: "2027-01-05" });
    expect(timesUntilEnd(ends)).toBe(4);
    expect(repeatLine(ends)).toBe("Every Tuesday. Next: Tue, Dec 22. 4 times in all.");
  });

  it("says nothing for a one-off, or without a date", () => {
    expect(repeatLine(task({ recurrence: "weekly", task_type: "one_time" }))).toBe("");
    expect(repeatLine(task({ recurrence: "weekly", due_date: "" }))).toBe("");
  });
});
