// @ts-nocheck
import { afterEach, describe, expect, it } from "vitest";
import { DAY_MINUTES, colorAt, dayGradient, dayStops, isPale, isSunUp, partOfDay, placeOfZone, skyProgress, sunTimes } from "./sun.js";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});
/** The sun on a day in a time zone, on that zone's own clock. */
const sunIn = (name, y, m, d) => {
  process.env.TZ = name;
  return sunTimes(new Date(y, m - 1, d, 9), placeOfZone(name));
};
const h = (hours, minutes = 0) => hours * 60 + minutes;
/** Within five minutes: the almanac's city and the zone's differ by a few miles. */
const near = (actual, expected) => expect(Math.abs(actual - expected), `${actual} is near ${expected}`).toBeLessThanOrEqual(5);

describe("sunrise and sunset from the time zone", () => {
  it.each([
    // Almanac times.
    ["America/New_York", 2026, 12, 23, h(7, 17), h(16, 32)],
    ["America/New_York", 2026, 6, 21, h(5, 25), h(20, 31)],
    ["Europe/London", 2026, 6, 21, h(4, 43), h(21, 21)],
    ["Europe/London", 2026, 12, 21, h(8, 4), h(15, 53)],
    ["Australia/Sydney", 2026, 12, 22, h(5, 41), h(20, 5)],
    ["Asia/Tokyo", 2026, 3, 20, h(5, 45), h(17, 53)],
    ["Asia/Kolkata", 2026, 1, 15, h(6, 18), h(17, 11)],
  ])("%s on %i-%i-%i", (name, y, m, d, sunrise, sunset) => {
    const sun = sunIn(name, y, m, d);
    near(sun.sunrise, sunrise);
    near(sun.sunset, sunset);
    expect(sun.dawn).toBeLessThan(sun.sunrise);
    expect(sun.dusk).toBeGreaterThan(sun.sunset);
    expect(sun.always).toBe("");
  });

  it("follows the clocks when they change", () => {
    const before = sunIn("America/New_York", 2026, 3, 7);
    const after = sunIn("America/New_York", 2026, 3, 8);
    near(after.sunrise - before.sunrise, 58);
  });

  it("knows an old name for a zone, and falls back for one it doesn't", () => {
    expect(placeOfZone("Asia/Calcutta")).toEqual(placeOfZone("Asia/Kolkata"));
    expect(placeOfZone("US/Eastern")).toEqual(placeOfZone("America/New_York"));
    process.env.TZ = "UTC";
    expect(placeOfZone("Nowhere/Atall")).toEqual({ lat: 38, lon: 0 });
    expect(placeOfZone("")).toEqual({ lat: 38, lon: 0 });
  });

  it("holds where the sun doesn't set, or doesn't rise", () => {
    const summer = sunIn("Arctic/Longyearbyen", 2026, 6, 21);
    expect(summer.always).toBe("day");
    expect(isSunUp(0, summer)).toBe(true);
    expect(partOfDay(h(2), summer)).toBe("day");
    const winter = sunIn("Arctic/Longyearbyen", 2026, 12, 21);
    expect(winter.always).toBe("night");
    expect(isSunUp(h(12), winter)).toBe(false);
    for (const sun of [summer, winter]) expect(dayGradient({ sun })).toMatch(/^linear-gradient\(to bottom, #[0-9a-f]{6} 0%.*100%\)$/);
  });
});

describe("the sky", () => {
  const sun = { dawn: h(6), sunrise: h(6, 30), noon: h(12), sunset: h(17, 30), dusk: h(18), always: "" };

  it("has a sun by day and a moon by night, each crossing from one side to the other", () => {
    expect([h(6, 29), h(6, 30), h(17, 29), h(17, 30)].map((m) => isSunUp(m, sun))).toEqual([false, true, true, false]);
    expect(skyProgress(h(6, 30), sun)).toBe(0);
    expect(skyProgress(h(12), sun)).toBe(0.5);
    expect(skyProgress(h(17, 30), sun)).toBe(0);
    expect(skyProgress(0, sun)).toBe(0.5);
  });

  it("names the part of the day", () => {
    expect([h(3), h(6, 10), h(12), h(17), h(17, 45), h(18), h(23)].map((m) => partOfDay(m, sun))).toEqual(["night", "dawn", "day", "dusk", "dusk", "night", "night"]);
  });

  it("keeps its stops in order all year, everywhere", () => {
    for (const name of ["America/New_York", "Europe/Helsinki", "Asia/Urumqi", "Pacific/Kiritimati", "America/Punta_Arenas", "Arctic/Longyearbyen"]) {
      for (let month = 1; month <= 12; month += 1) {
        for (const dark of [false, true]) {
          const stops = dayStops(sunIn(name, 2026, month, 15), dark);
          expect(stops[0].at).toBe(0);
          expect(stops.at(-1).at).toBe(DAY_MINUTES);
          stops.reduce((last, stop) => (expect(stop.at, `${name} ${month}`).toBeGreaterThanOrEqual(last), stop.at), 0);
        }
      }
    }
  });

  it("is dark at midnight and pale at noon, and says so for the words on it", () => {
    const stops = dayStops(sun);
    expect(isPale(colorAt(stops, 0))).toBe(false);
    expect(isPale(colorAt(stops, h(12)))).toBe(true);
    expect(isPale(colorAt(stops, h(23)))).toBe(false);
  });

  it("runs on past midnight, into a second night and day", () => {
    const gradient = dayGradient({ from: h(18), to: h(24 + 12), sun });
    const night = colorAt(dayStops(sun), 0);
    // Midnight is a third of the way from 6 PM to noon.
    expect(gradient).toContain(`${night} 33.33%`);
    expect(gradient.endsWith("100%)")).toBe(true);
    // Each day can have its own sun.
    const days = [];
    dayGradient({ from: h(18), to: h(48), sun: (day) => (days.push(day), sun) });
    expect(days).toEqual([0, 1]);
  });
});
