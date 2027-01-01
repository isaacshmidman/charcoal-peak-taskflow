import { searchTasks } from "./search-tasks";

const tasks = [
  { id: "a", title: "Pack the kitchen" },
  { id: "a1", parent_id: "a", title: "Wrap the glasses" },
  { id: "b", title: "Call Sam", description: "about the invoice" },
  { id: "c", title: "Water plants", tags: ["home"] },
];

describe("searchTasks", () => {
  it("finds a task by its description and by its parts", () => {
    expect(searchTasks(tasks, "invoice").map((t) => t.id)).toEqual(["b"]);
    expect(searchTasks(tasks, "glasses").map((t) => t.id)).toEqual(["a", "a1"]);
  });

  it("gives everything back for a blank search", () => {
    expect(searchTasks(tasks, "  ")).toBe(tasks);
  });
});
