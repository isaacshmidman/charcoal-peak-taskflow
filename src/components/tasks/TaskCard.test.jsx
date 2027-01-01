import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import TaskCard from "./TaskCard";
import { rowKey } from "@/lib/row-keys";

const priorities = [
  { id: "priority-1", name: "Medium", order: 1, color: "slate" },
];

const recurringTask = {
  id: "series-1",
  title: "Series task",
  description: "",
  priority_id: "priority-1",
  status: "todo",
  task_type: "recurring",
  recurrence: "daily",
  recurrence_days: [],
  recurrence_end_date: "",
  due_date: "2026-03-28",
  task_time: "",
  tags: [],
  completed_at: "",
};

describe("TaskCard", () => {
  it("clears the optimistic completed state when a recurring task is advanced in place", () => {
    const onToggleDone = vi.fn();
    const noop = vi.fn();
    const commonProps = {
      priorities,
      subtasks: [],
      onToggleDone,
      onEdit: noop,
      onDelete: noop,
      onAddSubtask: noop,
      onUpdate: noop,
      onEditSubtask: noop,
      onReorderSubtasks: noop,
    };

    const { rerender } = render(
      <TaskCard
        task={recurringTask}
        {...commonProps}
      />
    );

    const toggle = screen.getByTestId("task-toggle-series-1");
    fireEvent.click(toggle);

    expect(onToggleDone).toHaveBeenCalledWith(expect.objectContaining({ id: "series-1" }));
    expect(toggle.className).toContain("bg-sun-400");

    rerender(
      <TaskCard
        task={{
          ...recurringTask,
          due_date: "2026-03-29",
          completed_at: "",
          status: "todo",
        }}
        {...commonProps}
      />
    );

    // Tokenize so a `dark:bg-night-sunken` (the legitimate dark-mode
    // equivalent of bg-white/80 on the unchecked checkbox) doesn't trip
    // a substring match. We're asserting the toggle isn't in its filled
    // "checked" state — that state uses the bare `bg-sun-400` class.
    const toggleClassTokens = screen
      .getByTestId("task-toggle-series-1")
      .className.split(/\s+/);
    expect(toggleClassTokens).not.toContain("bg-sun-400");
  });

  it("marks a task that has a description, previewing it on hover", () => {
    const noop = vi.fn();
    const props = {
      priorities, subtasks: [], onToggleDone: noop, onEdit: noop, onDelete: noop,
      onAddSubtask: noop, onUpdate: noop, onEditSubtask: noop, onReorderSubtasks: noop,
    };
    const { rerender } = render(<TaskCard task={recurringTask} {...props} />);
    expect(screen.queryByTestId("task-has-description-series-1")).toBeNull();

    // Calendar imports store HTML; the preview must read as plain text.
    rerender(<TaskCard task={{ ...recurringTask, description: "Join <b>Zoom</b><br>room 4" }} {...props} />);
    expect(screen.getByTestId("task-has-description-series-1").getAttribute("title")).toBe("Join Zoom\nroom 4");

    // Whitespace alone is not a description.
    rerender(<TaskCard task={{ ...recurringTask, description: "  \n " }} {...props} />);
    expect(screen.queryByTestId("task-has-description-series-1")).toBeNull();
  });

  it("opens from anywhere on the row but its controls, and can be picked with Shift", () => {
    const onEdit = vi.fn();
    const onChoose = vi.fn();
    const onDelete = vi.fn();
    render(<TaskCard task={recurringTask} priorities={priorities} onToggleDone={vi.fn()} onEdit={onEdit} onDelete={onDelete} onChoose={onChoose} />);
    const row = document.querySelector("[data-row-id]");

    fireEvent.click(row);
    fireEvent.click(screen.getByRole("button", { name: "Edit Series task" }));
    expect(onEdit).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Delete Series task" }));
    expect(onDelete).toHaveBeenCalledWith(recurringTask);
    expect(onEdit).toHaveBeenCalledTimes(2);

    fireEvent.click(row, { shiftKey: true });
    expect(onChoose).toHaveBeenCalledWith(recurringTask, { range: true });
    expect(onEdit).toHaveBeenCalledTimes(2);

    expect(rowKey("j")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Series task" }));
    rowKey("X");
    expect(onChoose).toHaveBeenCalledTimes(2);
  });

  it("swipes right to finish and left to delete with a finger, and not at all with a mouse", () => {
    const onToggleDone = vi.fn();
    const onDelete = vi.fn();
    render(<TaskCard task={recurringTask} priorities={priorities} onToggleDone={onToggleDone} onEdit={vi.fn()} onDelete={onDelete} />);
    const row = document.querySelector("[data-row-id]");
    const at = (x) => ({ touches: [{ clientX: x, clientY: 10 }] });
    const swipe = (from, to) => {
      fireEvent.touchStart(row, at(from));
      fireEvent.touchMove(row, at(to));
      fireEvent.touchEnd(row);
    };

    fireEvent.mouseDown(row, { button: 0, clientX: 300, clientY: 10 });
    fireEvent.mouseMove(window, { buttons: 1, clientX: 0, clientY: 10 });
    fireEvent.mouseUp(window);
    expect(onDelete).not.toHaveBeenCalled();

    swipe(0, 300);
    expect(onToggleDone).toHaveBeenCalledTimes(1);
    swipe(300, 0);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
