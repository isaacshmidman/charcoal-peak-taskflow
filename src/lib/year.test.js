import { describe, expect, it } from "vitest";
import { yearShape } from "./year.js";

describe("yearShape", () => {
  it("counts what was finished each month, by the day it was finished", () => {
    const { months, finishedOn, dueOn } = yearShape(
      [
        { status: "done", completed_at: "2026-03-04T12:00:00", due_date: "2026-01-02" },
        { status: "done", completed_at: "2026-03-05T12:00:00" },
        { status: "done", completed_at: "2025-03-05T12:00:00" }, // another year
        { status: "done", completed_at: "" }, // no idea when
        { status: "todo", due_date: "2026-12-25" },
        { status: "todo", due_date: "2027-01-01" },
        { status: "todo", due_date: "" },
      ],
      2026,
    );
    expect(months[2]).toBe(2);
    expect(months.reduce((a, b) => a + b, 0)).toBe(2);
    expect([...finishedOn]).toEqual(["2026-03-04", "2026-03-05"]);
    expect([...dueOn]).toEqual(["2026-12-25"]);
  });

  it("counts the open tasks planned in each month, without events", () => {
    const { planned } = yearShape(
      [
        { status: "todo", due_date: "2026-11-02" },
        { status: "todo", due_date: "2026-11-09" },
        { status: "todo", due_date: "2026-11-10", source_kind: "event" },
      ],
      2026,
    );
    expect(planned[10]).toBe(2);
  });
});
