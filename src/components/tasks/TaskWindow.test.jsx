import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import TaskWindow from "@/components/tasks/TaskWindow";
import { openNewTask, openTask } from "@/lib/task-window";

const opened = vi.fn();
vi.mock("@/components/tasks/useTaskDialogs", () => ({
  useTaskDialogs: () => ({ openNew: (draft) => opened("new", draft), edit: (task) => opened("edit", task.title), dialogs: <p>form</p> }),
}));
vi.mock("@/api/apiClient", () => ({ apiClient: { entities: { Task: { list: async () => [{ id: "t1", title: "Buy milk" }] } } } }));

afterEach(cleanup);

describe("the task window", () => {
  it("answers requests made before it was there, and waits for the list", async () => {
    openTask("t1");
    render(<QueryClientProvider client={new QueryClient()}><TaskWindow /></QueryClientProvider>);
    expect(screen.getByText("form")).toBeTruthy();
    await waitFor(() => expect(opened).toHaveBeenCalledWith("edit", "Buy milk"));
    act(() => openNewTask({ title: "Pack" }));
    expect(opened).toHaveBeenLastCalledWith("new", { title: "Pack" });
  });
});
