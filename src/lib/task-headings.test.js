import { describe, expect, it } from "vitest";
import { headingFor, headingKind, sectionsOf } from "./task-headings";

// Wednesday, Dec 16 2026; weeks start on Sunday.
const today = new Date(2026, 11, 16);
const on = (due_date) => headingFor({ due_date }, today, 0);

describe("headings", () => {
  it("names days from late to later", () => {
    expect([on("2026-12-15"), on("2026-12-16"), on("2026-12-17"), on("2026-12-19"), on("2026-12-20"), on("2026-12-26"), on("2026-12-27"), on("")])
      .toEqual(["Late", "Today", "Tomorrow", "This week", "Next week", "Next week", "Later", "No date"]);
  });

  it("follows what the list is sorted by first", () => {
    expect([headingKind(["date_desc"]), headingKind(["none", "priority_asc"]), headingKind(["tag_az", "date_asc"]), headingKind(["recurrence"])])
      .toEqual(["date", "priority", "tag", null]);
    const tasks = [{ id: "a", priority_id: "p1" }, { id: "b" }, { id: "c", priority_id: "p1" }];
    const sections = sectionsOf(tasks, "priority", { today, weekStartsOn: 0, priorities: [{ id: "p1", name: "High" }] });
    expect(sections.map((s) => [s.label, s.tasks.length])).toEqual([["High", 2], ["No priority", 1]]);
  });

  it("gives a day only to Today, Tomorrow and No date", () => {
    const tasks = ["2026-12-16", "2026-12-17", "2026-12-19", ""].map((due_date, i) => ({ id: String(i), due_date }));
    expect(sectionsOf(tasks, "date", { today, weekStartsOn: 0 }).map((s) => s.day)).toEqual(["2026-12-16", "2026-12-17", undefined, ""]);
  });

  it("joins far headings that hold one task each into Later on, in a short list", () => {
    const list = (days) => days.map((due_date, i) => ({ id: String(i), due_date }));
    const under = (days) => sectionsOf(list(days), "date", { today, weekStartsOn: 0 }).map((s) => [s.label, s.tasks.length]);
    expect(under(["2026-12-16", "2026-12-19", "2026-12-21", "2026-12-30", ""])).toEqual([["Today", 1], ["Later on", 3], ["No date", 1]]);
    // One alone keeps its name, and so does one with more under it.
    expect(under(["2026-12-19"])).toEqual([["This week", 1]]);
    expect(under(["2026-12-19", "2026-12-21", "2026-12-22", "2026-12-30"])).toEqual([["This week", 1], ["Next week", 2], ["Later", 1]]);
    // From twelve on, every heading is its own.
    expect(under([...Array(10).fill("2026-12-16"), "2026-12-19", "2026-12-21"])).toEqual([["Today", 10], ["This week", 1], ["Next week", 1]]);
  });
});
