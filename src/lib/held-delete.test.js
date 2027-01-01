import { finishLeftovers, flushHeld, holdDelete } from "./held-delete";

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => { flushHeld(); vi.useRealTimers(); });

describe("a delete held back for its Undo", () => {
  it("never happens once undone", () => {
    const commit = vi.fn();
    const { undo, gone } = holdDelete("task:1", commit);
    undo();
    gone();
    vi.runAllTimers();
    expect(commit).not.toHaveBeenCalled();
  });

  it("happens once, when the message goes or the page is closed", () => {
    const first = vi.fn();
    const second = vi.fn();
    holdDelete("task:1", first).gone();
    holdDelete("task:2", second);
    expect(second).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("pagehide"));
    vi.runAllTimers();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("finishes on the next visit what a closed app left", () => {
    localStorage.setItem("heldDeletes", JSON.stringify(["note:9"]));
    const commit = vi.fn();
    finishLeftovers(commit);
    expect(commit).toHaveBeenCalledWith("note:9");
  });
});
