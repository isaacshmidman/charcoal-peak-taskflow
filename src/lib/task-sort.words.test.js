import { describe, expect, it } from "vitest";
import { orderWords } from "./task-sort";

describe("saying an order that isn't the usual one", () => {
  const usual = ["date_asc", "priority_asc"];
  it("says nothing for the usual order", () => {
    expect(orderWords(["date_asc", "priority_asc"], usual)).toBe("");
    expect(orderWords(["date_asc", "none", "priority_asc"], usual)).toBe("");
  });
  it("names what is first, and the second where the first is usual", () => {
    expect(orderWords(["priority_asc"], usual)).toBe("by priority");
    expect(orderWords(["date_desc", "priority_asc"], usual)).toBe("by date, latest first");
    expect(orderWords(["date_asc", "tag_az"], usual)).toBe("by date, then tag");
    expect(orderWords(["none"], usual)).toBe("in no order");
  });
});
