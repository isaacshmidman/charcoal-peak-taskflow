import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lightRow } from "./light-row";

const row = (id) => {
  const el = document.createElement("div");
  el.setAttribute("data-row-id", id);
  el.scrollIntoView = vi.fn();
  // Below the window: out of sight.
  el.getBoundingClientRect = () => /** @type {any} */ ({ top: 2000, bottom: 2040 });
  document.body.appendChild(el);
  return el;
};

describe("lightRow", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); document.body.innerHTML = ""; });

  it("waits for the row, lights it, scrolls to it, and puts it out", () => {
    lightRow("a");
    vi.advanceTimersByTime(400);
    const el = row("a");
    vi.advanceTimersByTime(60);
    expect(el.hasAttribute("data-row-lit")).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1300);
    expect(el.hasAttribute("data-row-lit")).toBe(false);
  });

  it("gives up after a second", () => {
    lightRow("b");
    vi.advanceTimersByTime(1200);
    const el = row("b");
    vi.advanceTimersByTime(500);
    expect(el.hasAttribute("data-row-lit")).toBe(false);
  });

  it("follows a row drawn again elsewhere, and does not scroll when told not to", () => {
    const first = row("c");
    lightRow("c", { scroll: false });
    vi.advanceTimersByTime(100);
    first.remove();
    const second = row("c");
    vi.advanceTimersByTime(100);
    expect(second.hasAttribute("data-row-lit")).toBe(true);
    expect(second.scrollIntoView).not.toHaveBeenCalled();
  });
});
