// @ts-nocheck
import { PALETTES, hillPath, paletteAt, ridge, ridgeAt, skyVars, treesOn } from "@/lib/sky";
import { isPale, isSunUp, sunTimes } from "@/lib/sun";

// On the tests' own meridian, whatever zone they run in.
const HERE = { lat: 40.71, lon: -new Date(2026, 11, 23).getTimezoneOffset() / 4 };
const winter = sunTimes(new Date(2026, 11, 23), HERE);

describe("the sky", () => {
  it("is day at noon and night at midnight, in both themes", () => {
    for (const [dark, set] of [[false, PALETTES.light], [true, PALETTES.dark]]) {
      expect(paletteAt(12 * 60, winter, dark)).toEqual(set.day);
      expect(paletteAt(0, winter, dark)).toEqual(set.night);
      expect(paletteAt(1439, winter, dark)).toEqual(set.night);
      expect(paletteAt(winter.sunrise, winter, dark).sky).toEqual(set.dawn.sky);
      expect(paletteAt(winter.sunset, winter, dark).sky).toEqual(set.dusk.sky);
    }
  });

  it("never changes much from one minute to the next", () => {
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const dark of [false, true]) {
      for (let m = 1; m < 1440; m += 1) {
        const [a, b] = [paletteAt(m - 1, winter, dark), paletteAt(m, winter, dark)];
        [...a.sky, ...a.hill].forEach((colour, i) => {
          const other = [...b.sky, ...b.hill][i];
          rgb(colour).forEach((v, k) => expect(Math.abs(v - rgb(other)[k])).toBeLessThan(12));
        });
      }
    }
  });

  it("has a moon, not a sun, whenever the sun is down", () => {
    for (let m = 0; m < 1440; m += 5) {
      const body = paletteAt(m, winter, true).body;
      if (isSunUp(m, winter)) expect(body).not.toBe(PALETTES.dark.night.body);
      else expect(body).toBe(PALETTES.dark.night.body);
    }
  });

  it("keeps the top of the sky light enough for dark words in the light theme, dark enough for light ones in the dark", () => {
    for (let m = 0; m < 1440; m += 10) {
      expect(isPale(skyVars(m, winter, false)["--sky-top"])).toBe(true);
      expect(isPale(skyVars(m, winter, true)["--sky-top"])).toBe(false);
    }
  });

  it("holds where the sun never rises or never sets", () => {
    const north = { lat: 78, lon: 15 };
    for (const month of [5, 11]) {
      const sun = sunTimes(new Date(2026, month, 21), north);
      for (let m = 0; m < 1440; m += 60) expect(paletteAt(m, sun, false).sky[0]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("the land", () => {
  it("is the same hill every time", () => {
    const options = { width: 1440, y: 100, amp: 60, seed: 7 };
    expect(ridge(options)).toEqual(ridge(options));
    expect(ridge(options)).not.toEqual(ridge({ ...options, seed: 8 }));
  });
  it("stands trees on it and closes the outline", () => {
    const line = ridge({ width: 400, y: 50, amp: 20, seed: 3 });
    expect(ridgeAt(line, 0)).toBe(line[0][1]);
    expect(hillPath(line, 200)).toMatch(/^M.*Z$/);
    expect(treesOn(line, { count: 8, seed: 3 })).not.toContain("NaN");
  });
});
