import { describe, expect, it } from "vitest";
import { openingScroll } from "./opening";

const page = { head: 200, view: 800, ridge: 50, most: 5000 };

describe("where the board by date opens", () => {
  it("stays at the top when Today is already in sight", () => {
    expect(openingScroll({ ...page, tops: [250, 420, 600], today: 2 })).toBe(0);
  });

  it("puts the top of a whole hill under the head, the farthest from which Today shows", () => {
    // Today at 1500 shows once scrolled 850: the third hill's edge is the first past it.
    const tops = [250, 700, 1150, 1300, 1500];
    expect(openingScroll({ ...page, tops, today: 4 })).toBe(900);
  });

  it("goes to Today's own top when the hill before it is very tall", () => {
    expect(openingScroll({ ...page, tops: [250, 3000], today: 1 })).toBe(2750);
  });

  it("stops at the last whole hill a short page can reach", () => {
    const tops = [250, 700, 1150];
    expect(openingScroll({ ...page, tops, today: 2, most: 480 })).toBe(450);
  });
});
