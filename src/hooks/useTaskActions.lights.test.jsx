import React from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toasts = [];
const lit = vi.fn();
vi.mock("@/lib/light-row", () => ({ lightRow: (...args) => lit(...args) }));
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
const milk = { ...plain, id: "m1", title: "Buy milk", due_date: "2027-01-01", tags: ["home"], description: "Oat", priority_id: "h", task_time: "9:00AM", completed_at: "" };

describe("useTaskActions, the newer acts", () => {
  beforeEach(() => { lit.mockClear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2027, 0, 1, 9)); });
  afterEach(() => vi.useRealTimers());

  it("lights a row its Undo brought back", async () => {
    const { actions, task } = setup([plain]);
    await act(async () => actions().moveDate(plain, "2027-03-05"));
    expect(lit).not.toHaveBeenCalled();
    await act(() => last().onUndo());
    expect(task("p1").due_date).toBe("2027-03-01");
    expect(lit).toHaveBeenCalledWith("p1");
  });

  it("lights a deleted task under its new id", async () => {
    const { actions, all } = setup([plain]);
    await act(() => actions().remove(plain));
    await act(() => last().onUndo());
    expect(lit).toHaveBeenCalledWith(all()[0].id);
  });

  it("copies a task as words, with its day and parts", async () => {
    const write = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: write } });
    const { actions } = setup([milk, { id: "b", title: "Carton", status: "done", parent_id: "m1", order: 1 }, { id: "a", title: "Find bag", status: "todo", parent_id: "m1", order: 0 }]);
    await act(() => actions().copyText(milk));
    expect(write).toHaveBeenCalledWith("Buy milk (Fri, Jan 1)\n- Find bag\n- Carton (done)");
    expect(last().label).toBe("Copied");
  });

  it("follows up in a week with the name, tags and details, and can take it back", async () => {
    const { actions, all } = setup([{ ...milk, status: "done" }]);
    await act(() => actions().followUp(milk));
    const next = all().find((t) => t.id !== "m1");
    expect(next).toMatchObject({ title: "Buy milk", tags: ["home"], description: "Oat", priority_id: "h", status: "todo", due_date: "2027-01-08" });
    expect(next.task_time).toBeUndefined();
    expect(last().label).toBe("Follow-up “Buy milk” set for Fri, Jan 8");
    await act(() => last().onUndo());
    expect(all().map((t) => t.id)).toEqual(["m1"]);
  });
});
