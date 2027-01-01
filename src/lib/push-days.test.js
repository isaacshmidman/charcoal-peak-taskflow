import { pushDays } from "./push-days";

const toasts = [];
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (toast) => toasts.push(toast) }));

describe("a day or a week later, each from its own day", () => {
  it("moves each and its open subtasks, leaves the dateless, and undoes to exactly what was", async () => {
    const saved = {
      a: { id: "a", due_date: "2027-03-01" },
      b: { id: "b", due_date: "2027-03-31" },
      c: { id: "c", due_date: "" },
      part: { id: "part", parent_id: "a", due_date: "2027-02-28", status: "todo" },
      finished: { id: "finished", parent_id: "a", due_date: "2027-02-20", status: "done" },
    };
    const update = vi.fn(async (id, changes) => Object.assign(saved[id], changes));
    pushDays([saved.a, saved.b, saved.c], Object.values(saved), 1, update);
    expect([saved.a.due_date, saved.b.due_date, saved.c.due_date, saved.part.due_date, saved.finished.due_date])
      .toEqual(["2027-03-02", "2027-04-01", "", "2027-03-01", "2027-02-20"]);
    const toast = toasts.at(-1);
    expect(toast.label).toBe("2 tasks moved a day later. 1 with no date stayed");
    await toast.onUndo();
    expect([saved.a.due_date, saved.b.due_date, saved.part.due_date]).toEqual(["2027-03-01", "2027-03-31", "2027-02-28"]);
    await toast.onRedo();
    expect(saved.b.due_date).toBe("2027-04-01");
  });

  it("says so when none has a date", () => {
    const update = vi.fn();
    pushDays([{ id: "c", due_date: "" }], [], 7, update);
    expect(update).not.toHaveBeenCalled();
    expect(toasts.at(-1).label).toBe("No date to count from. Pick a day instead");
  });
});
