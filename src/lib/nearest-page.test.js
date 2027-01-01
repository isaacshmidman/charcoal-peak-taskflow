import { describe, expect, it } from "vitest";
import { nearestPage } from "./nearest-page";

describe("the page nearest a mistyped address", () => {
  it("forgives a letter or two, and says nothing when nothing is near", () => {
    expect(nearestPage("/calender")?.path).toBe("/Calendar");
    expect(nearestPage("/setting")?.path).toBe("/Settings");
    expect(nearestPage("/tasks")?.path).toBe("/Active");
    expect(nearestPage("/xyzzyq")).toBeNull();
  });
});
