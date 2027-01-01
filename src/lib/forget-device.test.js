// @ts-nocheck
import { beforeEach, describe, expect, it, vi } from "vitest";

const queue = vi.hoisted(() => ({ waiting: 0, files: [] }));
vi.mock("@/api/apiClient", () => ({ apiClient: { notifications: { unsubscribe: vi.fn() } } }));
vi.mock("@/lib/attachmentQueue", () => ({
  count: async () => queue.files.length,
  listAll: async () => [...queue.files],
  remove: async (id) => { queue.files = queue.files.filter((file) => file.id !== id); },
}));
vi.mock("@/lib/offlineCache", () => ({ forgetOfflineCopyInMemory: vi.fn() }));
vi.mock("@/lib/offlineListStore", () => ({ closeListStore: vi.fn() }));
vi.mock("@/lib/waiting", () => ({ waitingCount: () => queue.waiting, changes: (n) => `${n} change${n === 1 ? "" : "s"}` }));

const { forgetThisDevice, unsentWords } = await import("./forget-device");

beforeEach(() => {
  window.localStorage.clear();
  queue.waiting = 0;
  queue.files = [];
});

describe("logging out on purpose", () => {
  it("says how much has not been sent, and nothing when all has", async () => {
    expect(await unsentWords()).toBe("");
    queue.waiting = 1;
    expect(await unsentWords()).toBe("1 change");
    queue.files = [{ id: "f1" }];
    window.localStorage.setItem("zephyrly_note_unsaved:n1", "words");
    expect(await unsentWords()).toBe("3 changes");
  });

  it("takes this person's things and leaves the device's looks and other accounts", async () => {
    const gone = ["taskflow_offline_task::app::a@b.co", "taskflow_pending_task::app::a@b.co", "zephyrly_note_unsaved:n1", "commandPaletteRecents"];
    const kept = ["taskflow_offline_task::app::other@b.co", "pref:clock", "gettingAround"];
    for (const key of [...gone, ...kept]) window.localStorage.setItem(key, "x");
    queue.files = [{ id: "f1" }];
    await forgetThisDevice("A@b.co");
    expect(Object.keys(window.localStorage).sort()).toEqual(kept.sort());
    expect(queue.files).toEqual([]);
  });
});
