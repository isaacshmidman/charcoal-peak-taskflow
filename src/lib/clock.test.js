import { afterEach, describe, expect, it } from "vitest";
import { writePref } from "@/lib/device-prefs";
import { sayHour, sayMinutes, sayShort, sayTime } from "@/lib/clock";

describe("how an hour is written", () => {
  afterEach(() => writePref("clock", "device"));

  it("writes 2:00 PM", () => {
    writePref("clock", "12");
    expect(sayTime("2:00PM")).toBe("2:00 PM");
    expect(sayTime("12:05AM")).toBe("12:05 AM");
    expect(sayTime("17:30")).toBe("5:30 PM");
    expect(sayMinutes(24 * 60 + 15)).toBe("12:15 AM");
    expect([sayHour(0), sayHour(12), sayShort(14 * 60), sayShort(14 * 60 + 15)]).toEqual(["12 AM", "12 PM", "2 PM", "2:15 PM"]);
  });

  it("writes 14:00", () => {
    writePref("clock", "24");
    expect(sayTime("2:00PM")).toBe("14:00");
    expect(sayTime("12:05AM")).toBe("00:05");
    expect([sayHour(0), sayShort(14 * 60 + 15)]).toEqual(["00:00", "14:15"]);
  });

  it("leaves what isn't a time alone", () => {
    expect(sayTime("")).toBe("");
    expect(sayTime(null)).toBe("");
    expect(sayTime("soon")).toBe("soon");
  });
});
