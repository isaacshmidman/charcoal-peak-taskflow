import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeleteToast, { showDeleteToast } from "@/components/tasks/DeleteToast";
import { reportSaveTrouble } from "@/lib/save-trouble";
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";

const pass = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const show = (toast) => act(() => { showDeleteToast(toast); });
const z = () => act(() => { emitShortcut(SHORTCUT_EVENTS.undoDelete); });
/** What the newest message says (the one before may still be fading). */
const said = () => [...document.querySelectorAll('[data-testid="delete-toast"] > span')].at(-1)?.textContent;

beforeEach(() => { vi.useFakeTimers(); render(<DeleteToast />); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("the message", () => {
  it("stays seven seconds with Undo and waits while pointed at", () => {
    const gone = vi.fn();
    show({ label: "“Milk” deleted", onUndo: () => {}, onGone: gone });
    pass(5000);
    fireEvent.pointerEnter(screen.getByTestId("delete-toast"));
    pass(20000);
    expect(gone).not.toHaveBeenCalled();
    fireEvent.pointerLeave(screen.getByTestId("delete-toast"));
    pass(2100);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("stays five seconds without, and can be closed", () => {
    const gone = vi.fn();
    show({ label: "Saved", onGone: gone });
    pass(4900);
    expect(gone).not.toHaveBeenCalled();
    pass(200);
    expect(gone).toHaveBeenCalledTimes(1);
    show({ label: "Again", onGone: gone });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss message" }));
    expect(gone).toHaveBeenCalledTimes(2);
  });

  it("says that z undoes it, and z goes back one at a time", () => {
    const first = vi.fn();
    const second = vi.fn();
    show({ label: "“A” deleted", onUndo: first });
    show({ label: "“B” deleted", onUndo: second });
    expect(said()).toBe("“B” deleted. Press z to undo.");
    z();
    expect(second).toHaveBeenCalledTimes(1);
    expect(said()).toBe("Undone");
    z();
    expect(first).toHaveBeenCalledTimes(1);
    z();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("still undoes after the message has gone, for two minutes", () => {
    const undo = vi.fn();
    show({ label: "“A” deleted", onUndo: undo });
    pass(60_000);
    z();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(said()).toBe("Undone: “A” deleted");
    show({ label: "“B” deleted", onUndo: undo });
    pass(121_000);
    z();
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it("has one more button when asked", () => {
    const run = vi.fn();
    show({ label: "Added to Fri, Dec 18", action: { label: "Open", run } });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(run).toHaveBeenCalled();
  });
});

describe("what couldn't be saved", () => {
  it("names both of two failures and tries both again", () => {
    const one = vi.fn();
    const two = vi.fn();
    act(() => { reportSaveTrouble({ title: "Milk", retry: one }); });
    act(() => { reportSaveTrouble({ title: "Bread", retry: two }); });
    expect(said()).toBe("“Milk” and “Bread” couldn't be saved");
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" }).at(-1));
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
  });
});
