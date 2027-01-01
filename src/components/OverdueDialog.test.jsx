// @ts-nocheck
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import OverdueDialog from "./OverdueDialog";

vi.mock("@/components/sky/Scene", () => ({ Hills: () => null, Journey: () => null, Ridge: () => null, Stars: () => null }));

const tasks = [
  { id: "a", title: "Invoice", due_date: "2026-03-01" },
  { id: "b", title: "Books", due_date: "2026-03-02" },
];

it("ticks all or none, keeps the ticks between openings, and can clear the date", () => {
  const onClearDate = vi.fn();
  function Page() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>Open</button>
        <OverdueDialog open={open} onOpenChange={setOpen} overdueTasks={tasks} onMoveToToday={vi.fn()} onClearDate={onClearDate} />
      </>
    );
  }
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Tick none" }));
  expect(screen.getByTestId("overdue-move-today")).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Tick all" }));
  fireEvent.click(screen.getAllByRole("checkbox")[1]);

  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  fireEvent.click(screen.getByText("Open"));
  expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "false"]);

  fireEvent.click(screen.getByRole("button", { name: "Clear date" }));
  expect(onClearDate).toHaveBeenCalledWith(["a"]);
});

it("with more than ten late, says so kindly and starts with none ticked", () => {
  const many = Array.from({ length: 11 }, (_, i) => ({ id: `t${i}`, title: `Task ${i}`, due_date: "2026-03-01" }));
  const onMoveToToday = vi.fn();
  render(<OverdueDialog open onOpenChange={vi.fn()} overdueTasks={many} onMoveToToday={onMoveToToday} />);
  expect(screen.getByTestId("overdue-count").textContent).toBe("It’s been a while. Start from here.");
  expect(screen.getAllByRole("checkbox").every((box) => box.getAttribute("aria-checked") === "false")).toBe(true);
  expect(screen.getByTestId("overdue-move-today")).toHaveProperty("disabled", true);
  fireEvent.click(screen.getAllByRole("checkbox")[2]);
  fireEvent.click(screen.getByTestId("overdue-move-today"));
  expect(onMoveToToday).toHaveBeenCalledWith(["t2"]);
});
