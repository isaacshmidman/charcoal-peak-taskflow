import { foundPiece, oneSlipIn, searchLine, searchTasks, wasClose } from "./search-tasks";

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

it("forgives one wrong letter only when nothing on the page has the words", () => {
  const list = [
    { id: "a", title: "Keep the receipt" },
    { id: "b", title: "Old recipt", status: "done" },
    { id: "c", title: "Call mum" },
  ];
  // The page shows what is open: the exact match there is done, so the close one comes.
  const open = [list[0], list[2]];
  const found = searchTasks(list, "recipt", open).filter((t) => open.includes(t));
  expect(found.map((t) => t.id)).toEqual(["a"]);
  expect(wasClose(found, list, "recipt")).toBe(true);
  expect(searchTasks(list, "reciept", open).map((t) => t.id)).toEqual(["a", "b"]);
  expect(wasClose([list[0]], list, "reciept")).toBe(true);
  expect(wasClose([list[0]], list, "receipt")).toBe(false);
  // Too short to forgive, and a part of a longer word is not close.
  expect(searchTasks(list, "cal", open).map((t) => t.id)).toEqual(["c"]);
  expect(searchTasks(list, "xum", open)).toEqual([]);
  expect(oneSlipIn("milk", ["a million"])).toBe(false);
});

it("says the count once, and why a task was found", () => {
  expect(searchLine({ words: "xyz", found: 0, all: 9 })).toBe("");
  expect(searchLine({ words: "recipt ", found: 1, all: 9, close: true })).toBe("Close to “recipt”");
  expect(searchLine({ words: "mi", found: 2, all: 9 })).toBe("2 of 9 tasks");
  expect(foundPiece({ title: "Milk run", description: "milk" }, [], "milk")).toBe("");
  expect(foundPiece({ title: "Shop", description: "<p>Two pints of <b>milk</b></p>" }, [], "milk")).toBe("Two pints of milk");
  expect(foundPiece({ title: "Shop" }, [{ title: "Oat milk" }], "milk")).toBe("Oat milk");
});
