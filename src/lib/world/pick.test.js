import { describe, expect, it } from "vitest";
import { toClimb } from "./pick";

const todayStart = new Date(2026, 11, 25);
const task = (id, extra = {}) => ({ id, title: id, status: "todo", task_type: "one_time", ...extra });
const names = (groups) => groups.map((g) => [g.name, g.tasks.map((t) => t.id)]);

describe("what there is to climb", () => {
  const tasks = [
    task("someday"),
    task("later", { due_date: "2026-12-30" }),
    task("evening", { due_date: "2026-12-25", task_time: "6:00PM" }),
    task("morning", { due_date: "2026-12-25", task_time: "9:00AM", tags: ["Work"] }),
    task("old", { due_date: "2026-12-01" }),
    task("older", { due_date: "2026-11-01" }),
    task("done", { status: "done", due_date: "2026-12-25" }),
    task("part", { parent_id: "old" }),
  ];

  it("is every open task, whatever day it is on, nearest first", () => {
    expect(names(toClimb({ tasks, todayStart }))).toEqual([
      ["Today", ["morning", "evening"]], ["Late", ["old", "older"]], ["Ahead", ["later"]], ["No date", ["someday"]],
    ]);
  });

  it("is found by its title or its tag, and leaves out empty groups", () => {
    expect(names(toClimb({ tasks, todayStart, search: "OLD" }))).toEqual([["Late", ["old", "older"]]]);
    expect(names(toClimb({ tasks, todayStart, search: "work morn" }))).toEqual([["Today", ["morning"]]]);
    expect(toClimb({ tasks, todayStart, search: "nothing like it" })).toEqual([]);
  });
});
