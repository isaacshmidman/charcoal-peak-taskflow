// @ts-nocheck
import { placeAlong, travel, wayFrom, lastWay } from "./travel";

describe("the way from one page to another", () => {
  afterEach(() => localStorage.clear());

  it("goes by the person's own order of places", () => {
    expect(wayFrom("/Home", "/Today")).toBe(1);
    expect(wayFrom("/Notes", "/Home")).toBe(-1);
    localStorage.setItem("navOrder", JSON.stringify(["/Notes", "/Home", "/Today", "/Calendar", "/Active"]));
    expect(wayFrom("/Notes", "/Home")).toBe(1);
  });

  it("puts the views of Tasks one after the other, and Settings at the far end", () => {
    expect(wayFrom("/Active", "/Groupings")).toBe(1);
    expect(wayFrom("/Completed", "/Active")).toBe(-1);
    for (const path of ["/Home", "/Completed", "/Notes", "/Mountain", "/RecentlyDeleted"]) expect(wayFrom(path, "/Settings")).toBe(1);
    expect(placeAlong("/Groupings")).toBeGreaterThan(placeAlong("/Active"));
  });

  it("is nowhere on arriving", () => {
    expect(wayFrom(null, "/Home")).toBe(0);
    travel(-1);
    expect(document.documentElement.style.getPropertyValue("--travel")).toBe("-1");
    expect(lastWay()).toBe(-1);
  });
});
