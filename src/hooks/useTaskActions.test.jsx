import React from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toasts = [];
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (toast) => toasts.push(toast) }));

let made = 0;
vi.mock("@/api/apiClient", () => ({
  apiClient: {
    entities: {
      Task: {
        create: vi.fn(async (data) => ({ ...data, id: `new-${++made}` })),
        update: vi.fn(async () => {}),
        delete: vi.fn(async () => {}),
      },
    },
  },
}));
vi.mock("@/lib/offlineCache", () => ({ isOnline: () => true }));
vi.mock("@/lib/offlineEntityRegistry", () => ({ TaskOffline: { queueMutation: vi.fn(), dequeueCreate: vi.fn(), updateQueuedCreate: vi.fn() },
  // Saved tags, for many.tag (hooks/useKeepTags.js).
  getOfflineEntityHandle: () => ({ def: { cacheKey: "savedTags" } }),
}));
vi.mock("@/hooks/useDeletedTasks", () => ({ useDeletedTasks: () => ({ recordDeletion: vi.fn(async () => "rec"), permanentlyDelete: vi.fn() }) }));

import { useTaskActions } from "./useTaskActions";

const series = {
  id: "s1", title: "Water plants", status: "todo", task_type: "recurring", recurrence: "daily",
  due_date: "2027-03-01", task_time: "9:00AM", task_end_time: "10:00AM", reminder: "none", description_json: "{}", completed_at: "",
};
const part = (id, status, parent = "s1") => ({ id, title: id, status, parent_id: parent, task_type: "one_time", completed_at: status === "done" ? "2027-02-28T10:00:00.000Z" : "" });
const plain = { id: "p1", title: "Pack the kitchen", status: "todo", task_type: "one_time", due_date: "2027-03-01", completed_at: "" };

function setup(tasks) {
  toasts.length = 0;
  const client = new QueryClient();
  client.setQueryData(["tasks"], tasks);
  const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useTaskActions(), { wrapper });
  const all = () => /** @type {any[]} */ (client.getQueryData(["tasks"]));
  const task = (id) => all().find((t) => t.id === id);
  return { actions: () => result.current, task, all };
}
const last = () => toasts[toasts.length - 1];
const strip = ({ updated_date, ...task }) => task;

describe("useTaskActions", () => {
  it("undoing a ticked repeating task puts it and its parts back and takes the copy away", async () => {
    const before = [series, part("a", "done"), part("b", "todo")];
    const { actions, all } = setup(before);

    await act(() => actions().toggleDone(series));
    const copy = all().find((t) => t.task_type === "one_time" && !t.parent_id);
    expect(copy).toMatchObject({ status: "done", task_end_time: "10:00AM", reminder: "none", description_json: "{}" });
    expect(last().label).toBe("Done. Next on Tue, Mar 2. 1 part still open");

    await act(() => last().onUndo());
    expect(all().map(strip)).toEqual(before);
  });

  it("offers to finish the whole task with its last open part", async () => {
    const { actions, task } = setup([plain, part("only", "todo", "p1")]);
    await act(() => actions().toggleDone(part("only", "todo", "p1")));
    expect(last().action.label).toBe("Finish “Pack the kitchen” too");
    await act(() => last().action.run());
    expect(task("p1").status).toBe("done");
    expect(last().label).toBe("Done: “Pack the kitchen”");
  });

  it("says a change of date, leaves the same day alone, and takes it back", async () => {
    const { actions, task } = setup([series]);
    await act(async () => actions().update(series, { due_date: "2027-03-01" }));
    expect(toasts).toHaveLength(0);

    await act(async () => actions().update(series, { due_date: "" }));
    expect(last().label).toBe("“Water plants” has no date now. It's in Tasks");
    await act(() => last().onUndo());
    expect(task("s1").due_date).toBe("2027-03-01");

    await act(async () => actions().moveDate(series, "2027-03-05"));
    expect(last().label).toMatch(/and it repeats from there$/);
  });

  it("skips a repeat and takes it back", async () => {
    const { actions, task } = setup([series]);
    await act(() => actions().skip(series));
    expect(task("s1").due_date).toBe("2027-03-02");
    await act(() => last().onUndo());
    expect(task("s1").due_date).toBe("2027-03-01");
  });

  it("acts on several with one Undo", async () => {
    const two = [plain, { ...plain, id: "p2", title: "Two", due_date: "2027-03-02" }];
    const { actions, all } = setup(two);
    await act(() => actions().many.done(two));
    expect(all().every((t) => t.status === "done")).toBe(true);
    expect(last().label).toBe("2 tasks done");
    await act(() => last().onUndo());
    expect(all().map(strip)).toEqual(two);

    await act(async () => actions().many.date(two, ""));
    await act(() => last().onUndo());
    expect(all().map(strip)).toEqual(two);
  });

  it("takes a tick back when the box is pressed again while the row is still there", async () => {
    const { actions, task } = setup([plain]);
    await act(async () => actions().toggleDone(plain));
    expect(task("p1").status).toBe("done");
    // The list still holds the row as it was, so it is this that gets pressed.
    await act(async () => actions().toggleDone(plain));
    expect(task("p1")).toMatchObject({ status: "todo", completed_at: "" });
    expect(last().label).toBe("Open again: “Pack the kitchen”");
  });

  it("moves the dated open parts as far as their task, with one Undo for all", async () => {
    const parts = [
      { ...part("open", "todo", "p1"), due_date: "2027-02-27" },
      part("undated", "todo", "p1"),
      { ...part("done", "done", "p1"), due_date: "2027-02-27" },
    ];
    const { actions, task, all } = setup([plain, ...parts]);
    await act(async () => actions().moveDate(plain, "2027-03-04"));
    expect([task("open").due_date, task("done").due_date, task("undated").due_date]).toEqual(["2027-03-02", "2027-02-27", undefined]);
    expect(last().label).toBe("Moved “Pack the kitchen” to Thu, Mar 4, and 1 part with it");
    await act(() => last().onUndo());
    expect(all().map(strip)).toEqual([plain, ...parts]);
  });

  it("adds a pasted list of parts in order, and one Undo takes them all", async () => {
    const { actions, all } = setup([plain]);
    await act(() => actions().addPart(plain, ["Boxes", "Tape", "Pens"]));
    expect(all().filter((t) => t.parent_id === "p1").map((t) => [t.title, t.order]).sort((a, b) => a[1] - b[1]))
      .toEqual([["Boxes", 0], ["Tape", 1], ["Pens", 2]]);
    expect(last().label).toBe("Added 3 subtasks");
    await act(() => last().onUndo());
    expect(all().map((t) => t.id)).toEqual(["p1"]);
  });

  it("makes a part its own task and takes that back, and copies a task with its parts", async () => {
    const child = { ...part("child", "done", "p1"), due_date: "2027-03-02" };
    const { actions, task, all } = setup([plain, child]);
    await act(async () => actions().makeOwn(child));
    expect(task("child").parent_id).toBe("");
    await act(() => last().onUndo());
    expect(task("child").parent_id).toBe("p1");

    await act(() => actions().copy(plain));
    const twin = all().find((t) => t.title === plain.title && t.id !== "p1");
    expect(twin).toMatchObject({ status: "todo", due_date: "2027-03-01" });
    expect(all().filter((t) => t.parent_id === twin.id)).toMatchObject([{ title: "child", status: "todo" }]);
    await act(() => last().onUndo());
    expect(all().map((t) => t.id).sort()).toEqual(["child", "p1"]);
  });
});
