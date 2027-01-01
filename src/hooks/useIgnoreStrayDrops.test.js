import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useIgnoreStrayDrops } from "./useIgnoreStrayDrops";

/** False when the app claimed it, so the browser won't open the file. */
const drop = (/** @type {string[]} */ types) => {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { types } });
  return document.body.dispatchEvent(event);
};

describe("useIgnoreStrayDrops", () => {
  it("ignores a dropped file and leaves dragged text alone", () => {
    const { unmount } = renderHook(() => useIgnoreStrayDrops());
    expect(drop(["Files"])).toBe(false);
    expect(drop(["text/plain"])).toBe(true);
    unmount();
    expect(drop(["Files"])).toBe(true);
  });
});
