import { dayOfHouse, houseSays } from "./village";

const day = (key, n) => ({ key, items: Array.from({ length: n }, (_, i) => `${key}-${i}`) });

describe("the village", () => {
  it("reads oldest at the left, whatever order the list is in", () => {
    const groups = [day("2026-12-16", 2), day("2026-12-14", 1)];
    expect([0, 1, 2].map((i) => dayOfHouse(groups, i, 3))).toEqual(["2026-12-14", "2026-12-16", "2026-12-16"]);
  });

  it("shares the houses out when more was finished than there are houses", () => {
    const groups = [day("2026-10", 30), day("2026-11", 30)];
    expect(dayOfHouse(groups, 0, 26)).toBe("2026-10");
    expect(dayOfHouse(groups, 12, 26)).toBe("2026-10");
    expect(dayOfHouse(groups, 13, 26)).toBe("2026-11");
    expect(dayOfHouse(groups, 25, 26)).toBe("2026-11");
  });

  it("says where a house leads", () => {
    expect(houseSays("2026-12-15")).toBe("Show Tuesday, Dec 15");
    expect(houseSays("2026-11")).toBe("Show November 2026");
  });
});
