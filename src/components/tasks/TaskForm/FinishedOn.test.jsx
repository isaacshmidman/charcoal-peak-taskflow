import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import FinishedOn, { finishedOn } from "./FinishedOn";

describe("when a task was finished", () => {
  it("moves to another day at the same hour, and never past now", () => {
    const now = new Date(2026, 11, 16, 10, 0);
    const was = new Date(2026, 11, 16, 9, 30).toISOString();
    expect(finishedOn(was, new Date(2026, 11, 15), now)).toBe(new Date(2026, 11, 15, 9, 30).toISOString());
    expect(finishedOn(new Date(2026, 11, 14, 18, 0).toISOString(), now, now)).toBe(now.toISOString());
  });

  it("opens the month when pressed, and takes Yesterday", () => {
    const onChange = vi.fn();
    const now = new Date();
    render(<FinishedOn value={now.toISOString()} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /^Finished/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yesterday" }));
    const picked = new Date(onChange.mock.calls[0][0]);
    expect(picked.getDate()).toBe(new Date(now.getTime() - 86_400_000).getDate());
  });
});
