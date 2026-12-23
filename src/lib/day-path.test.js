import { describe, expect, it } from "vitest";
import { columnMinute, dayPath, moonOver, takeAlong, windowShift } from "./day-path";

/** @type {import("./sun.js").SunTimes} */
const sun = { sunrise: 436, sunset: 989, dawn: 405, dusk: 1020, noon: 712, always: "" };
const span = { from: 420, to: 1095 };
const path = dayPath({ width: 1300, side: 70, base: 224, rise: 120, floor: 350, turn: 24, span });

describe("the way the sun goes", () => {
  it("runs from midnight to midnight and back again without losing a minute", () => {
    for (let minute = 0; minute < 1440; minute += 7) expect(path.minuteAt(path.along(minute))).toBeCloseTo(minute, 6);
    [[0, -1], [420, 0], [1095, 1], [1439, 2]].forEach(([minute, at]) => expect(path.along(minute)).toBeCloseTo(at, 9));
  });

  it("goes on down from the ends of its arc, with no step or corner, to behind the land", () => {
    const [x, y] = path.point(1);
    const [px, py] = path.point(0.999);
    const [nx, ny] = path.point(1.001);
    expect(Math.hypot(nx - x, ny - y)).toBeLessThan(2);
    expect((ny - y) / (nx - x)).toBeCloseTo((y - py) / (x - px), 1);
    expect(path.point(2)[1]).toBe(350);
    expect(path.point(-1)[1]).toBe(350);
    // Never out of the picture.
    expect(path.point(2)[0]).toBe(1300 - 70 + 24);
    expect(path.point(-1)[0]).toBe(70 - 24);
  });

  it("holds when the day already runs to midnight", () => {
    const late = dayPath({ width: 400, side: 40, base: 100, rise: 60, floor: 160, span: { from: 0, to: 1440 } });
    expect(late.along(1439)).toBeLessThan(1);
    expect(late.minuteAt(-0.5)).toBe(0);
    expect(late.minuteAt(1.5)).toBe(1440);
  });
});

describe("taking the sun by hand", () => {
  const start = () => { const [x, y] = path.point(path.along(620)); return { x, y }; };

  it("keeps it under the pointer along the arc", () => {
    const from = start();
    const to = takeAlong(path, 620, from);
    expect(to(from)).toBeCloseTo(620, 6);
    expect(path.point(path.along(to({ x: 900, y: 40 })))[0]).toBeCloseTo(900, 0);
  });

  it("goes on into the night by pulling out or down, and all the way to midnight", () => {
    const from = start();
    const down = takeAlong(path, 620, from);
    down({ x: 1230, y: 190 });
    const nine = down({ x: 1230, y: 260 });
    expect(nine).toBeGreaterThan(1095);
    expect(nine).toBeLessThan(1439);
    expect(down({ x: 1230, y: 700 })).toBe(1439);

    const out = takeAlong(path, 620, from);
    out({ x: 70, y: 190 });
    expect(out({ x: 0, y: 190 })).toBeLessThan(420);
    expect(out({ x: 0, y: 700 })).toBe(0);
  });

  it("never jumps, whichever way the hand goes round an end", () => {
    const from = start();
    const to = takeAlong(path, 620, from);
    let last = 620;
    const walk = (x0, y0, x1, y1) => {
      for (let i = 1; i <= 200; i += 1) {
        const next = to({ x: x0 + ((x1 - x0) * i) / 200, y: y0 + ((y1 - y0) * i) / 200 });
        expect(Math.abs(next - last)).toBeLessThan(24);
        last = next;
      }
    };
    walk(from.x, from.y, 1290, 190);
    walk(1290, 190, 1290, 330);
    walk(1290, 330, 1000, 330);
    walk(1000, 330, 1000, 100);
    walk(1000, 100, 600, 100);
    // Back on the arc it has caught up with the hand.
    expect(path.point(path.along(last))[0]).toBeCloseTo(600, 0);
  });
});

describe("the moon and the sun", () => {
  it("covers the sun over sunset, and leaves it over sunrise", () => {
    expect([moonOver(700, sun), moonOver(989, sun), moonOver(1010, sun), moonOver(60, sun), moonOver(436, sun), moonOver(460, sun)]).toEqual([0, 0.5, 1, 1, 0.5, 0]);
    expect(moonOver(5, { ...sun, always: "day" })).toBe(0);
  });
});

describe("a day in a column", () => {
  it("brings the night in from past an edge, and stops at midnight", () => {
    expect(windowShift(620, span, 15)).toBe(0);
    expect(windowShift(1200, span, 15)).toBe(120);
    expect(windowShift(1439, span, 15)).toBe(345);
    expect(windowShift(200, span, 15)).toBe(-235);
    expect(windowShift(0, span, 15)).toBe(-420);
  });

  it("keeps the day's pace inside, and fits the night in the room there is", () => {
    const column = { height: 675, span, above: 60, below: 100 };
    expect(columnMinute(200, column)).toBe(620);
    expect(columnMinute(-60, column)).toBe(0);
    expect(columnMinute(-500, column)).toBe(0);
    expect(columnMinute(775, column)).toBe(1439);
    // It starts at the same pace it had.
    expect(columnMinute(677, column) - columnMinute(675, column)).toBeLessThan(3);
    expect(columnMinute(700, { ...column, span: { from: 0, to: 1440 } })).toBe(1440);
  });
});
