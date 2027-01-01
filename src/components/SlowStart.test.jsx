import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SlowStart, { SLOW_MS } from "./SlowStart";

vi.mock("@/components/sky/Outdoors", () => ({ Waking: () => null }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("a slow start", () => {
  it("says so after eight seconds, with a way to try again", () => {
    vi.useFakeTimers();
    render(<SlowStart />);
    expect(screen.queryByText("This is taking a while")).toBeNull();
    act(() => { vi.advanceTimersByTime(SLOW_MS); });
    expect(screen.getByText("This is taking a while")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
