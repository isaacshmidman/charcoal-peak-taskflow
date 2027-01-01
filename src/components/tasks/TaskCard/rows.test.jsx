import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import TaskCard from "./index.jsx";
import SubtaskList from "./SubtaskList.jsx";
import { titleParts, readableTitle } from "./titleLinks";
import { pastedLines } from "./pasteLines";
import { rowKey } from "@/lib/row-keys";
import { flaggedPriority } from "@/lib/everyday-priority";
import { hasPassed } from "@/hooks/usePassed";

const priorities = [{ id: "l", name: "Low", order: 1 }, { id: "m", name: "Medium", order: 2 }, { id: "h", name: "High", order: 3 }];
const task = (id, extra = {}) => ({ id, title: id, status: "todo", due_date: "2026-03-28", task_time: "", tags: [], ...extra });
const cards = (list, props = {}) => list.map((t) => (
  <TaskCard key={t.id} task={t} priorities={priorities} onToggleDone={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onUpdate={vi.fn()} {...props} />
));
const button = (name) => screen.getByRole("button", { name });

describe("a task row", () => {
  it("flags only a priority that isn't the everyday one", () => {
    expect(flaggedPriority(priorities, "m")).toBeUndefined();
    expect(flaggedPriority(priorities, "h")?.name).toBe("High");
  });

  it("knows when a time of today has gone", () => {
    const now = new Date(2026, 2, 28, 11, 30);
    expect(hasPassed("2026-03-28", "11:00AM", now)).toBe(true);
    expect(hasPassed("2026-03-28", "14:00", now)).toBe(false);
    expect(hasPassed("2026-03-27", "11:00AM", now)).toBe(false);
  });

  it("shows a web address as its site, opening apart from the task", () => {
    expect(titleParts("Buy milk")).toBeNull();
    expect(readableTitle("Read https://www.example.com/a_(b)/long?x=1, then (see www.other.org).")).toBe("Read example.com, then (see other.org).");
    const onEdit = vi.fn();
    render(<>{cards([task("t", { title: "Read https://www.example.com/long" })], { onEdit })}</>);
    const link = screen.getByRole("link", { name: "example.com" });
    expect(link.getAttribute("target")).toBe("_blank");
    fireEvent.click(link);
    expect(onEdit).not.toHaveBeenCalled();
    fireEvent.click(button("Edit Read example.com"));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("is marked by j, moved by the arrows only once marked, and deleted by Delete", () => {
    const onDelete = vi.fn();
    render(<>{cards([task("one"), task("two")], { onDelete })}</>);
    const rows = [...document.querySelectorAll("[data-row-id]")];

    button("Edit one").focus();
    expect(rowKey("ArrowDown")).toBe(false);
    expect(rowKey("j")).toBe(true);
    expect(rowKey("ArrowDown")).toBe(true);
    expect(document.activeElement).toBe(button("Edit two"));
    expect(rows.map((row) => row.hasAttribute("data-marked"))).toEqual([false, true]);
    expect(rowKey("Delete")).toBe(true);
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "two" }));

    fireEvent.keyDown(document.activeElement, { key: "Tab" });
    expect(document.querySelector("[data-marked]")).toBeNull();
    expect(rowKey("ArrowUp")).toBe(false);
  });
});

describe("the parts of a task", () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());
  const parent = { id: "p", title: "Move house" };
  const part = (id, status = "todo") => ({ id, title: id, status, parent_id: "p" });
  const list = (subtasks, extra = {}) => (
    <SubtaskList
      task={parent} subtasks={subtasks} didSwipeRef={{ current: false }} onToggleDone={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()}
      onEditSubtask={vi.fn()} onReorderSubtasks={vi.fn()} onAddSubtask={vi.fn()} {...extra}
    />
  );
  const order = () => screen.getAllByRole("button", { name: /^Edit / }).map((el) => el.textContent);

  it("names the next part while folded, with its own tick box", () => {
    const onToggleDone = vi.fn();
    render(list([part("Tape", "done"), part("Boxes"), part("Pens")], { onToggleDone }));
    // The count, the box, then the name: the box stays put as names change.
    expect(screen.getByRole("button", { expanded: false }).parentElement.textContent).toBe("Subtasks: 1 of 3, next:Boxes");
    // The folded list is still drawn, inert, so the box asked for is the line's own.
    fireEvent.click(screen.getByTestId("next-part-toggle-p"));
    expect(onToggleDone).toHaveBeenCalledWith(expect.objectContaining({ id: "Boxes" }));
    expect(screen.getByRole("button", { expanded: false })).toBeTruthy();
  });

  it("shows ten open parts and how many more there are", () => {
    render(list([...Array.from({ length: 20 }, (_, i) => part(`p${i + 1}`)), part("old", "done"), part("older", "done")]));
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    expect(order()).toHaveLength(10);
    fireEvent.click(button("12 more"));
    expect(order()).toHaveLength(22);
    fireEvent.click(button("Show fewer"));
    expect(order()).toHaveLength(10);
  });

  it("puts a finished part under the open ones once the ticking has stopped", () => {
    const { rerender } = render(list([part("a"), part("b")]));
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    rerender(list([part("a", "done"), part("b")]));
    expect(order()).toEqual(["a", "b"]);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(order()).toEqual(["b", "a"]);
  });

  it("takes a pasted list a line at a time", () => {
    expect(pastedLines("- Boxes\n\n2. Tape\r\n[x] Pens\n- [ ] Rope\n2026 taxes")).toEqual(["Boxes", "Tape", "Pens", "Rope", "2026 taxes"]);
    const onAddPart = vi.fn();
    render(list([part("a")], { onAddPart }));
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    fireEvent.click(button("Add subtask"));
    fireEvent.paste(screen.getByRole("textbox"), { clipboardData: { getData: () => "Boxes\nTape" } });
    expect(onAddPart).toHaveBeenCalledWith(parent, ["Boxes", "Tape"]);
  });
});
