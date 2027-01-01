import { describe, expect, it } from "vitest";
import { nextLine, repeatLine, timesUntilEnd } from "./repeat-words";

// Tuesday, Dec 15, 2026.
const task = (/** @type {any} */ more) => ({ task_type: "recurring", due_date: "2026-12-15", ...more });

describe("repeatLine", () => {
  it("says the rule, and the next three days under it", () => {
    expect(repeatLine(task({ recurrence: "biweekly" }))).toBe("Every other Tuesday.");
    expect(nextLine(task({ recurrence: "biweekly" }))).toBe("Next: Tue, Dec 29 · Tue, Jan 12 · Tue, Jan 26");
    expect(nextLine(task({ recurrence: "custom_days", recurrence_days: [5, 1] }))).toBe("Next: Fri, Dec 18 · Mon, Dec 21 · Fri, Dec 25");
    expect(nextLine(task({ recurrence: "weekdays", due_date: "2026-12-18" }))).toBe("Next: Mon, Dec 21 · Tue, Dec 22 · Wed, Dec 23");
  });

  it("counts the times when there is an end", () => {
    const ends = task({ recurrence: "weekly", recurrence_end_date: "2027-01-05" });
    expect(timesUntilEnd(ends)).toBe(4);
    expect(repeatLine(ends)).toBe("Every Tuesday. 4 times in all.");
    expect(nextLine({ ...ends, recurrence_end_date: "2026-12-29" })).toBe("Next: Tue, Dec 22 · Tue, Dec 29");
  });

  it("says nothing for a one-off, or without a date", () => {
    expect(repeatLine(task({ recurrence: "weekly", task_type: "one_time" }))).toBe("");
    expect(repeatLine(task({ recurrence: "weekly", due_date: "" }))).toBe("");
  });
});
