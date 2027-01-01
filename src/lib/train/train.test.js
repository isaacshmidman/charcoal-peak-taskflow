import { beforeEach, describe, expect, it } from "vitest";
import { breathAt, cycleOf, EXERCISES, exerciseBy, LEAD, lengthOf } from "./breath";
import { addSat, feltLast, minutesThisWeek, readSat, worksBest } from "./log";

const [settle, steady] = EXERCISES;

describe("an exercise", () => {
  it("begins by getting ready, and then says each step with its seconds counted down", () => {
    expect(breathAt(steady, 2, 0)).toMatchObject({ step: -1, word: "Get comfortable", left: LEAD, full: 0 });
    expect(breathAt(steady, 2, LEAD)).toMatchObject({ step: 0, word: "Breathe in", left: 4, full: 0 });
    expect(breathAt(steady, 2, LEAD + 3.5)).toMatchObject({ step: 0, left: 1 });
    expect(breathAt(steady, 2, LEAD + 4)).toMatchObject({ step: 1, word: "Hold", left: 4, full: 1 });
    expect(breathAt(steady, 2, LEAD + 12)).toMatchObject({ step: 3, word: "Hold", full: 0 });
    expect(breathAt(steady, 2, LEAD + 16)).toMatchObject({ step: 4, word: "Breathe in" });
  });

  it("fills and empties without a jump, whichever it is", () => {
    for (const exercise of EXERCISES) for (const minutes of exercise.minutes) {
      const end = LEAD + lengthOf(exercise, minutes);
      let before = breathAt(exercise, minutes, 0).full;
      for (let t = 0; t <= end; t += 0.05) {
        const { full } = breathAt(exercise, minutes, t);
        expect(full).toBeGreaterThanOrEqual(0);
        expect(full).toBeLessThanOrEqual(1);
        expect(Math.abs(full - before)).toBeLessThan(0.05);
        before = full;
      }
      expect(breathAt(exercise, minutes, end)).toMatchObject({ over: true, share: 1, full: 0 });
    }
  });

  it("is whole breaths long, close to the minutes it says", () => {
    expect(lengthOf(settle, 1)).toBe(60);
    for (const exercise of EXERCISES) for (const minutes of exercise.minutes) {
      expect(lengthOf(exercise, minutes) % cycleOf(exercise)).toBe(0);
      expect(Math.abs(lengthOf(exercise, minutes) - minutes * 60)).toBeLessThanOrEqual(cycleOf(exercise) / 2);
    }
  });

  it("is found by its name in an address, or not at all", () => {
    expect(exerciseBy("slow")?.name).toBe("Slow");
    expect(exerciseBy("fast")).toBeNull();
    expect(exerciseBy(null)).toBeNull();
  });
});

describe("what is kept of it", () => {
  beforeEach(() => localStorage.clear());

  it("is each one finished, and how it felt if that was said", () => {
    addSat("settle", 1, new Date(2026, 11, 30));
    addSat("steady", 2, new Date(2026, 11, 31));
    feltLast("calmer");
    expect(readSat()).toEqual([{ id: "settle", day: "2026-12-30", minutes: 1, felt: "" }, { id: "steady", day: "2026-12-31", minutes: 2, felt: "calmer" }]);
  });

  it("survives nonsense in the storage", () => {
    localStorage.setItem("breathLog", "{oops");
    expect(readSat()).toEqual([]);
    localStorage.setItem("breathLog", JSON.stringify([null, { id: "gone", day: "2026-01-01", minutes: 1 }, { id: "slow", day: "2026-01-01", minutes: 3, felt: "odd" }]));
    expect(readSat()).toEqual([{ id: "slow", day: "2026-01-01", minutes: 3, felt: "" }]);
  });

  it("says which works best only once there is enough to go by", () => {
    const sat = (/** @type {string} */ id, /** @type {any} */ felt) => ({ id, felt, day: "2026-12-31", minutes: 1 });
    expect(worksBest([sat("settle", "calmer"), sat("settle", "calmer")])).toBe("");
    expect(worksBest([sat("settle", "calmer"), sat("settle", "calmer"), sat("settle", "calmer"), sat("slow", "same")])).toBe("settle");
    expect(worksBest([sat("slow", "calmer"), sat("slow", "same"), sat("slow", "tenser")])).toBe("");
  });

  it("counts seven days, today among them", () => {
    const now = new Date(2026, 11, 31);
    const on = (/** @type {string} */ day) => /** @type {import("./log").Sat} */ ({ id: "slow", day, minutes: 3, felt: "" });
    expect(minutesThisWeek([on("2026-12-24"), on("2026-12-25"), on("2026-12-31")], now)).toBe(6);
  });
});
