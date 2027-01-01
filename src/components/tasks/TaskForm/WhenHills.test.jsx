import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import WhenHills, { WhenBand } from "./WhenHills";

vi.mock("@/components/sky/Outdoors", () => ({ OpenSky: () => null }));
vi.mock("@/components/sky/Scene", () => ({ Ridge: () => null }));

// Wednesday, Dec 16, 2026.
beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 16, 10, 0), toFake: ["Date"] }));
afterEach(() => { vi.useRealTimers(); delete (/** @type {any} */ (document)).elementFromPoint; });

const picked = vi.fn();
/** @param {{ Hills?: typeof WhenHills }} props */
function Harness({ Hills = WhenHills }) {
  const [value, setValue] = useState("2026-12-16");
  return <Hills value={value} onChange={(day) => { picked(day); setValue(day); }} counts={{ "2026-12-18": 1 }} />;
}
const pointer = (/** @type {Element} */ on, /** @type {string} */ kind, /** @type {number} */ x) => {
  const event = new Event(kind, { bubbles: true });
  Object.assign(event, { pointerId: 1, clientX: x, clientY: 0, button: 0 });
  fireEvent(on, event);
};

describe("the form's hills", () => {
  it("offers the coming Monday once, and says a day when pointed at", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: /^Monday, next week/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Next week/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Friday/ }).getAttribute("title")).toBe("Fri, Dec 18, 1 task");
  });

  it.each([["wide", WhenHills], ["phone", WhenBand]])("slides the sun to another day (%s)", (_name, Hills) => {
    picked.mockClear();
    render(<Harness Hills={Hills} />);
    const friday = screen.getByRole("button", { name: /^Fri/ });
    const sun = /** @type {Element} */ (document.querySelector("[data-sun]"));
    document.elementFromPoint = () => friday;
    pointer(sun, "pointerdown", 0);
    pointer(sun, "pointermove", 40);
    expect(friday.getAttribute("aria-pressed")).toBe("true"); // previewed
    expect(picked).not.toHaveBeenCalled();
    pointer(friday, "pointerup", 40);
    expect(picked).toHaveBeenCalledWith("2026-12-18");
  });

  it("leaves the day alone when let go over none", () => {
    picked.mockClear();
    render(<Harness />);
    const sun = /** @type {Element} */ (document.querySelector("[data-sun]"));
    document.elementFromPoint = () => document.body;
    pointer(sun, "pointerdown", 0);
    pointer(sun, "pointermove", 40);
    pointer(sun, "pointerup", 40);
    expect(picked).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Today/ }).getAttribute("aria-pressed")).toBe("true");
  });
});
