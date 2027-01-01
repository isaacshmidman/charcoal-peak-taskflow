import { describe, expect, it } from "vitest";
import { typedDay } from "./typed-day";

describe("typedDay", () => {
  // A Friday.
  const now = new Date(2027, 0, 1, 9);

  it("reads a day's name, a number or a month and day", () => {
    expect(typedDay("fri", now)).toBe("2027-01-08");
    expect(typedDay("sat", now)).toBe("2027-01-02");
    expect(typedDay("tom", now)).toBe("2027-01-02");
    expect(typedDay("mo", now)).toBe("2027-01-04");
    expect(typedDay("next week", now)).toBe("2027-01-04");
    expect(typedDay("jan 5", now)).toBe("2027-01-05");
    expect(typedDay("5 jan", now)).toBe("2027-01-05");
    expect(typedDay("15", now)).toBe("2027-01-15");
    expect(typedDay("31", new Date(2027, 1, 3))).toBe("2027-03-31");
  });

  it("says nothing for what is no day", () => {
    expect(typedDay("", now)).toBe("");
    expect(typedDay("f", now)).toBe("");
    expect(typedDay("t", now)).toBe("");
    expect(typedDay("42", now)).toBe("");
    expect(typedDay("jan", now)).toBe("");
    expect(typedDay("feb 30", now)).toBe("");
    expect(typedDay("5pm", now)).toBe("");
  });
});
