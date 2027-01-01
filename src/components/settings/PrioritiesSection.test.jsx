// @ts-nocheck
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const sent = [];
const toasts = [];
vi.mock("@/api/apiClient", () => {
  const store = (name) => ({
    list: async () => (name === "Priority" ? [{ id: "p1", name: "High", color: "red", order: 0 }] : []),
    create: async (data) => { sent.push([name, "create", data]); return { id: data.name === "High" ? "p2" : `p-${data.name}`, ...data }; },
    update: async (id, data) => { sent.push([name, "update", id, data]); },
    delete: async (id) => { sent.push([name, "delete", id]); },
  });
  return { apiClient: { entities: new Proxy({}, { get: (_, name) => store(name) }) } };
});
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (toast) => toasts.push(toast) }));

const { default: PrioritiesSection } = await import("./PrioritiesSection");
const { PriorityOffline } = await import("@/lib/offlineEntityRegistry");

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));
const setOnline = (value) => Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });

async function deleteHigh() {
  sent.length = 0;
  toasts.length = 0;
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false }, mutations: { networkMode: "always" } } });
  client.setQueryData(["priorities"], [{ id: "p1", name: "High", color: "red", order: 0 }]);
  client.setQueryData(["tasks"], [{ id: "t1", priority_id: "p1" }, { id: "t2", priority_id: "p1" }, { id: "t3", priority_id: "" }]);
  client.setQueryData(["notes"], []);
  render(<QueryClientProvider client={client}><PrioritiesSection /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Delete priority High" }));
  await settle();
  return client;
}

afterEach(() => { setOnline(true); window.localStorage.clear(); });

describe("deleting a priority", () => {
  it("says how many tasks had it, and Undo gives it back to them", async () => {
    await deleteHigh();
    expect(toasts[0].label).toBe("“High” deleted, 2 tasks had it");
    await act(async () => { await toasts[0].onUndo(); });
    expect(sent).toContainEqual(["Priority", "create", { name: "High", color: "red", order: 0 }]);
    expect(sent.filter(([name, what]) => name === "Task" && what === "update").map(([, , id, data]) => [id, data.priority_id])).toEqual([["t1", "p2"], ["t2", "p2"]]);
  });

  it("offline, Undo takes the deletion back out of the queue", async () => {
    setOnline(false);
    const client = await deleteHigh();
    expect(PriorityOffline.getPending()).toHaveLength(1);
    await act(async () => { await toasts[0].onUndo(); });
    expect(PriorityOffline.getPending()).toHaveLength(0);
    expect(client.getQueryData(["priorities"]).map((p) => p.id)).toEqual(["p1"]);
    expect(sent).toEqual([]);
  });
});

describe("with no priorities left", () => {
  it("one button brings the usual three back, once each", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(["priorities"], []);
    render(<QueryClientProvider client={client}><PrioritiesSection /></QueryClientProvider>);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Bring back High, Normal and Low" }));
    await settle();
    expect(client.getQueryData(["priorities"]).map((p) => p.name)).toEqual(["High", "Normal", "Low"]);
  });
});
