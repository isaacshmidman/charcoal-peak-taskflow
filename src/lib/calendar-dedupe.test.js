import { describe, expect, it } from "vitest";
import { mergeSameEvents } from "./calendar-dedupe.js";

const event = (id, calendar, over = {}) => ({
  id, title: "Sync", due_date: "2026-12-18", task_time: "9:00AM", task_end_time: "9:30AM",
  source_kind: "event", source_provider: "google", source_calendar_id: calendar, source_calendar_name: calendar, ...over,
});

describe("one meeting on two calendars", () => {
  it("is kept once, the copy that can be changed, naming both", () => {
    const merged = mergeSameEvents([event("1", "Team", { source_writable: false }), event("2", "Work", { title: " sync " })]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("2");
    expect(merged[0].also_in).toEqual(["Team", "Work"]);
  });

  it("is left alone when the times differ, it is one calendar, or it is a task", () => {
    const apart = [event("1", "Team"), event("2", "Work", { task_end_time: "10:00AM" })];
    expect(mergeSameEvents(apart)).toBe(apart);
    const twice = [event("1", "Team"), event("2", "Team")];
    expect(mergeSameEvents(twice)).toBe(twice);
    const tasks = [event("1", "Team", { source_kind: "task" }), event("2", "Work", { source_kind: "task" })];
    expect(mergeSameEvents(tasks)).toBe(tasks);
  });
});
