import { expect, it } from "vitest";
import { compareTasksBy } from "./task-sort";

it("Today's usual order: things with a time first, by the time, then by priority", () => {
  const ctx = { priorityOrderMap: { high: 0, low: 2 } };
  const tasks = [
    { id: "water", priority_id: "high" },
    { id: "late-call", task_time: "4:00PM", priority_id: "high", due_date: "2026-12-16" },
    { id: "read", priority_id: "low" },
    { id: "invoice", task_time: "11:00AM", priority_id: "low", due_date: "2026-12-16" },
  ];
  expect(tasks.sort((a, b) => compareTasksBy(a, b, ["time_asc", "priority_asc"], ctx)).map((t) => t.id))
    .toEqual(["invoice", "late-call", "water", "read"]);
});
