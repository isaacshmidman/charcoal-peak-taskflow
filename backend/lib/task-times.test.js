import { describe, expect, it } from "vitest";
import { addDaysTo, daysBetween, endsNextDay, taskEnd } from "./task-times.js";

const h = (hours, minutes = 0) => hours * 60 + minutes;

describe("when a task ends", () => {
  it("is after its start, the same day or the next", () => {
    expect(taskEnd(h(9), h(10, 30))).toBe(h(10, 30));
    expect(taskEnd(h(23), h(7))).toBe(h(31));
    expect(taskEnd(h(20), 0)).toBe(h(24));
    expect(endsNextDay(h(23), h(7))).toBe(true);
    expect(endsNextDay(h(9), h(10))).toBe(false);
  });

  it("is an hour on when there's no end, or one that can only be a slip", () => {
    expect(taskEnd(h(9), null)).toBe(h(10));
    expect(taskEnd(h(17), h(16))).toBe(h(18));
    expect(taskEnd(h(17), h(17))).toBe(h(18));
  });
});

it("counts days across months, years and clock changes", () => {
  expect(addDaysTo("2026-12-30", 3)).toBe("2027-01-02");
  expect(addDaysTo("2026-03-01", -1)).toBe("2026-02-28");
  expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
  expect(daysBetween("2026-12-31", "2026-12-30")).toBe(-1);
});
