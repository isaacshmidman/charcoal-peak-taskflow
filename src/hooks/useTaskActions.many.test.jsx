import React from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toasts = [];
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (toast) => toasts.push(toast) }));
vi.mock("@/api/apiClient", () => ({
  apiClient: {
    entities: {
      Task: { create: vi.fn(), update: vi.fn(async () => {}), delete: vi.fn(async () => {}) },
      SavedTag: { create: vi.fn(async (data) => ({ ...data, id: "tag-new" })), delete: vi.fn(async () => {}) },
    },
  },
}));
vi.mock("@/lib/offlineCache", async (original) => ({ ...(await original()), isOnline: () => true }));
vi.mock("@/hooks/useDeletedTasks", () => ({ useDeletedTasks: () => ({ recordDeletion: vi.fn(async () => "rec"), permanentlyDelete: vi.fn() }) }));

import { useTaskActions } from "./useTaskActions";

const a = { id: "a", title: "Call", status: "todo", task_type: "one_time", tags: ["work"], due_date: "2027-03-01", task_time: "9:00AM", task_end_time: "9:30AM" };
const b = { id: "b", title: "Post", status: "todo", task_type: "one_time", tags: [], due_date: "2027-03-01", task_time: "11:30PM", task_end_time: "" };
const weekly = { id: "w", title: "Water", status: "todo", task_type: "recurring", recurrence: "weekly", tags: ["errands"], due_date: "2027-03-01" };

function setup(tasks) {
  toasts.length = 0;
  const client = new QueryClient();
  client.setQueryData(["tasks"], tasks);
  client.setQueryData(["savedTags"], [{ id: "t1", name: "work" }]);
  const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useTaskActions(), { wrapper });
  const task = (id) => /** @type {any[]} */ (client.getQueryData(["tasks"])).find((t) => t.id === id);
  const tags = () => /** @type {any[]} */ (client.getQueryData(["savedTags"])).map((t) => t.name);
  return { actions: () => result.current, task, tags };
}
const last = () => toasts[toasts.length - 1];

describe("acting on several", () => {
  it("adds a tag to each that hasn't it, remembers it, and one Undo takes both back", async () => {
    const { actions, task, tags } = setup([a, b, weekly]);
    await act(async () => actions().many.tag([a, b, weekly], "errands"));
    expect([task("a").tags, task("b").tags, task("w").tags]).toEqual([["work", "errands"], ["errands"], ["errands"]]);
    expect(tags()).toContain("errands");
    expect(last().label).toBe("Tagged 2 tasks “errands”");
    await act(() => last().onUndo());
    expect([task("a").tags, task("b").tags]).toEqual([["work"], []]);
    expect(tags()).toEqual(["work"]);
  });

  it("pushes times an hour on, leaving what would pass midnight", async () => {
    const { actions, task } = setup([a, b]);
    await act(async () => actions().many.later([a, b]));
    expect([task("a").task_time, task("a").task_end_time, task("b").task_time]).toEqual(["10:00AM", "10:30AM", "11:30PM"]);
    expect(last().label).toBe("1 task moved an hour later. 1 stayed, an hour on would pass midnight");
    await act(() => last().onUndo());
    expect([task("a").task_time, task("a").task_end_time]).toEqual(["9:00AM", "9:30AM"]);
  });

  it("gives a dropped row its time, as long as before, with Undo", async () => {
    const { actions, task } = setup([a]);
    await act(async () => actions().setTime(a, "2027-03-02", 14 * 60 + 15));
    expect(task("a")).toMatchObject({ due_date: "2027-03-02", task_time: "2:15PM", task_end_time: "2:45PM" });
    await act(() => last().onUndo());
    expect(task("a")).toMatchObject({ due_date: "2027-03-01", task_time: "9:00AM", task_end_time: "9:30AM" });
  });

  it("says when some of those deleted repeat", async () => {
    const { actions } = setup([a, weekly]);
    await act(() => actions().many.remove([a, weekly]));
    expect(last().label).toBe("2 tasks deleted. 1 repeats, so its whole series went");
  });
});
