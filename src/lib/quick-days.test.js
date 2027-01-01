import { nextMonday, quickDays, sayDay } from "./quick-days";

describe("quick days", () => {
  it("takes Next week to the coming Monday, a week on from a Monday", () => {
    expect(nextMonday(new Date(2026, 11, 31)).getDate()).toBe(4); // Thursday
    expect(nextMonday(new Date(2027, 0, 4)).getDate()).toBe(11); // Monday
    expect(nextMonday(new Date(2027, 0, 3)).getDate()).toBe(4); // Sunday
    expect(quickDays(new Date(2026, 11, 31)).map((day) => day.date)).toEqual(["2026-12-31", "2027-01-01", "2027-01-04"]);
  });

  it("says a day the way a sentence would", () => {
    const now = new Date(2026, 11, 31);
    expect(sayDay("2026-12-31", now)).toBe("today");
    expect(sayDay("2027-01-01", now)).toBe("tomorrow");
    expect(sayDay("2027-01-08", now)).toBe("Fri, Jan 8");
  });
});
