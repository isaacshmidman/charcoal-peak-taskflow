import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { AnimatedSearchInput } from "./animated-search-input";
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";

function Harness({ initial = "" }) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(true);
  return (
    <>
      <AnimatedSearchInput open={open} value={value} onChange={setValue} onClose={() => setOpen(false)} />
      <span data-testid="open">{String(open)}</span>
    </>
  );
}

describe("the search box's clear button", () => {
  it("is only there once something is typed", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "milk" } });
    expect(screen.getByRole("button", { name: "Clear search" })).toBeTruthy();
  });

  it("empties the box, keeps it open, and leaves the caret in it", () => {
    render(<Harness initial="milk" />);
    const box = /** @type {HTMLInputElement} */ (screen.getByRole("textbox"));
    const clear = screen.getByRole("button", { name: "Clear search" });
    // Pressing it must not close the box the way a press elsewhere does.
    fireEvent.pointerDown(clear);
    fireEvent.click(clear);
    expect(box.value).toBe("");
    expect(screen.getByTestId("open").textContent).toBe("true");
    expect(document.activeElement).toBe(box);
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

describe("leaving the search box", () => {
  it("stays open with words in it when pressed elsewhere, and closes when empty", () => {
    render(<Harness initial="milk" />);
    fireEvent.pointerDown(document.body);
    expect(screen.getByTestId("open").textContent).toBe("true");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    fireEvent.pointerDown(document.body);
    expect(screen.getByTestId("open").textContent).toBe("false");
  });

  it("is emptied and closed by Escape", () => {
    render(<Harness initial="milk" />);
    const box = /** @type {HTMLInputElement} */ (screen.getByRole("textbox"));
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box.value).toBe("");
    expect(screen.getByTestId("open").textContent).toBe("false");
  });
});

describe("the \"/\" key", () => {
  it("has the caret in the box before it has opened, so no letter is lost", () => {
    render(<AnimatedSearchInput open={false} value="" onChange={() => {}} onClose={() => {}} />);
    emitShortcut(SHORTCUT_EVENTS.search);
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });
});

describe("a phone's Cancel", () => {
  it("is left to close the box itself, so nothing moves before its press lands", () => {
    const closed = vi.fn();
    render(
      <>
        <AnimatedSearchInput open value="" onChange={() => {}} onClose={closed} />
        <button type="button" data-search-cancel>Cancel</button>
      </>,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Cancel" }));
    expect(closed).not.toHaveBeenCalled();
  });
});
