// @ts-nocheck
import { seasonOf, seasonVars } from "./season";
import { landLine, goingOn, footOf, ridge, skyVars } from "./sky";
import { isPale, sunTimes } from "./sun";

const north = { lat: 40.7 };
const south = { lat: -33.9 };

describe("the season", () => {
  it("is the other one south of the equator, and always summer on it", () => {
    const by = (place) => [0, 3, 6, 9, 11].map((month) => seasonOf(new Date(2026, month, 16), place));
    expect(by(north)).toEqual(["winter", "spring", "summer", "autumn", "winter"]);
    expect(by(south)).toEqual(["summer", "autumn", "winter", "spring", "summer"]);
    expect(by({ lat: 1.3 })).toEqual(Array(5).fill("summer"));
  });

  it("changes the lines and the trees, never what words stand on", () => {
    const sun = sunTimes(new Date(2026, 11, 23));
    for (const dark of [false, true]) {
      const plain = skyVars(720, sun, dark);
      for (const season of ["winter", "spring", "autumn"]) {
        const vars = skyVars(720, sun, dark, { season });
        expect(vars["--rim-4"]).not.toBe(plain["--rim-4"]);
        expect(vars["--tree-3"]).not.toBe(plain["--tree-3"]);
        for (const name of Object.keys(plain).filter((n) => !/^--(rim|tree)-/.test(n))) expect(vars[name]).toBe(plain[name]);
      }
      expect(skyVars(720, sun, dark, { season: "summer" })).toEqual(plain);
    }
    expect(seasonVars({ hill: ["#101010"], edge: ["#202020"] }, null, false)).toEqual({ "--rim-0": "#202020", "--tree-0": "#101010" });
  });

  it("keeps the sky light enough, or dark enough, to write on in the worst weather", () => {
    const sun = sunTimes(new Date(2026, 11, 23));
    for (let m = 0; m < 1440; m += 30) {
      for (const at of ["--sky-top", "--sky-mid", "--sky-low"]) expect(isPale(skyVars(m, sun, false, { gloom: 1 })[at])).toBe(true);
      expect(isPale(skyVars(m, sun, true, { gloom: 1 })["--sky-top"])).toBe(false);
    }
  });
});

describe("land to stand on", () => {
  it("keeps a strip's line inside the strip", () => {
    for (const seed of [6, 17, 19]) {
      const ys = landLine({ on: 4, seed, height: 46, width: 1440 }).map(([, y]) => y);
      expect(Math.max(...ys)).toBeCloseTo(34, 5);
      expect(Math.min(...ys)).toBeGreaterThan(0);
    }
  });

  it("goes on past its sides without a step", () => {
    const line = ridge({ width: 1440, y: 40, amp: 30, seed: 6 });
    const long = goingOn(line, 300);
    expect(long[0][0]).toBeLessThan(-250);
    expect(long[long.length - 1][0]).toBeGreaterThan(1690);
    long.slice(1).forEach(([x], i) => expect(x).toBeGreaterThan(long[i][0]));
    expect(long.filter(([x]) => x >= 0 && x <= 1440)).toEqual(line);
  });

  it("cuts the foot of a picture off with its line where it was", () => {
    const hill = { y: 822, amp: 44, seed: 13 };
    const foot = footOf({ ...hill, width: 560, height: 900, from: 740 });
    expect(foot).toMatchObject({ width: 560, height: 160 });
    expect(foot.foot).toBeCloseTo(17.78, 1);
    expect(foot.line[9][1] + 740).toBeCloseTo(ridge({ ...hill, width: 560 })[9][1], 6);
  });
});
