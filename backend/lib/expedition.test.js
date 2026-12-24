import { describe, expect, it } from "vitest";
import { expeditionProblem, parseExpedition } from "./expedition.js";

const good = { v: 1, by: "2027-01-31", started: "2026-12-16", reached: "" };

describe("a stored expedition", () => {
  it("is sound with a day it set off, and the others left open", () => {
    expect(expeditionProblem(good)).toBeNull();
    expect(expeditionProblem({ ...good, by: "" })).toBeNull();
    expect(expeditionProblem({ ...good, reached: "2027-01-30" })).toBeNull();
    expect(parseExpedition(JSON.stringify(good))).toEqual(good);
  });

  it("is refused with a reason otherwise", () => {
    expect(expeditionProblem(null)).toBe("isn't an expedition");
    expect(expeditionProblem([])).toBe("isn't an expedition");
    expect(expeditionProblem({ ...good, v: 2 })).toMatch(/newer version/);
    expect(expeditionProblem({ ...good, extra: 1 })).toMatch(/unknown setting "extra"/);
    expect(expeditionProblem({ ...good, started: "" })).toMatch(/set off/);
    expect(expeditionProblem({ ...good, by: "2026-02-30" })).toMatch(/isn't a date/);
    expect(expeditionProblem({ ...good, reached: "soon" })).toMatch(/isn't a date/);
  });

  it("reads as an ordinary tag when there is nothing there, or nothing sound", () => {
    for (const json of ["", " ", null, undefined, "{", "3", JSON.stringify({ ...good, v: 9 })]) expect(parseExpedition(json)).toBeNull();
  });
});
