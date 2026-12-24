// @ts-nocheck
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const load = async () => { vi.resetModules(); return import("./pitch"); };
const stored = () => JSON.parse(localStorage.getItem("climbPitch"));
const pass = (seconds) => vi.setSystemTime(Date.now() + seconds * 1000);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 16, 10));
});
afterEach(() => vi.useRealTimers());

describe("a pitch", () => {
  it("runs on the clock on the wall, so a reload changes nothing", async () => {
    const first = await load();
    first.startPitch({ id: "t", title: "Slides" }, 25);
    pass(600);
    const again = await load();
    expect(again.climbedFor(stored())).toBe(600);
    expect(again.howFar(stored())).toBeCloseTo(0.4);
  });

  it("stops for a rest, and goes on from there", async () => {
    const pitch = await load();
    pitch.startPitch({ id: "t" }, 25);
    pass(60);
    pitch.rest();
    pass(900);
    expect(pitch.climbedFor(stored())).toBe(60);
    pitch.climbOn();
    pass(30);
    expect(pitch.climbedFor(stored())).toBe(90);
  });

  it("ends at its top, and can be made longer from there", async () => {
    const pitch = await load();
    pitch.startPitch({ id: "t" }, 15);
    pass(20 * 60);
    expect(pitch.howFar(stored())).toBe(1);
    pitch.longer(10);
    expect(stored().minutes).toBe(30);
  });

  it("without a clock gets nearer the top but not there", async () => {
    const pitch = await load();
    pitch.startPitch({ id: "t" }, 0);
    pass(3 * 3600);
    expect(pitch.howFar(stored())).toBeGreaterThan(0.99);
    expect(pitch.howFar(stored())).toBeLessThan(1);
  });

  it("writes the minutes down when it ends, by day, and forgets a false start", async () => {
    const pitch = await load();
    pitch.startPitch({ id: "t" }, 25);
    pass(20);
    pitch.endPitch();
    expect(pitch.wallLog()).toEqual({});
    pitch.startPitch({ id: "t" }, 25);
    pass(600);
    pitch.startPitch({ id: "u" }, 25); // the first is written down as the next begins
    pass(300);
    pitch.endPitch();
    expect(pitch.wallLog()).toEqual({ "2026-12-16": 15 });
    expect(localStorage.getItem("climbPitch")).toBeNull();
  });

  it("reads nothing into storage it didn't write", async () => {
    localStorage.setItem("climbPitch", "{oh no");
    localStorage.setItem("climbWall", "[1,2]");
    const pitch = await load();
    pitch.rest();
    pitch.endPitch();
    expect(pitch.wallLog()).toEqual({});
  });
});

it("writes a clock the way it is read", async () => {
  const { clockOf } = await load();
  expect([0, 9, 65, 1500, 3725].map(clockOf)).toEqual(["0:00", "0:09", "1:05", "25:00", "1:02:05"]);
});
