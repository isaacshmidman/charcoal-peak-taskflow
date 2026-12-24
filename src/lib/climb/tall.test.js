import { describe, expect, it } from "vitest";
import { campsAt } from "./expedition";
import { standsAt, tallMountain, through } from "./tall";

const make = (steps, width = 1440, more = {}) => tallMountain({ steps, camps: campsAt(steps), width, seed: 42, left: width > 1000 ? 372 : 0, ...more });

describe("an expedition's mountain", () => {
  it("has a place on the way for every step and camp, each higher than the last", () => {
    for (const [steps, width] of [[1, 390], [8, 820], [20, 1440], [60, 390], [150, 1920]]) {
      const tall = make(steps, width);
      expect(tall.stops).toHaveLength(steps);
      expect(tall.tents).toHaveLength(campsAt(steps).length);
      const all = [...tall.stops, ...tall.tents].sort((a, b) => a.t - b.t);
      for (let i = 1; i < all.length; i += 1) expect(all[i].y).toBeLessThan(all[i - 1].y);
      expect(tall.stops.at(-1).t).toBeCloseTo(1, 5);
      // Nothing off the side of the page.
      expect(all.every((s) => s.x > 0 && s.x < width)).toBe(true);
    }
  });

  it("grows with its steps, and stands even with none", () => {
    expect(make(12).height).toBeGreaterThan(make(5).height);
    expect(make(0).height).toBeGreaterThan(300);
  });

  it("is the same mountain every time", () => {
    expect(make(9).outline).toBe(make(9).outline);
    expect(make(9).outline).not.toBe(make(9, 1440, { seed: 43 }).outline);
  });

  it("goes up the left on a phone, with room for the signs", () => {
    const tall = make(20, 390);
    expect(tall.slim).toBe(true);
    expect(tall.stops.every((s) => s.x < 130 && s.side === 1)).toBe(true);
  });

  it("knows where somebody stands: the foot, the last step, or the camp it led to", () => {
    const tall = make(20);
    const camp = campsAt(20)[0];
    expect(standsAt(tall, 0)).toBe(0);
    expect(standsAt(tall, camp - 1)).toBe(tall.stops[camp - 2].t);
    expect(standsAt(tall, camp)).toBe(tall.tents[0].t);
    expect(standsAt(tall, 20)).toBeCloseTo(1, 5);
    const [x, y] = tall.at(tall.stops[3].t);
    expect(Math.hypot(x - tall.stops[3].x, y - tall.stops[3].y)).toBeLessThan(1);
  });

  it("draws the way as far as it has gone", () => {
    const tall = make(20);
    expect(tall.upTo(0.5).length).toBeLessThan(tall.line.length);
    expect(tall.upTo(1)).toHaveLength(tall.line.length);
    expect(through([[0, 0], [10, 10]])).toHaveLength(13);
  });
});
