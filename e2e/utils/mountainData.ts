import type { Page } from "@playwright/test";

/** A week with something in it, for the mountain's tests. It is Wednesday the 16th. */
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
export const week = {
  priorities: [{ id: "p", name: "Medium", order: 2, color: "slate" }],
  tasks: [
    task("a", "Send the invoice", { tags: ["work"], task_time: "11:00" }),
    task("b", "Chase the last one", { tags: ["work"], due_date: "2026-12-11" }),
    task("c", "Sweep the path", { tags: ["garden"], status: "done", completed_at: "2026-12-15T12:00:00.000Z" }),
    task("d", "Pack the kitchen", { tags: ["home"], due_date: "2026-12-18" }),
  ],
  savedTags: [
    { id: "1", name: "work", created_date: "2026-01-01T00:00:00Z" },
    { id: "2", name: "garden", created_date: "2026-02-01T00:00:00Z" },
    { id: "3", name: "home", created_date: "2026-03-01T00:00:00Z" },
  ],
  notes: [{ id: "n", title: "Books to find", content: "<p>One</p>", updated_date: "2026-12-14T12:00:00Z", created_date: "2026-12-01T12:00:00Z" }],
};
export const wednesday = (page: Page) => page.clock.setSystemTime(new Date("2026-12-16T10:20:00-05:00"));
