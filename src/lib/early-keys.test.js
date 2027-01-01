import { afterEach, describe, expect, it, vi } from "vitest";
import { keepEarlyKeys, takeEarlyKey } from "@/lib/early-keys";

const press = (key, more) => {
  const event = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true, ...more });
  document.body.dispatchEvent(event);
  return event;
};

afterEach(() => { takeEarlyKey(); vi.useRealTimers(); });

describe("keys pressed while the app is opening", () => {
  it("keeps the latest of n, / and Mod+K, once", () => {
    keepEarlyKeys();
    press("n");
    expect(press("k", { ctrlKey: true }).defaultPrevented).toBe(true);
    press("x");
    expect(takeEarlyKey()).toMatchObject({ key: "k", ctrlKey: true });
    expect(takeEarlyKey()).toBeNull();
    // Taken: the app has its own listener now.
    expect(press("n").defaultPrevented).toBe(false);
  });

  it("forgets one pressed too long ago", () => {
    vi.useFakeTimers();
    keepEarlyKeys();
    press("/");
    vi.advanceTimersByTime(31000);
    expect(takeEarlyKey()).toBeNull();
  });
});
