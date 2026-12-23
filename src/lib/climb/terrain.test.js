import { describe, expect, it } from "vitest";
import { buildTrail } from "./terrain";

const stops = (...metres) => metres.map((m) => ({ metres: m }));

describe("buildTrail", () => {
  it("has a ledge for the tent and one for every task, each higher and further than the last", () => {
    const { ledges, summit } = buildTrail(stops(60, 90, 200, 60), 20261216);
    expect(ledges).toHaveLength(5);
    for (let i = 1; i < ledges.length; i += 1) {
      expect(ledges[i].h).toBeGreaterThan(ledges[i - 1].h);
      expect(ledges[i].x).toBeGreaterThan(ledges[i - 1].x);
      expect(ledges[i].s).toBeGreaterThan(ledges[i - 1].s);
    }
    expect(summit.x).toBe(ledges[4].x);
  });

  it("is level where somebody stands", () => {
    const trail = buildTrail(stops(60, 200, 90), 7);
    for (const { x } of trail.ledges.slice(1)) expect(Math.abs(trail.heightAt(x) - trail.heightAt(x - 48))).toBeLessThan(9);
  });

  it("walks along the ground: `along` and `heightAt` agree", () => {
    const trail = buildTrail(stops(60, 200, 90), 7);
    for (let s = trail.ledges[0].s; s < trail.ledges[3].s; s += 37) {
      const [x, h] = trail.along(s);
      expect(h).toBeCloseTo(trail.heightAt(x), 1);
    }
  });

  it("is the same mountain for the same day", () => {
    const [a, b, c] = [buildTrail(stops(60, 90), 5), buildTrail(stops(60, 90), 5), buildTrail(stops(60, 90), 6)];
    expect(a.ledges).toEqual(b.ledges);
    expect(a.ledges).not.toEqual(c.ledges);
  });

  it("keeps its ledges where they are when a task is worth more, so finishing out of order doesn't move the ground about", () => {
    const xs = (trail) => trail.ledges.map((l) => l.x);
    expect(xs(buildTrail(stops(60, 90, 60), 5))).toEqual(xs(buildTrail(stops(60, 60, 90), 5)));
  });

  it("is still somewhere to stand on a rest day", () => {
    const trail = buildTrail([], 5);
    expect(trail.ledges).toHaveLength(1);
    expect(Number.isFinite(trail.heightAt(0))).toBe(true);
    expect(Math.abs(trail.along(trail.ledges[0].s)[0])).toBeLessThan(9);
  });
});
