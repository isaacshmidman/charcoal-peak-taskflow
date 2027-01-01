// @ts-nocheck
import { describe, expect, it } from "vitest";
import { sayWhen } from "@/lib/schedule-words";

const slot = (start, end, text = "") => ({ id: `${start}`, start, end, text });

describe("when a schedule is, in a few words", () => {
  it("is from the first thing written in it to the last, with its day if set", () => {
    const slots = [slot(480, 540), slot(540, 600, "Tea"), slot(600, 660, "Walk"), slot(660, 720)];
    expect(sayWhen({ slots, date: "2026-12-14" })).toBe("Mon, 9 to 11 AM");
    expect(sayWhen({ slots })).toBe("9 to 11 AM");
  });

  it("says both halves when they differ, and the whole of an empty day", () => {
    expect(sayWhen({ slots: [slot(690, 780, "Lunch")] })).toBe("11:30 AM to 1 PM");
    expect(sayWhen({ slots: [slot(0, 720), slot(720, 1440)] })).toBe("All day");
  });

  it("names the days of one that runs past midnight", () => {
    expect(sayWhen({ slots: [slot(1260, 1560, "Night bus")] })).toBe("Day 1 9 PM to Day 2 2 AM");
    expect(sayWhen({ slots: [slot(1260, 1560, "Night bus")], date: "2026-12-14" })).toBe("Mon 9 PM to Tue 2 AM");
  });
});
