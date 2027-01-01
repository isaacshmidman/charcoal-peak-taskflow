// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const made = vi.hoisted(() => ({ created: [], deleted: [], undone: [], toasts: [] }));
vi.mock("@/api/apiClient", () => ({ apiClient: { entities: new Proxy({}, { get: () => ({ list: async () => [] }) }) } }));
vi.mock("@/hooks/useOfflineEntityMutation", () => ({ useOfflineEntityMutation: () => ({ create: async (data) => { made.created.push(data.name); } }) }));
vi.mock("@/hooks/useLabelChanges", () => ({
  WEARERS: { tasks: { queryKey: ["tasks"], queryFn: async () => [] }, notes: { queryKey: ["notes"], queryFn: async () => [] } },
  useLabelChanges: () => ({ deleteTag: async (name) => { made.deleted.push(name); return { undo: async () => { made.undone.push(name); } }; } }),
}));
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (toast) => made.toasts.push(toast) }));

const { default: TagsSection } = await import("./TagsSection");

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));

const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["savedTags"], ["worn", "ant", "bee", "cow"].map((name, i) => ({ id: `${i}`, name })));
  client.setQueryData(["tasks"], [{ id: "t1", tags: ["worn"] }]);
  client.setQueryData(["notes"], []);
  render(<QueryClientProvider client={client}><MemoryRouter><TagsSection /></MemoryRouter></QueryClientProvider>);
};

describe("tags in Settings", () => {
  it("removes the unused ones together, and Undo brings each back", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Remove 3 unused tags" }));
    await settle();
    expect(made.deleted).toEqual(["ant", "bee", "cow"]);
    expect(made.toasts.at(-1).label).toBe("3 unused tags removed");
    await act(async () => { await made.toasts.at(-1).onUndo(); });
    expect(made.undone).toEqual(["cow", "bee", "ant"]);
  });

  it("says what wears each, leaving out a zero", () => {
    show();
    expect(screen.getByTestId("tag-row-worn").textContent).toBe("worn1 open");
    expect(screen.getByTestId("tag-row-ant").textContent).toBe("antNot used");
  });

  it("the New tag line stays ready for the next", async () => {
    show();
    const line = screen.getByRole("textbox", { name: "New tag" });
    for (const name of ["yak", "ox"]) {
      fireEvent.change(line, { target: { value: name } });
      fireEvent.keyDown(line, { key: "Enter" });
      await settle();
      expect(line.value).toBe("");
      expect(document.activeElement).toBe(line);
    }
    expect(made.created).toEqual(["yak", "ox"]);
  });
});
