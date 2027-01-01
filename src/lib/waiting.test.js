import { beforeEach, describe, expect, it } from "vitest";
import { getOfflineEntityHandle } from "@/lib/offlineEntityRegistry";
import { waitingChanges, waitingCount } from "@/lib/waiting";

beforeEach(() => {
  for (const name of ["Task", "Priority", "SavedTag", "Note", "DeletedTask"]) getOfflineEntityHandle(name).setPending([]);
});

describe("what is waiting to be sent", () => {
  it("names each thing once, whatever was done to it", () => {
    const tasks = getOfflineEntityHandle("Task");
    tasks.queueMutation({ type: "create", data: { title: "Buy milk", _offlineId: "offline_1" } });
    tasks.queueMutation({ type: "update", id: "t2", data: { due_date: "2027-01-02" } });
    tasks.queueMutation({ type: "update", id: "t2", data: { status: "done" } });
    tasks.queueMutation({ type: "delete", id: "t3" });
    getOfflineEntityHandle("DeletedTask").queueMutation({ type: "create", data: { task_id: "t3", title: "Old list" } });
    const list = (key) => (key === "tasks" ? [{ id: "t2", title: "Send it" }] : undefined);
    expect(waitingChanges(list).map(({ did, name }) => `${did}: ${name}`)).toEqual([
      "New task: Buy milk",
      "Changed task: Send it",
      "Deleted task: Old list",
    ]);
    expect(waitingCount()).toBe(3);
  });
});
