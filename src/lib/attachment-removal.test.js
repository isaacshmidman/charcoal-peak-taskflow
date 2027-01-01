import { afterEach, describe, expect, it, vi } from "vitest";
import { LAST_CHANCE_MS, removeFileLater } from "./attachment-removal";

const shown = vi.fn();
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (/** @type {any} */ t) => shown(t) }));
afterEach(() => { vi.useRealTimers(); shown.mockClear(); });

describe("removeFileLater", () => {
  it("removes only when the message goes", () => {
    const commit = vi.fn(async () => {});
    removeFileLater({ id: "a", name: "a.pdf", commit });
    expect(commit).not.toHaveBeenCalled();
    shown.mock.calls[0][0].onGone();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("Undo keeps the file", () => {
    vi.useFakeTimers();
    const commit = vi.fn(async () => {});
    const onUndo = vi.fn();
    removeFileLater({ id: "b", name: "b.pdf", commit, onUndo });
    shown.mock.calls[0][0].onUndo();
    vi.advanceTimersByTime(LAST_CHANCE_MS);
    expect(onUndo).toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });
});
