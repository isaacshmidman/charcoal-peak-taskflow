import { buildCompletedItems, completedAsText, weeksOfCompleted } from "./completedItems";

describe("buildCompletedItems", () => {
  it("includes only done tasks without a parent_id", () => {
    const items = buildCompletedItems({
      tasks: [
        {
          id: "task-1",
          title: "Ship launch checklist",
          status: "done",
          task_type: "one_time",
          completed_at: "2026-03-29T10:00:00.000Z",
          priority_id: "priority-2",
        },
        {
          id: "task-2",
          title: "Recurring snapshot",
          status: "done",
          task_type: "one_time",
          completed_at: "2026-03-29T11:00:00.000Z",
          priority_id: "priority-1",
          tags: ["Work"],
        },
        {
          id: "task-3",
          title: "Active task",
          status: "todo",
          task_type: "one_time",
        },
        {
          id: "subtask-1",
          title: "Subtask",
          status: "done",
          task_type: "one_time",
          parent_id: "task-1",
        },
      ],
      sorts: ["date_desc"],
    });

    expect(items.map((item) => item.id)).toEqual([
      "task:task-2",
      "task:task-1",
    ]);
  });

  it("filters across titles and tags", () => {
    const items = buildCompletedItems({
      tasks: [
        {
          id: "task-1",
          title: "Daily standup",
          status: "done",
          task_type: "one_time",
          completed_at: "2026-03-29T11:00:00.000Z",
          tags: ["Work"],
        },
        {
          id: "task-2",
          title: "Unrelated task",
          status: "done",
          task_type: "one_time",
          completed_at: "2026-03-29T12:00:00.000Z",
          tags: [],
        },
      ],
      search: "work",
    });

    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Daily standup");
  });
});

describe("weeks of finished things", () => {
  const done = (id, completed_at) => ({ id, title: id, status: "done", completed_at });
  const items = buildCompletedItems({
    tasks: [done("tue", "2026-12-15T10:00:00"), done("mon", "2026-12-14T10:00:00"), done("lastweek", "2026-12-08T10:00:00"), done("april", "2026-04-02T10:00:00"), done("old", "2025-04-02T10:00:00")],
  });

  it("divides this week and last by day, and what is older by month", () => {
    const weeks = weeksOfCompleted(items, { today: new Date("2026-12-16T00:00:00"), weekStartsOn: 0 });
    expect(weeks.this.map((g) => g.title)).toEqual(["Tuesday", "Monday"]);
    expect(weeks.last.map((g) => g.title)).toEqual(["Tuesday"]);
    expect(weeks.before.map((g) => g.title)).toEqual(["April", "April 2025"]);
    expect(completedAsText(weeks.this)).toBe("Tuesday, Dec 15\n- tue\n\nMonday, Dec 14\n- mon");
  });
});
