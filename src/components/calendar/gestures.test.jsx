// @ts-nocheck
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { useEmptySlotClick } from "./useEmptySlotClick";
import { swipeStep } from "./useSwipe";
import { nudgePatch } from "@/lib/calendar-move";

describe("drawing a stretch of time", () => {
  function Grid({ onCreate, onDraw }) {
    const { handlers, drawn } = useEmptySlotClick({ onCreate, onDraw, hourHeight: 60 });
    return <div data-testid="grid" data-drawn={drawn ? `${drawn.start}-${drawn.end}` : ""} {...handlers} />;
  }
  const at = (el, type, clientY, buttons = 1) =>
    fireEvent(el, new MouseEvent(type, { bubbles: true, clientY, button: 0, buttons }));

  it("hands over its times when let go, and isn't also a click", () => {
    const onCreate = vi.fn();
    const onDraw = vi.fn();
    const grid = render(<Grid onCreate={onCreate} onDraw={onDraw} />).getByTestId("grid");
    at(grid, "pointerdown", 540);
    at(grid, "pointermove", 650);
    expect(grid.dataset.drawn).toBe("540-660");
    at(grid, "pointerup", 650, 0);
    at(grid, "click", 650, 0);
    expect(onDraw).toHaveBeenCalledWith(540, 660);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("is dropped by Escape", () => {
    const onDraw = vi.fn();
    const grid = render(<Grid onCreate={() => {}} onDraw={onDraw} />).getByTestId("grid");
    at(grid, "pointerdown", 540);
    at(grid, "pointermove", 650);
    fireEvent.keyDown(window, { key: "Escape" });
    at(grid, "pointerup", 650, 0);
    expect(onDraw).not.toHaveBeenCalled();
  });
});

describe("swipeStep", () => {
  it("turns only for a quick movement that is clearly sideways", () => {
    expect(swipeStep(-120, 10, 200)).toBe(1);
    expect(swipeStep(120, -10, 200)).toBe(-1);
    expect(swipeStep(-80, 70, 200)).toBe(0); // scrolling
    expect(swipeStep(-20, 0, 200)).toBe(0);
    expect(swipeStep(-120, 0, 2000)).toBe(0);
  });
});

describe("nudgePatch", () => {
  const task = { due_date: "2026-12-31", task_time: "9:00AM", task_end_time: "10:30AM" };
  it("moves by a day, or by the quarter hour keeping the length", () => {
    expect(nudgePatch(task, { days: 1 })).toEqual({ due_date: "2027-01-01" });
    expect(nudgePatch(task, { minutes: 15 })).toEqual({ task_time: "9:15AM", task_end_time: "10:45AM" });
    expect(nudgePatch({ ...task, task_time: "12:00AM", task_end_time: "" }, { minutes: -15 })).toEqual({});
    expect(nudgePatch({ ...task, task_time: "" }, { minutes: 15 })).toEqual({});
  });
});
