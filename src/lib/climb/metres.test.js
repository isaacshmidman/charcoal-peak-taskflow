import { describe, expect, it } from "vitest";
import { BASE, climbedDays, finishedOn, inMetres, LATE_ON_ROUTE, metresOf, MOUNTAINS, peakName, routeFor, standing, topPriority, usualDay } from "./metres";

const priorities = [
  { id: "high", name: "High", order: 1 },
  { id: "low", name: "Low", order: 2 },
];
const todayStart = new Date(2026, 11, 16);
/** A moment today, here, as it is stored. */
const at = (hour, day = 16) => new Date(2026, 11, day, hour).toISOString();
const task = (id, extra = {}) => ({ id, title: id, status: "todo", task_type: "one_time", due_date: "2026-12-16", completed_at: "", priority_id: "low", ...extra });

describe("metresOf", () => {
  it("gives everything the same start, and more for time, parts and what matters most", () => {
    expect(metresOf(task("a"))).toBe(BASE);
    expect(metresOf(task("a", { task_time: "9:00AM", task_end_time: "10:00AM" }))).toBe(BASE + 45);
    expect(metresOf(task("a"), { parts: 2 })).toBe(BASE + 30);
    expect(metresOf(task("a", { priority_id: "high" }), { top: "high" })).toBe(BASE * 1.5);
  });

  it("is not a way to climb Everest with one very long meeting, or a hundred subtasks", () => {
    expect(metresOf(task("a", { task_time: "12:00AM", task_end_time: "11:00PM" }))).toBe(BASE + 135);
    expect(metresOf(task("a"), { parts: 100 })).toBe(BASE + 120);
  });

  it("takes no length from an end before its start", () => {
    expect(metresOf(task("a", { task_time: "10:00PM", task_end_time: "1:00AM" }))).toBe(BASE);
  });
});

describe("topPriority", () => {
  it("is the first in the person's own order", () => {
    expect(topPriority([priorities[1], priorities[0]])).toBe("high");
  });
  it("is nothing when there is only one: then none of them matters more", () => {
    expect(topPriority([priorities[0]])).toBe("");
  });
});

describe("finishedOn", () => {
  it("is the day here, and nothing for something open or undated", () => {
    expect(finishedOn(task("a", { status: "done", completed_at: at(9) }))).toBe("2026-12-16");
    expect(finishedOn(task("a", { completed_at: at(9) }))).toBe("");
    expect(finishedOn(task("a", { status: "done", completed_at: "not a date" }))).toBe("");
  });
});

describe("routeFor", () => {
  const route = (tasks, extra = {}) => routeFor({ tasks, priorities, todayStart, ...extra });

  it("goes past what is finished in the order it was, then late, then on the clock, then the rest", () => {
    const { stops, at: ledge, climbed, top } = route([
      task("any"),
      task("nine", { task_time: "9:00AM" }),
      task("late", { due_date: "2026-12-14" }),
      task("second", { status: "done", completed_at: at(11) }),
      task("first", { status: "done", completed_at: at(8) }),
      task("important", { priority_id: "high" }),
    ]);
    expect(stops.map((s) => s.id)).toEqual(["first", "second", "late", "nine", "important", "any"]);
    expect(ledge).toBe(2);
    expect(climbed).toBe(BASE * 2);
    expect(top).toBe(BASE * 6.5);
  });

  it("leaves out other days, subtasks, and calendars that are hidden", () => {
    const { stops } = route([
      task("today"),
      task("tomorrow", { due_date: "2026-12-17" }),
      task("undated", { due_date: "" }),
      task("part", { parent_id: "today" }),
      task("yesterday's", { status: "done", completed_at: at(9, 15) }),
    ]);
    expect(stops.map((s) => s.id)).toEqual(["today"]);
    expect(stops[0].metres).toBe(BASE + 15);
  });

  it("counts something finished today whatever day it was for", () => {
    expect(route([task("ahead", { due_date: "2026-12-30", status: "done", completed_at: at(9) })]).at).toBe(1);
  });

  it("puts only a few late things on the mountain, and says how many wait", () => {
    const { stops, late, waiting } = route(Array.from({ length: 9 }, (_, i) => task(`l${i}`, { due_date: "2026-12-10" })));
    expect(stops).toHaveLength(LATE_ON_ROUTE);
    expect(late).toBe(9);
    expect(waiting).toBe(9 - LATE_ON_ROUTE);
  });

  it("has one crux, the longest of what matters most, once there are three things", () => {
    const list = [task("a", { priority_id: "high" }), task("b", { priority_id: "high", task_time: "1:00PM", task_end_time: "3:00PM" }), task("c")];
    expect(route(list).stops.filter((s) => s.crux).map((s) => s.id)).toEqual(["b"]);
    expect(route(list.slice(0, 2)).stops.some((s) => s.crux)).toBe(false);
  });

  it("is a rest day with nothing on it", () => {
    expect(route([])).toMatchObject({ stops: [], at: 0, climbed: 0, top: 0, late: 0 });
  });
});

describe("the days so far", () => {
  it("names a day's mountain the same every time, and not all the same", () => {
    expect(peakName("2026-12-16")).toBe(peakName("2026-12-16"));
    const names = new Set(Array.from({ length: 28 }, (_, i) => peakName(`2026-02-${String(i + 1).padStart(2, "0")}`)));
    expect(names.size).toBeGreaterThan(18);
  });

  it("adds each day up, oldest first", () => {
    const days = climbedDays({
      priorities,
      tasks: [
        task("b", { status: "done", completed_at: at(9, 15) }),
        task("c", { status: "done", completed_at: at(10, 15), priority_id: "high" }),
        task("a", { status: "done", completed_at: at(9, 14) }),
        task("open"),
        task("part", { parent_id: "a", status: "done", completed_at: at(9, 13) }),
      ],
    });
    expect(days.map((d) => [d.day, d.metres])).toEqual([["2026-12-14", BASE + 15], ["2026-12-15", BASE * 2.5]]);
  });

  it("knows a usual day from the middle of them, not from the biggest", () => {
    const day = (n, count) => ({ day: `2026-12-0${n}`, tasks: Array(count).fill(0) });
    expect(usualDay([day(1, 3), day(2, 4), day(3, 40)], "2026-12-16")).toBe(4);
    expect(usualDay([day(1, 3), day(2, 4)], "2026-12-16")).toBe(0);
  });
});

describe("standing", () => {
  it("starts at the foot of the first, and goes on to the next at its top", () => {
    expect(standing(0)).toMatchObject({ round: 0, index: 0, up: 0, toGo: MOUNTAINS[0].height });
    expect(standing(MOUNTAINS[0].height - 1).index).toBe(0);
    expect(standing(MOUNTAINS[0].height)).toMatchObject({ index: 1, up: 0 });
  });
  it("goes round again after the last", () => {
    const all = MOUNTAINS.reduce((sum, m) => sum + m.height, 0);
    expect(standing(all - 1)).toMatchObject({ round: 0, index: MOUNTAINS.length - 1, toGo: 1 });
    expect(standing(all + 10)).toMatchObject({ round: 1, index: 0, up: 10 });
  });
});

it("writes metres the way they are read", () => {
  expect(inMetres(12480.4)).toBe("12,480 m");
});
