// @ts-nocheck
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Fit from "./Fit";

/** Room for `n` letters: the test DOM has no layout of its own. */
const room = (/** @type {number} */ n) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(n);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function width() {
    return (this.querySelector("[aria-hidden]") || this).textContent.length;
  });
};
afterEach(() => vi.restoreAllMocks());

const says = ["Monday, next week", "Mon, next week", "Next Mon"];

describe("a day's name", () => {
  it("is said whole when it fits", () => {
    room(20);
    render(<Fit says={says} />);
    expect(screen.getByText("Monday, next week")).toBeTruthy();
  });

  it("takes a shorter form instead of being cut, and is still read whole", () => {
    room(10);
    render(<Fit says={says} />);
    expect(screen.getByText("Next Mon").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Monday, next week").className).toBe("sr-only");
  });
});
