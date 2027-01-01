// @ts-nocheck
import { describe, expect, it } from "vitest";
import { findSettings } from "./settings-sections";

const ids = (words) => findSettings(words).map((item) => item.part);

describe("finding one setting by everyday words", () => {
  it("finds by what a person would call it, its own name first", () => {
    expect(ids("sound")[0]).toBe("set-sound");
    expect(ids("24 hour")).toContain("set-clock");
    expect(ids("animation")).toContain("set-motion");
  });

  it("finds nothing for nothing", () => {
    expect(ids("")).toEqual([]);
    expect(ids("zzzz")).toEqual([]);
  });

  it("names the by-hand connection as the page does", () => {
    expect(ids("token")[0]).toBe("set-token");
  });
});
