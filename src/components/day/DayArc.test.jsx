// @ts-nocheck
import { render, screen } from "@testing-library/react";
import DayArc from "./DayArc";

const climb = { todayStart: new Date(2026, 11, 16), hidden: new Set(), tasks: [{ id: "d", title: "Stretch", status: "done", due_date: "2026-12-16", task_time: "9:00AM" }] };
vi.mock("@/components/climb/ClimbContext", () => ({ useClimb: () => climb }));
vi.mock("@/hooks/useSize", () => ({ useSize: () => [{ current: null }, { width: 1200, height: 250 }] }));

const row = (id, start) => ({ id, title: id, start, end: null, isEvent: false, task: { id } });

describe("the arc", () => {
  it("writes times as the lists do, marks what is finished, and keeps names apart", () => {
    render(<DayArc rows={[row("a", 840), row("b", 845), row("c", 850)]} onOpen={() => {}} height={250} floor={100} names />);
    expect(screen.getByTestId("arc-a").getAttribute("aria-label")).toBe("2:00 PM, a");
    expect(screen.getByTestId("arc-d").getAttribute("aria-label")).toBe("9:00 AM, Stretch, done");
    expect(screen.getByTestId("arc-d").dataset.finished).toBe("true");
    expect(screen.getByTestId("arc-a").dataset.finished).toBeUndefined();
    // The third has no room for its name: it waits for the pointer or the keyboard.
    expect(screen.getByTestId("arc-c").querySelector('[data-testid="arc-name"]')).toBeNull();
    expect(screen.getByTestId("arc-c").querySelector('[data-testid="arc-chip"]').textContent).toContain("c");
    // At nearly the same time, the points still stand apart.
    const left = (id) => parseFloat(screen.getByTestId(`arc-${id}`).style.left);
    expect(left("b") - left("a")).toBeGreaterThanOrEqual(15.9);
  });
});
