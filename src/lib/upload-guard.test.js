import { describe, expect, it } from "vitest";
import { holdTab } from "./upload-guard";
import { endFor, rememberLength } from "./task-length";

const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

describe("closing the tab", () => {
  it("asks only while something is going up", () => {
    const first = holdTab();
    const second = holdTab();
    first();
    first();
    expect(asks()).toBe(true);
    second();
    expect(asks()).toBe(false);
  });
});

describe("a new time", () => {
  it("lasts an hour until a length is set by hand, then that long", () => {
    window.localStorage.clear();
    expect(endFor("9:00AM")).toBe("10:00AM");
    rememberLength("9:00AM", "9:30AM");
    expect(endFor("2:00PM")).toBe("2:30PM");
    expect(endFor("11:45PM")).toBe("11:59PM");
    window.localStorage.clear();
  });
});
