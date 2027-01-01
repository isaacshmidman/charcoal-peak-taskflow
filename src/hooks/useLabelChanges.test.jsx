import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const calls = [];
let failOn = null;
vi.mock("@/api/apiClient", () => {
  const store = (name) => ({
    list: async () => [],
    create: async (data) => { calls.push([name, "create", data]); return { id: "new-1", ...data }; },
    update: async (id, data) => {
      if (id === failOn) throw Object.assign(new Error("busy"), { status: 429 });
      calls.push([name, "update", id, data]);
    },
    delete: async (id) => { calls.push([name, "delete", id]); },
  });
  return {
    apiClient: {
      entities: new Proxy({}, { get: (_, name) => store(name) }),
      homeLayout: { get: async () => null, set: async () => null },
    },
  };
});

const { swapTag, useLabelChanges } = await import("./useLabelChanges");

let client;
const setup = () => {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["tasks"], [{ id: "t1", tags: ["work", "home"] }, { id: "t2", tags: ["home"] }]);
  client.setQueryData(["notes"], [{ id: "n1", tags: ["home"] }]);
  client.setQueryData(["savedTags"], [
    { id: "g1", name: "work", expedition_json: "" },
    { id: "g2", name: "home", expedition_json: "{\"v\":1}" },
  ]);
  const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useLabelChanges(), { wrapper }).result;
};
const tags = () => client.getQueryData(["tasks"]).map((task) => task.tags);
const names = () => client.getQueryData(["savedTags"]).map((tag) => tag.name).sort();

beforeEach(() => { calls.length = 0; failOn = null; window.localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());

describe("useLabelChanges", () => {
  it("swaps a tag without ever wearing one twice", () => {
    expect(swapTag(["a", "b"], "a", "b")).toEqual(["b"]);
    expect(swapTag(["a", "b"], "a", null)).toEqual(["b"]);
  });

  it("merges one tag into another, keeps its expedition, and one Undo puts it all back", async () => {
    const changes = setup();
    let done;
    await act(async () => { done = await changes.current.renameTag("home", "work"); });
    expect(done).toMatchObject({ tasks: 2, notes: 1 });
    expect(tags()).toEqual([["work"], ["work"]]);
    expect(names()).toEqual(["work"]);
    expect(client.getQueryData(["savedTags"])[0].expedition_json).toBe("{\"v\":1}");

    await act(async () => { await done.undo(); });
    expect(tags()).toEqual([["work", "home"], ["home"]]);
    expect(names()).toEqual(["home", "work"]);
    expect(calls).toContainEqual(["SavedTag", "create", { name: "home", expedition_json: "{\"v\":1}" }]);
  });

  it("leaves the old tag listed when a rename stops part way, so it can be run again", async () => {
    const changes = setup();
    failOn = "t2";
    await act(async () => { await expect(changes.current.renameTag("home", "house")).rejects.toThrow(); });
    expect(names()).toEqual(["home", "work"]);
    failOn = null;
    await act(async () => { await changes.current.renameTag("home", "house"); });
    expect(tags()).toEqual([["work", "house"], ["house"]]);
    expect(names()).toEqual(["house", "work"]);
  });

  it("deletes a tag from tasks and notes, and Undo gives it back", async () => {
    const changes = setup();
    let done;
    await act(async () => { done = await changes.current.deleteTag("home"); });
    expect(tags()).toEqual([["work"], []]);
    expect(names()).toEqual(["work"]);
    await act(async () => { await done.undo(); });
    expect(tags()).toEqual([["work", "home"], ["home"]]);
    expect(names()).toEqual(["home", "work"]);
  });
});
