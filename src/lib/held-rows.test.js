import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BEAT_MS, heldRow, holdRow, releaseRow } from "./held-rows";

describe("held rows", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); });

  it("stay while ticking goes on, and all go a second after the last tick", () => {
    holdRow({ id: "a" }, () => {});
    vi.advanceTimersByTime(BEAT_MS - 100);
    holdRow({ id: "b" }, () => {});
    vi.advanceTimersByTime(BEAT_MS - 100);
    expect([!!heldRow("a"), !!heldRow("b")]).toEqual([true, true]);
    vi.advanceTimersByTime(100);
    expect([!!heldRow("a"), !!heldRow("b")]).toEqual([false, false]);
  });

  it("let one go when its tick is taken back", () => {
    holdRow({ id: "a" }, () => {});
    holdRow({ id: "b" }, () => {});
    releaseRow("a");
    expect([!!heldRow("a"), !!heldRow("b")]).toEqual([false, true]);
  });
});
