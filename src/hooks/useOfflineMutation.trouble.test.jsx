import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOfflineMutation } from "@/hooks/useOfflineMutation";

const create = vi.fn();
const update = vi.fn();
const reportSaveTrouble = vi.fn();
const openNewTask = vi.fn();
vi.mock("@/api/apiClient", () => ({ apiClient: { entities: { Task: { create: (...args) => create(...args), update: (...args) => update(...args) }, DeletedTask: {} } } }));
vi.mock("@/lib/save-trouble", () => ({ reportSaveTrouble: (trouble) => reportSaveTrouble(trouble) }));
vi.mock("@/lib/task-window", () => ({ openNewTask: (draft) => openNewTask(draft) }));

function mutations() {
  const client = new QueryClient();
  client.setQueryData(["tasks"], [{ id: "t1", title: "Buy milk" }]);
  const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useOfflineMutation(), { wrapper }).result;
}

const refused = Object.assign(new Error("title is too long."), { status: 400 });

beforeEach(() => { vi.clearAllMocks(); create.mockRejectedValue(refused); update.mockRejectedValue(refused); });

describe("when a task can't be saved", () => {
  it("keeps a new task's words, its parts' too, for Try again", async () => {
    const hook = mutations();
    await act(async () => {
      const made = await hook.current.createTask({ title: "Pack", due_date: "2026-12-18" });
      await hook.current.createTask({ title: "Socks", parent_id: made.id });
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(reportSaveTrouble).toHaveBeenCalledTimes(1);
    const [{ title, retry }] = reportSaveTrouble.mock.calls[0];
    expect(title).toBe("Pack");
    retry();
    expect(openNewTask).toHaveBeenCalledWith({ title: "Pack", due_date: "2026-12-18", subtask_titles: ["Socks"] });
  });

  it("names the task a change was refused for", async () => {
    const hook = mutations();
    await act(() => hook.current.updateTask("t1", { status: "done" }));
    expect(reportSaveTrouble.mock.calls[0][0].title).toBe("Buy milk");
  });
});
